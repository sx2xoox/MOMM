/**
 * 오래 돌리기. 봇이 싸움 마흔 번을 내리 치른다:
 * 목표 다섯 가지(섬멸·버티기·울음 끊기·사냥·우두머리) × 초경과 오경(그 경의 무대와 배율) × 씨앗 셋(혼자 서른 번),
 * 그리고 둘이서 열 번. 세계 하나로 이어 싸우므로 싸움 사이의 뒷정리도 같이 본다.
 *
 * 틱마다 보는 것: 던지지 않는다 · 어느 좌표·체력에도 NaN 이 없다 · 닭과 탄이 한도를 넘지 않는다 ·
 * 엔진이 세어 둔 수(liveEnemies, liveProjectiles, xpAlive)가 실제와 맞는다. 그리고 싸움은 반드시 끝난다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { baseRunMods, giveCard, upgradeSkill, upgradeWeapon, World, worldHash } from '@/sim';
import type { NetEnemyState, WorldHooks } from '@/sim';
import { buildRunMods } from '@/sim/run/run';
import { combatSpec } from '@/sim/run/scaling';
import type { CombatSpec, ObjectiveKind, StatMod } from '@/sim/types';
import { botInput, botInputs } from '../../tools/bot/bot';

const OBJECTIVES: ReadonlyArray<{ objective: ObjectiveKind; kind: CombatSpec['kind']; nodeIndex: number }> = [
  { objective: 'purge', kind: 'fight', nodeIndex: 1 },
  { objective: 'survive', kind: 'fight', nodeIndex: 2 },
  { objective: 'silence', kind: 'fight', nodeIndex: 4 },
  { objective: 'hunt', kind: 'hunt', nodeIndex: 5 },
  { objective: 'boss', kind: 'boss', nodeIndex: 7 },
];
const ACTS = [1, 5] as const;
const SEEDS = ['첫닭', '새벽-0417', 'soak/3'] as const;
/** 싸움 하나가 끝나야 하는 시간(초). 버티기는 길어야 2분, 우두머리도 7분 안에는 끝난다 */
const FIGHT_LIMIT = 480;
/** 한도가 따로 없는 것들에 두는 넉넉한 울타리 — 새는 곳이 있으면 여기에 걸린다 */
const ZONE_CEILING = 600;
const PICKUP_CEILING = 1400;
const ALLY_CEILING = 64;
const FX_CAP = 4096;
/** 싸움터 밖으로 이만큼 벗어난 것은 길을 잃은 것이다 */
const FAR = 20000;

/** 오경까지 온 밤손님이 굴에서 받아 왔을 만한 보정. 싸움이 한 번에 끝나지 않고 끝까지 돌게 한다 */
const DEEP_META: StatMod[] = [
  { stat: 'damage', pct: 3.2 },
  { stat: 'maxHp', add: 260 },
  { stat: 'fireRate', pct: 0.5 },
  { stat: 'pierce', add: 2 },
  { stat: 'multishot', add: 2 },
  { stat: 'regen', add: 4 },
  { stat: 'armor', add: 4 },
];

interface Peak {
  enemies: number;
  projectiles: number;
  zones: number;
  pickups: number;
  allies: number;
}

interface Chain {
  fights: number;
  cleared: number;
  wiped: number;
  seconds: number;
  peak: Peak;
  hash: string;
}

function finite(n: number): boolean {
  return Number.isFinite(n);
}

function sane(n: number): boolean {
  return Number.isFinite(n) && Math.abs(n) < FAR;
}

/** 틱 하나가 끝난 뒤의 세계를 훑는다. 어긋난 것이 있으면 무엇이 어디서 어긋났는지 적어 던진다 */
function inspect(world: World, where: string, peak: Peak): void {
  const bad = (what: string): never => {
    throw new Error(`${where} · tick ${world.tick}: ${what}`);
  };
  for (const p of world.players) {
    if (!sane(p.x) || !sane(p.y) || !finite(p.vx) || !finite(p.vy)) bad(`밤손님 ${p.slot} 의 자리가 깨졌다 (${p.x}, ${p.y})`);
    if (!finite(p.hp) || !finite(p.maxHp) || !finite(p.shield)) bad(`밤손님 ${p.slot} 의 체력이 깨졌다 (${p.hp}/${p.maxHp})`);
    if (p.hp < 0 || p.hp > p.maxHp + 1e-6) bad(`밤손님 ${p.slot} 의 체력이 범위를 벗어났다 (${p.hp}/${p.maxHp})`);
  }
  let enemies = 0;
  for (const e of world.enemies) {
    if (!sane(e.x) || !sane(e.y)) bad(`닭 ${e.defId} 의 자리가 깨졌다 (${e.x}, ${e.y})`);
    if (!finite(e.hp) || !finite(e.maxHp) || !finite(e.crow)) bad(`닭 ${e.defId} 의 체력이 깨졌다 (${e.hp}/${e.maxHp})`);
    if (!e.dead) enemies++;
  }
  let shots = 0;
  for (const s of world.projectiles) {
    if (!sane(s.x) || !sane(s.y) || !finite(s.vx) || !finite(s.vy)) bad(`탄 ${s.defId} 의 자리가 깨졌다 (${s.x}, ${s.y})`);
    if (!finite(s.damage) || !finite(s.life)) bad(`탄 ${s.defId} 의 값이 깨졌다`);
    if (!s.dead) shots++;
  }
  for (const z of world.zones) {
    if (!sane(z.x) || !sane(z.y) || !finite(z.age) || !finite(z.angle)) bad(`장판 ${z.id} 의 값이 깨졌다 (${z.x}, ${z.y})`);
    const s = z.shape;
    if ((s.kind === 'circle' || s.kind === 'ring' || s.kind === 'cone') && !finite(s.r)) bad('장판의 반지름이 깨졌다');
  }
  let xp = 0;
  for (const k of world.pickups) {
    if (!sane(k.x) || !sane(k.y) || !finite(k.value)) bad(`줍는 것 ${k.kind} 의 값이 깨졌다 (${k.x}, ${k.y})`);
    if (!k.dead && k.kind === 'xp') xp++;
  }
  for (const a of world.allies) {
    if (!sane(a.x) || !sane(a.y) || !finite(a.hp)) bad(`아군 ${a.defId} 의 값이 깨졌다 (${a.x}, ${a.y})`);
  }
  if (enemies > world.maxEnemies) bad(`닭이 한도를 넘었다 (${enemies})`);
  if (shots > world.maxProjectiles) bad(`탄이 한도를 넘었다 (${shots})`);
  if (world.liveEnemies !== enemies) bad(`liveEnemies ${world.liveEnemies} ≠ 실제 ${enemies}`);
  if (world.liveProjectiles !== shots) bad(`liveProjectiles ${world.liveProjectiles} ≠ 실제 ${shots}`);
  if (world.xpAlive !== xp) bad(`xpAlive ${world.xpAlive} ≠ 실제 ${xp}`);
  if (world.zones.length > ZONE_CEILING) bad(`장판이 쌓인다 (${world.zones.length})`);
  if (world.pickups.length > PICKUP_CEILING) bad(`줍는 것이 쌓인다 (${world.pickups.length})`);
  if (world.allies.length > ALLY_CEILING) bad(`아군이 쌓인다 (${world.allies.length})`);
  if (world.fx.length > FX_CAP) bad(`효과 알림이 한도를 넘었다 (${world.fx.length})`);
  if (world.hitDepth !== 0 || world.hookDepth !== 0) bad(`틱이 끝났는데 깊이가 남았다 (hit ${world.hitDepth}, hook ${world.hookDepth})`);
  if (enemies > peak.enemies) peak.enemies = enemies;
  if (shots > peak.projectiles) peak.projectiles = shots;
  if (world.zones.length > peak.zones) peak.zones = world.zones.length;
  if (world.pickups.length > peak.pickups) peak.pickups = world.pickups.length;
  if (world.allies.length > peak.allies) peak.allies = world.allies.length;
}

/** 판 진행 층 흉내: 단계가 오를 때마다 연장·재주·패를 번갈아 올린다 */
function grow(world: World, level: number): void {
  for (const p of world.players) {
    switch (level % 4) {
      case 2:
        upgradeWeapon(p);
        break;
      case 3:
        upgradeSkill(p, 'jwibulnori');
        break;
      case 0:
        giveCard(p, 'bulttong');
        break;
      default:
        giveCard(p, level % 8 === 1 ? 'bonghwa' : 'gwansol');
        break;
    }
  }
  world.levelUp(level);
}

/**
 * 씨앗 하나로 싸움 열 번을 이어 치른다(초경의 다섯 목표, 이어서 오경의 다섯 목표).
 * deep = 오경에 들어설 때 굴의 보정을 입힌다 — 입히지 않으면 오경은 대개 금방 지고 끝난다(그것도 끝이다).
 * difficulty = 오경을 그 깊이(난이도)의 판 수치로 치른다: 깊이 걸음의 변덕(buildRunMods)과 깊이 자체의 몫(scaling.ts DEPTH_*).
 */
function playChain(seed: string, players: number, deep: boolean, difficulty = 0): Chain {
  const flag = { cleared: false, wiped: false };
  let xp = 0;
  const hooks: Partial<WorldHooks> = {
    xp: (n) => {
      xp += n;
    },
    cleared: () => {
      flag.cleared = true;
    },
    wiped: () => {
      flag.wiped = true;
    },
  };
  const world = new World({ seed: 1, isHost: true, hooks });
  for (let slot = 0; slot < players; slot++) {
    world.addPlayer({ slot, name: `손님${slot + 1}`, charId: 'jokjebi', local: true, metaMods: [], perks: [] });
  }
  const peak: Peak = { enemies: 0, projectiles: 0, zones: 0, pickups: 0, allies: 0 };
  const out: Chain = { fights: 0, cleared: 0, wiped: 0, seconds: 0, peak, hash: '' };
  const frames: ReturnType<typeof botInputs> = [];
  let level = 1;
  let need = 10;
  let have = 0;
  let serial = 0;
  let depth = 0;
  const limit = FIGHT_LIMIT * 60;

  for (const act of ACTS) {
    if (act === 5) {
      // 오경에 닿을 만큼 자란 구성: 서른 단계쯤을 한꺼번에 올린다
      while (level < 34) grow(world, ++level);
      if (deep) for (const p of world.players) p.stats.setMods('meta', DEEP_META);
    }
    for (const o of OBJECTIVES) {
      const atDepth = act === 5 && difficulty > 0;
      const mods = atDepth ? buildRunMods(difficulty, []).mods : baseRunMods();
      if (act === 5 && !atDepth) {
        // 깊은 밤의 변덕도 같이: 날쌘 닭, 덧붙는 성질, 빠른 울음
        mods.eliteChance = 0.25;
        mods.extraAffixes = 1;
        mods.crowSpeed = 1.3;
      }
      const spec = combatSpec({
        seed,
        serial: serial++,
        // 그 경의 무대: 초경은 닭장 마을, 오경은 부상 (오경의 닭과 배율로 싸운다)
        biomeId: act === 5 ? 'ogyeong' : 'chogyeong',
        act,
        nodeIndex: o.nodeIndex,
        nodeId: o.nodeIndex * 3 + 1,
        kind: o.kind,
        objective: o.objective,
        mods,
        players,
        depth: depth++,
        difficulty: atDepth ? difficulty : 0,
      });
      const where = `${seed} · ${players}명 · ${act}경 ${o.objective}`;
      flag.cleared = false;
      flag.wiped = false;
      world.beginCombat(spec);
      let ticks = 0;
      while (ticks < limit && !flag.cleared && !flag.wiped) {
        botInputs(world, frames);
        world.step(frames);
        ticks++;
        inspect(world, where, peak);
        world.fx.length = 0;
        if (xp - have >= need) {
          have += need;
          level++;
          need = Math.round(need * 1.12 + 4);
          grow(world, level);
        }
      }
      if (!flag.cleared && !flag.wiped) {
        const c = world.combat;
        throw new Error(
          `${where}: ${FIGHT_LIMIT}초 안에 끝나지 않았다 — 닭 ${world.liveEnemies}, 무리 ${c.flocks}, 진행 ${c.progress.toFixed(2)} (${c.count}/${c.goal}), 체력 ${world.players.map((p) => Math.round(p.hp)).join('/')}`,
        );
      }
      // 이긴 뒤에도 잠깐 더 돈다: 달아나는 닭, 날아드는 낟알, 남은 장판이 말썽 없이 걷히는지
      if (flag.cleared) {
        for (let i = 0; i < 180; i++) {
          botInputs(world, frames);
          world.step(frames);
          inspect(world, `${where} (이긴 뒤)`, peak);
          world.fx.length = 0;
        }
        if (flag.wiped) throw new Error(`${where}: 이긴 뒤에 졌다`);
        out.cleared++;
      } else {
        out.wiped++;
      }
      out.fights++;
      out.seconds += ticks / 60;
      out.hash += `${worldHash(world)}.`;
      world.endCombat();
      if (world.enemies.length + world.projectiles.length + world.zones.length + world.pickups.length + world.allies.length !== 0) {
        throw new Error(`${where}: 싸움터를 비웠는데 남은 것이 있다`);
      }
      if (world.liveEnemies !== 0 || world.liveProjectiles !== 0 || world.xpAlive !== 0 || world.patterns.length !== 0) {
        throw new Error(`${where}: 싸움터를 비웠는데 세어 둔 수가 남았다`);
      }
    }
  }
  return out;
}

function report(name: string, c: Chain): void {
  const p = c.peak;
  console.log(
    `[soak] ${name}: 싸움 ${c.fights} · 이김 ${c.cleared} · 짐 ${c.wiped} · ${Math.round(c.seconds)}초 · 가장 많을 때 닭 ${p.enemies} 탄 ${p.projectiles} 장판 ${p.zones} 줍는 것 ${p.pickups} 아군 ${p.allies}`,
  );
}

describe('오래 돌리기: 깊이 20 의 오경', () => {
  // 가장 깊은 판의 수치(걸음 스물 + 깊이 자체의 몫)로도 싸움이 한도 안에 끝난다. 초경은 위와 같고 오경만 깊이 20 으로 치른다
  for (const seed of SEEDS) {
    it(`혼자 · ${seed} · 초경 다섯, 깊이 20 의 오경 다섯`, () => {
      const c = playChain(seed, 1, true, 20);
      report(`깊이 20 ${seed}`, c);
      expect(c.fights).toBe(10);
    }, 240_000);
  }
});

describe('오래 돌리기: 싸움 마흔 번', () => {
  let total = 0;
  let cleared = 0;

  for (let i = 0; i < SEEDS.length; i++) {
    const seed = SEEDS[i];
    // 씨앗 셋 가운데 둘은 굴의 보정을 입고 오경을 끝까지 싸운다. 하나는 맨몸으로 가서 지는 쪽 길도 밟는다
    const deep = i !== 1;
    it(`혼자 · ${seed} · 초경 다섯, 오경 다섯`, () => {
      const c = playChain(seed, 1, deep);
      report(`혼자 ${seed}`, c);
      expect(c.fights).toBe(10);
      total += c.fights;
      cleared += c.cleared;
    }, 240_000);
  }

  it('둘이서 · 초경 다섯, 오경 다섯', () => {
    const c = playChain(SEEDS[0], 2, true);
    report('둘이서', c);
    expect(c.fights).toBe(10);
    total += c.fights;
    cleared += c.cleared;
  }, 240_000);

  it('마흔 번을 다 치렀고, 이긴 싸움도 진 싸움도 있다', () => {
    expect(total).toBe(40);
    // 전부 지거나 전부 이기면 한쪽 길만 밟은 것이다
    expect(cleared).toBeGreaterThan(10);
    expect(cleared).toBeLessThan(40);
  });

  it('같은 씨앗으로 다시 치르면 같은 세계가 나온다', () => {
    const a = playChain(SEEDS[2], 1, true);
    const b = playChain(SEEDS[2], 1, true);
    expect(b.hash).toBe(a.hash);
    expect(b.seconds).toBe(a.seconds);
  }, 480_000);
});

/**
 * 한도 시험. 죽지도 죽이지도 못하는 밤손님을 세워 두고 닭을 여섯 배로 부른다 —
 * 닭과 탄이 한도까지 차오른 채로 싸움이 돌아야 하고, 그래도 버티기는 제시간에 끝나야 한다.
 */
const WALL_META: StatMod[] = [
  { stat: 'maxHp', add: 4_000_000 },
  { stat: 'regen', add: 400_000 },
  { stat: 'damage', mult: 0.001 },
];

function playPress(seed: string, players: number, caps: { enemies?: number; projectiles?: number }, still: boolean): { peak: Peak; seconds: number; cleared: boolean } {
  const flag = { cleared: false, wiped: false };
  const world = new World({
    seed: 1,
    isHost: true,
    hooks: {
      cleared: () => {
        flag.cleared = true;
      },
      wiped: () => {
        flag.wiped = true;
      },
    },
  });
  for (let slot = 0; slot < players; slot++) {
    world.addPlayer({ slot, name: `손님${slot + 1}`, charId: 'jokjebi', local: true, metaMods: WALL_META, perks: [] });
  }
  if (caps.enemies !== undefined) world.maxEnemies = caps.enemies;
  if (caps.projectiles !== undefined) world.maxProjectiles = caps.projectiles;
  const mods = baseRunMods();
  mods.spawnRate = 6;
  mods.eliteChance = 0.5;
  mods.extraAffixes = 2;
  mods.crowSpeed = 1.5;
  const spec = combatSpec({ seed, serial: 0, biomeId: 'chogyeong', act: 5, nodeIndex: 6, nodeId: 19, kind: 'fight', objective: 'survive', mods, players, depth: 38 });
  const peak: Peak = { enemies: 0, projectiles: 0, zones: 0, pickups: 0, allies: 0 };
  const frames: ReturnType<typeof botInputs> = [];
  const where = `한도 · ${seed} · ${players}명`;
  world.beginCombat(spec);
  let ticks = 0;
  const limit = 200 * 60;
  while (ticks < limit && !flag.cleared && !flag.wiped) {
    botInputs(world, frames);
    if (still) {
      for (const f of frames) {
        if (f) {
          f.mx = 0;
          f.my = 0;
          f.dash = false;
        }
      }
    }
    world.step(frames);
    ticks++;
    inspect(world, where, peak);
    world.fx.length = 0;
  }
  if (!flag.cleared && !flag.wiped) throw new Error(`${where}: 끝나지 않았다 (닭 ${world.liveEnemies}, 탄 ${world.liveProjectiles})`);
  return { peak, seconds: ticks / 60, cleared: flag.cleared };
}

describe('오래 돌리기: 한도까지 몰아붙인다', () => {
  it('닭이 한도까지 차도 넘지 않고, 버티기는 제시간에 끝난다', () => {
    const r = playPress(SEEDS[0], 1, {}, false);
    console.log(`[soak] 한도(기본): ${Math.round(r.seconds)}초 · 닭 ${r.peak.enemies} 탄 ${r.peak.projectiles} 장판 ${r.peak.zones} 줍는 것 ${r.peak.pickups}`);
    expect(r.cleared).toBe(true);
    expect(r.peak.enemies).toBeGreaterThan(300);
    expect(r.peak.enemies).toBeLessThanOrEqual(420);
    // 오경의 버티기는 75초다
    expect(r.seconds).toBeLessThan(80);
  }, 240_000);

  it('한도를 낮추면 닭도 탄도 정확히 거기서 멈춘다', () => {
    for (const seed of SEEDS) {
      const r = playPress(seed, 2, { enemies: 48, projectiles: 6 }, true);
      expect(r.cleared).toBe(true);
      expect(r.peak.enemies).toBe(48);
      expect(r.peak.projectiles).toBe(6);
    }
  }, 240_000);
});

describe('오래 돌리기: 넷이서 맨몸으로', () => {
  it('쓰러지고 일으키고 다 같이 지는 길까지 밟는다', () => {
    const c = playChain(SEEDS[1], 4, false);
    report('넷이서', c);
    expect(c.fights).toBe(10);
    expect(c.peak.enemies).toBeLessThanOrEqual(420);
  }, 240_000);
});

// ── 방장과 손님 ─────────────────────────────────────────────────────────────

const snapshots: NetEnemyState[] = [];

/** 한 틱 치 편지를 서로에게 전한다 (tests/sim/net.test.ts 와 같은 순서) */
function deliver(host: World, guest: World): void {
  const h = host.outbox;
  const g = guest.outbox;
  for (const n of h.enemySpawns) guest.spawnReplicaEnemy(n);
  for (const st of host.snapshotEnemies(snapshots)) guest.applyEnemyState(st);
  for (const d of h.enemyDeaths) guest.removeEnemyById(d.id, d);
  for (const n of h.enemyShots) guest.spawnRemoteProjectile(n, 1);
  for (const n of h.enemyZones) guest.spawnRemoteZone(n);
  guest.applyEnemyStrikes(h.strikes);
  for (const n of h.pickupSpawns) guest.spawnReplicaPickup(n);
  for (const n of h.pickupGone) guest.removePickupById(n.id);
  for (const ev of h.flockEvents) guest.applyFlockEvent(ev);
  for (const id of h.propBreaks) guest.breakPropById(id);
  for (const n of h.shots) guest.spawnRemoteProjectile(n, 0);
  for (const n of h.zones) guest.spawnRemoteZone(n);
  guest.applyPlayerState(host.snapshotPlayer(0)!);
  guest.applyCombatState(host.combat);
  h.clear();
  host.applyRemoteHits(g.hits);
  host.applyEatenBullets(g.eatenBullets);
  host.applyPickupTakes(1, g.pickupTakes);
  for (const n of g.shots) host.spawnRemoteProjectile(n, 0);
  for (const n of g.zones) host.spawnRemoteZone(n);
  host.applyPlayerState(guest.snapshotPlayer(1)!);
  g.clear();
}

function live<T extends { dead: boolean }>(arr: readonly T[]): number {
  let n = 0;
  for (const x of arr) if (!x.dead) n++;
  return n;
}

describe('오래 돌리기: 방장과 손님', () => {
  it('두 기기가 편지함으로 이어져 싸움 열 번을 치른다', () => {
    const flag = { cleared: false, wiped: false };
    const host = new World({
      seed: 1,
      isHost: true,
      hooks: {
        cleared: () => {
          flag.cleared = true;
        },
        wiped: () => {
          flag.wiped = true;
        },
      },
    });
    const guest = new World({ seed: 1, isHost: false });
    host.outbox.enabled = true;
    guest.outbox.enabled = true;
    for (let slot = 0; slot < 2; slot++) {
      host.addPlayer({ slot, name: `손님${slot + 1}`, charId: 'jokjebi', local: slot === 0, metaMods: [], perks: [] });
      guest.addPlayer({ slot, name: `손님${slot + 1}`, charId: 'jokjebi', local: slot === 1, metaMods: [], perks: [] });
    }
    const hostPeak: Peak = { enemies: 0, projectiles: 0, zones: 0, pickups: 0, allies: 0 };
    const guestPeak: Peak = { enemies: 0, projectiles: 0, zones: 0, pickups: 0, allies: 0 };
    let serial = 0;
    let cleared = 0;
    let wiped = 0;
    const limit = FIGHT_LIMIT * 60;
    for (const act of ACTS) {
      if (act === 5) {
        // 저마다 제 기기에서 제 밤손님의 구성을 올린다 (남의 밤손님은 스냅숏으로만 안다)
        for (const [w, slot] of [
          [host, 0],
          [guest, 1],
        ] as Array<[World, number]>) {
          const p = w.getPlayer(slot)!;
          for (let i = 0; i < 5; i++) upgradeWeapon(p);
          for (let i = 0; i < 5; i++) upgradeSkill(p, 'jwibulnori');
          for (let i = 0; i < 3; i++) giveCard(p, 'bulttong');
          for (let i = 0; i < 3; i++) giveCard(p, 'gwansol');
          p.stats.setMods('meta', DEEP_META);
        }
      }
      for (const o of OBJECTIVES) {
        const mods = baseRunMods();
        if (act === 5) {
          mods.eliteChance = 0.25;
          mods.extraAffixes = 1;
        }
        const spec = combatSpec({
          seed: SEEDS[0],
          serial: serial++,
          biomeId: 'chogyeong',
          act,
          nodeIndex: o.nodeIndex,
          nodeId: o.nodeIndex * 3 + 1,
          kind: o.kind,
          objective: o.objective,
          mods,
          players: 2,
          depth: serial,
        });
        const where = `방장+손님 · ${act}경 ${o.objective}`;
        flag.cleared = false;
        flag.wiped = false;
        host.beginCombat(spec);
        guest.beginCombat(spec);
        let ticks = 0;
        const round = (): void => {
          host.step([botInput(host, 0), null]);
          guest.step([null, botInput(guest, 1)]);
          inspect(host, `${where} (방장)`, hostPeak);
          inspect(guest, `${where} (손님)`, guestPeak);
          host.fx.length = 0;
          guest.fx.length = 0;
          deliver(host, guest);
          ticks++;
        };
        while (ticks < limit && !flag.cleared && !flag.wiped) round();
        if (!flag.cleared && !flag.wiped) throw new Error(`${where}: ${FIGHT_LIMIT}초 안에 끝나지 않았다 (닭 ${host.liveEnemies})`);
        // 끝난 뒤 3초: 손님 쪽에 남는 것이 없어야 한다
        for (let i = 0; i < 180; i++) round();
        if (flag.cleared) {
          cleared++;
          if (flag.wiped) throw new Error(`${where}: 이긴 뒤에 졌다`);
          if (!guest.combat.cleared) throw new Error(`${where}: 손님은 이긴 줄 모른다`);
          const he = live(host.enemies);
          const ge = live(guest.enemies);
          if (ge !== he) throw new Error(`${where}: 손님 쪽에 닭이 남았다 (방장 ${he}, 손님 ${ge})`);
          const hp = live(host.pickups);
          const gp = live(guest.pickups);
          if (gp !== hp) throw new Error(`${where}: 손님 쪽에 줍는 것이 남았다 (방장 ${hp}, 손님 ${gp})`);
          const shots = guest.projectiles.filter((s) => !s.dead && s.team === 1).length;
          if (shots !== 0) throw new Error(`${where}: 손님 쪽에 닭의 탄이 남았다 (${shots})`);
        } else {
          wiped++;
        }
        host.endCombat();
        guest.endCombat();
      }
    }
    console.log(
      `[soak] 방장+손님: 이김 ${cleared} · 짐 ${wiped} · 방장 닭 ${hostPeak.enemies} 탄 ${hostPeak.projectiles} / 손님 닭 ${guestPeak.enemies} 탄 ${guestPeak.projectiles} 줍는 것 ${guestPeak.pickups}`,
    );
    expect(cleared + wiped).toBe(10);
    expect(cleared).toBeGreaterThan(0);
  }, 480_000);
});
