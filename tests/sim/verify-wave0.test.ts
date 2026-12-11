/**
 * 물결 0 엔진 변경의 검증(engine-verify): 규칙 묶음(rules.test.ts)과 깃발(flags.test.ts)이 보지 않은 틈을 깨 보려 한다.
 * 함께하기 복제 · 결정성 · 맞물림(기절 틈과 단계, 알과 부화 틱, 소품 연쇄, 호위와 쓰러짐 연출 …).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { applyStatus, damageEnemy, drainKills, SRC_ENV } from '@/sim/damage';
import { restoreBuild } from '@/sim/build';
import { layEgg } from '@/sim/enemies';
import { spawnEnemyShot } from '@/sim/projectiles';
import { SB_FREEZE, SB_STUN } from '@/sim/internal';
import type { SimEnemy, SimPlayer, SimProp } from '@/sim/internal';
import type { NetEnemyState } from '@/sim/net';
import { Props } from '@/sim/registry';
import { DT } from '@/sim/types';
import type { CombatSpec, KillEvent } from '@/sim/types';
import { World } from '@/sim/world';
import type { WorldHooks } from '@/sim/world';
import { baseRunMods, COMBAT_FLAGS } from '@/sim/mods';
import { worldHash } from '@/sim/hash';
import type { RunMods } from '@/sim/types';
import { countFx, giveCard, giveSkill, holdStill, input, playerCtx, runTicks, spawnTestEnemy, spawnTestFlock, testSpec } from '@/sim/testkit';
import { simWorld } from './_defs';
import { rules } from './_rules';
import { flags } from './_flags';

const sim = (e: unknown): SimEnemy => e as SimEnemy;
const simP = (p: unknown): SimPlayer => p as SimPlayer;
type W = ReturnType<typeof simWorld>;

beforeEach(() => {
  rules.reset();
  flags.reset();
});

function bossFight(bossId: string, spec: Partial<CombatSpec> = {}): W & { boss: SimEnemy } {
  const t = simWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId, ...spec } });
  const boss = sim(t.world.getEnemy(t.world.combat.bossId));
  // 등장 연출(무적)이 끝날 때까지
  runTicks(t.world, 400, undefined, () => boss.boss !== null && !boss.boss.invuln);
  return { ...t, boss };
}

/** 틱마다 every 틱에 한 번 기절을 걸며 n 틱을 돌린다. 기절해 있던 틱 수를 돌려준다 */
function hammer(world: World, e: SimEnemy, id: 'stun' | 'freeze', every: number, n: number, dur = 1): number {
  let locked = 0;
  for (let i = 0; i < n; i++) {
    if (i % every === 0) applyStatus(world, e, id, 1, dur, 0, -1);
    runTicks(world, 1);
    if ((e.afflicted & (SB_STUN | SB_FREEZE)) !== 0) locked++;
  }
  return locked;
}

describe('기절 틈: 걸려 있는 동안 거듭 거는 것', () => {
  it('우두머리: 넷이 번갈아 0.2초마다 기절을 걸어도 묶어 둘 수 없다', () => {
    const { world, boss } = bossFight('t.r.warden');
    const locked = hammer(world, boss, 'stun', 12, 300);
    // 0.35초 기절 뒤 2초 틈: 5초 가운데 기절해 있는 몫은 2할을 넘지 않는다
    expect(locked).toBeLessThan(300 * 0.2);
    expect(countFx(world, 'resist')).toBeGreaterThan(0);
  });

  it('우두머리: 빙결을 거듭 걸어도 늘어나지 않는다', () => {
    const { world, boss } = bossFight('t.r.warden');
    const locked = hammer(world, boss, 'freeze', 12, 300);
    expect(locked).toBeLessThan(300 * 0.2);
  });

  it('정예: 기절이 걸려 있는 동안 다시 걸어도 처음 기절보다 길어지지 않는다', () => {
    const { world } = simWorld();
    const e = sim(spawnTestEnemy(world, 't.elite', 300, 0));
    holdStill(e);
    const locked = hammer(world, e, 'stun', 20, 240, 0.5);
    // 0.5초 기절, 2초 틈: 4초 가운데 기절해 있는 몫은 4할을 넘지 않는다
    expect(locked).toBeLessThan(240 * 0.4);
  });

  it('보통 닭은 거듭 걸면 계속 묶인다 (틈은 우두머리 · 정예만)', () => {
    const { world } = simWorld();
    const e = sim(spawnTestEnemy(world, 't.dummy', 300, 0));
    const locked = hammer(world, e, 'stun', 20, 240, 0.5);
    expect(locked).toBe(240);
  });
});

// ── 함께하기: 방장과 손님을 편지함으로 잇는다 ─────────────────────────────────────

interface Side {
  world: World;
  kills: Array<{ ev: KillEvent; slot: number }>;
  xp: number;
}

function side(isHost: boolean, spec: CombatSpec): Side {
  const s: Side = { world: null as unknown as World, kills: [], xp: 0 };
  const hooks: Partial<WorldHooks> = {
    kill: (ev, slot) => {
      s.kills.push({ ev, slot });
    },
    xp: (n) => {
      s.xp += n;
    },
  };
  s.world = new World({ seed: spec.seed, isHost, hooks });
  s.world.outbox.enabled = true;
  for (let slot = 0; slot < 2; slot++) {
    s.world.addPlayer({ slot, name: `손님${slot + 1}`, charId: 't.char', local: slot === (isHost ? 0 : 1), metaMods: [], perks: [] });
  }
  s.world.beginCombat(spec);
  s.world.props.length = 0;
  s.world.propGrid.build(s.world.arena, s.world.props);
  s.world.breakables = 0;
  return s;
}

function pair(over: Partial<CombatSpec> = {}): { host: Side; guest: Side } {
  const spec = testSpec({ seed: 5, biomeId: 't.yard', nodeIndex: 0, ...over });
  const host = side(true, spec);
  const guest = side(false, spec);
  host.world.director!.done = true;
  return { host, guest };
}

const snaps: NetEnemyState[] = [];

function deliver(host: World, guest: World, shots = false): void {
  const h = host.outbox;
  const g = guest.outbox;
  for (const n of h.enemySpawns) guest.spawnReplicaEnemy(n);
  for (const s of host.snapshotEnemies(snaps)) guest.applyEnemyState(s);
  for (const d of h.enemyDeaths) guest.removeEnemyById(d.id, d);
  // 닭의 탄은 그 탄을 보는 시험에서만 넘긴다 (다른 시험의 손님이 맞지 않게)
  if (shots) for (const n of h.enemyShots) guest.spawnRemoteProjectile(n, 1);
  for (const n of h.enemyZones) guest.spawnRemoteZone(n);
  guest.applyEnemyStrikes(h.strikes);
  for (const n of h.pickupSpawns) guest.spawnReplicaPickup(n);
  for (const id of h.propBreaks) guest.breakPropById(id);
  guest.applyPlayerState(host.snapshotPlayer(0)!);
  guest.applyCombatState(host.combat);
  h.clear();
  host.applyRemoteHits(g.hits);
  host.applyPlayerState(guest.snapshotPlayer(1)!);
  g.clear();
}

function stepBoth(host: World, guest: World, n = 1, shots = false): void {
  for (let i = 0; i < n; i++) {
    host.step([input(), null]);
    guest.step([null, input()]);
    deliver(host, guest, shots);
  }
}

function barrelAt(world: World, x: number, y: number, id: number): SimProp {
  const def = Props.get('t.r.barrel');
  const prop: SimProp = { id, defId: def.id, x, y, r: def.r!, w: 0, h: 0, solid: true, hp: def.hp!, shake: 0, dead: false, def, rect: false, destructible: true };
  world.props.push(prop);
  world.propGrid.build(world.arena, world.props);
  world.breakables++;
  return prop;
}

describe('함께하기: 알', () => {
  it('방장에서 깨어나면 손님의 알은 걷히고 그 자리에 닭의 복제본이 선다', () => {
    const { host, guest } = pair();
    const egg = layEgg(host.world, null, 't.chick', 200, 0, 0.5)!;
    stepBoth(host.world, guest.world);
    const r = sim(guest.world.getEnemy(egg.id)!);
    expect(r.def.look.body).toBe('egg');
    stepBoth(host.world, guest.world, 60);
    expect(egg.dead).toBe(true);
    expect(guest.world.getEnemy(egg.id)).toBeNull();
    const chick = host.world.enemies.find((e) => !e.dead && e.defId === 't.chick')!;
    expect(chick).toBeDefined();
    const rc = sim(guest.world.getEnemy(chick.id)!);
    expect(rc.def.look.body).not.toBe('egg');
    expect(rc.hatchId).toBeNull();
    // 깨어난 것은 처치가 아니다
    expect(host.kills.length).toBe(0);
  });

  it('손님이 깬 알은 방장에서 깨지고(egg 처치, 손님 몫), 다시 깨어나지 않는다', () => {
    const { host, guest } = pair();
    const egg = layEgg(host.world, null, 't.chick', 200, 0, 0.5)!;
    stepBoth(host.world, guest.world, 15);
    const r = guest.world.getEnemy(egg.id)!;
    expect(r.spawnT).toBe(0);
    guest.world.players[1].x = 150;
    simP(guest.world.players[1]).build.weaponCtx.hit(r, { damage: 1e6, raw: true });
    stepBoth(host.world, guest.world, 60);
    expect(egg.dead).toBe(true);
    const k = host.kills.find((x) => x.ev.enemyId === egg.id)!;
    expect(k.slot).toBe(1);
    expect(k.ev.egg).toBe(true);
    expect(k.ev.defId).toBe('t.chick');
    expect(host.world.enemies.some((e) => !e.dead && e.defId === 't.chick')).toBe(false);
    expect(guest.world.getEnemy(egg.id)).toBeNull();
  });
});

describe('함께하기: 터지는 소품', () => {
  it('손님의 탄이 부순 통은 방장에서 터지고, 터져 쓰러진 닭은 손님이 잡은 것이다. 전조 원은 손님에게도 간다', () => {
    const { host, guest } = pair();
    const hb = barrelAt(host.world, 150, 0, 9101);
    const gb = barrelAt(guest.world, 150, 0, 9101);
    const victim = sim(spawnTestEnemy(host.world, 't.r.quiet', 150, 60, { spawnT: 0 }));
    stepBoth(host.world, guest.world);
    const me = simP(guest.world.players[1]);
    me.x = me.px = 100;
    me.y = me.py = 0;
    me.iframes = 0;
    me.build.weaponCtx.shoot({ proj: 't.shot', x: 100, y: 0, angle: 0, speed: 600, damage: 50, life: 1, raw: true });
    for (let i = 0; i < 20 && !hb.dead; i++) stepBoth(host.world, guest.world);
    expect(hb.dead).toBe(true);
    // 방장이 손님의 타격을 받아 부순 것은 다음 배달에 간다
    stepBoth(host.world, guest.world);
    expect(gb.dead).toBe(true);
    expect(victim.dead).toBe(true);
    expect(host.kills.find((k) => k.ev.enemyId === victim.id)!.slot).toBe(1);
    // 손님 기기에도 전조 원이 떴고, 0.45초 뒤 손님이 맞는다
    expect(guest.world.zones.some((z) => z.team === 1 && z.visual === 'telegraph')).toBe(true);
    const hp = me.hp;
    stepBoth(host.world, guest.world, 40);
    expect(me.hp).toBeLessThan(hp);
  });
});

describe('알: 맞물림', () => {
  it('깨어나는 틱에 깨진 알은 깨어나지 않는다 (둘 가운데 하나만)', () => {
    const { world, log } = simWorld();
    const egg = sim(layEgg(world, null, 't.chick', 200, 0, 0.5)!);
    runTicks(world, 200, undefined, () => egg.spawnT <= 0 && egg.hatchT <= DT * 1.01);
    expect(egg.dead).toBe(false);
    damageEnemy(world, egg, 1e6, 0, SRC_ENV, 'phys', false, 0, 0, null, 0, false);
    drainKills(world);
    runTicks(world, 30);
    expect(egg.dead).toBe(true);
    expect(world.enemies.some((e) => !e.dead && e.defId === 't.chick')).toBe(false);
    expect(log.kills.filter((k) => k.enemyId === egg.id).length).toBe(1);
  });

  it('기절한 알은 깨어나는 시계가 멈추고, 풀리면 이어 간다', () => {
    const { world } = simWorld();
    const egg = sim(layEgg(world, null, 't.chick', 200, 0, 1)!);
    runTicks(world, 13);
    const t0 = egg.hatchT;
    applyStatus(world, egg, 'stun', 1, 1, 0, -1);
    runTicks(world, 30);
    expect(egg.hatchT).toBeCloseTo(t0, 6);
    runTicks(world, 200);
    expect(egg.dead).toBe(true);
    expect(world.enemies.some((e) => !e.dead && e.defId === 't.chick')).toBe(true);
  });

  it('깨진 알은 아무것도 떨구지 않는다 (낟알도 없다)', () => {
    const { world, log } = simWorld();
    const egg = sim(layEgg(world, null, 't.chick', 200, 0, 5)!);
    runTicks(world, 15);
    damageEnemy(world, egg, 1e6, 0, SRC_ENV, 'phys', false, 0, 0, null, 0, false);
    drainKills(world);
    expect(egg.dead).toBe(true);
    expect(world.pickups.filter((p) => !p.dead).length).toBe(0);
    runTicks(world, 30);
    expect(log.xp).toBe(0);
  });
});

// ── 결정성: 깃발 전부 + 알 · 소품 · 메아리 · 전대 ───────────────────────────────

function allFlags(): RunMods {
  const m = baseRunMods();
  for (const f of COMBAT_FLAGS) m.flags[f] = true;
  return m;
}

/** worldHash 가 보지 않는 새 상태까지 섞은 지문 */
function deepPrint(w: World): string {
  const parts: string[] = [String(worldHash(w)), String(w.bossCrowsDone)];
  for (const e of w.enemies) {
    const s = sim(e);
    parts.push(`${s.id}:${s.lockImmune.toFixed(6)}:${s.hatchT.toFixed(6)}:${s.leader ? 1 : 0}:${s.fleeT.toFixed(4)}`);
  }
  for (const p of w.players) {
    const q = simP(p);
    parts.push(JSON.stringify(q.gauges), String(q.purseSteps), String(q.echoes.length), String(q.echoPower), String(q.dashMax), q.stats.get('moveSpeed').toFixed(6));
  }
  const d = w.director;
  if (d !== null) parts.push(`${d.escortT.toFixed(4)}:${d.escorts.size}:${d.raided}`);
  return parts.join('|');
}

function busyFight(seed: number, kind: 'fight' | 'boss'): string[] {
  const spec: Partial<CombatSpec> =
    kind === 'boss'
      ? { objective: 'boss', kind: 'boss', bossId: 't.f.idle', mods: allFlags(), biomeId: 't.f.mixed', nodeIndex: 3 }
      : { objective: 'survive', kind: 'fight', mods: allFlags(), biomeId: 't.f.mixed', nodeIndex: 3, budget: 10 };
  const { world } = simWorld({ seed, players: 2, idle: false, spec });
  for (const p of world.players) {
    p.stats.setMods('test', [{ stat: 'maxHp', add: 5000 }]);
    p.hp = p.maxHp;
    p.coins = 130;
    giveSkill(p, 't.f.bell');
    giveCard(p, 't.r.meter');
  }
  barrelAt(world, 260, 60, 9201);
  barrelAt(world, 330, 60, 9202);
  spawnTestEnemy(world, 't.layer', -300, 120);
  spawnTestEnemy(world, 't.f.crier', 400, -200);
  spawnTestEnemy(world, 't.burster', 500, 300);
  const e = sim(spawnTestEnemy(world, 't.elite', -350, -200));
  const prints: string[] = [];
  for (let t = 0; t < 2400; t++) {
    if (t % 45 === 0 && !e.dead) applyStatus(world, e, 'stun', 1, 0.5, 0, 0);
    const a = t * 0.013;
    world.step([input({ fire: t % 7 !== 0, aim: a, mx: Math.cos(a * 0.3), my: Math.sin(a * 0.3) }), input({ fire: true, aim: -a, skill: t % 300 === 0 })]);
    world.fx.length = 0;
    if ((t + 1) % 120 === 0) prints.push(deepPrint(world));
  }
  return prints;
}

describe('결정성 (깃발 전부)', () => {
  it('여느 싸움: 같은 씨앗 · 같은 조작이면 새 상태까지 같다', () => {
    const a = busyFight(11, 'fight');
    const b = busyFight(11, 'fight');
    expect(b).toEqual(a);
    expect(busyFight(12, 'fight')).not.toEqual(a);
  });

  it('우두머리 싸움(호위 · 끼워 울기 · 새벽 그을음): 같은 씨앗이면 같다', () => {
    const a = busyFight(21, 'boss');
    expect(busyFight(21, 'boss')).toEqual(a);
  });
});

// ── 깃발의 맞물림 ───────────────────────────────────────────────────────────────

describe('울음 잔치와 새벽 그을음', () => {
  it('끊긴 울음에는 엽전 · 낟알만, 다 운 울음에는 불길만 남는다', () => {
    const m = allFlags();
    const { world, player } = simWorld({ spec: { mods: m } });
    const cut = sim(spawnTestEnemy(world, 't.f.crier', 300, 0));
    const full = sim(spawnTestEnemy(world, 't.f.crier', -300, 0));
    runTicks(world, 120, undefined, () => cut.crowing && cut.crow > 0.3);
    playerCtx(player).hit(cut, { damage: 1e6, raw: true });
    const coinsAfterCut = world.pickups.filter((p) => !p.dead && p.kind === 'coin').length;
    expect(coinsAfterCut).toBeGreaterThan(0);
    const zonesBefore = world.zones.filter((z) => z.visual === 'fire' && z.team === 1).length;
    expect(zonesBefore).toBe(0);
    runTicks(world, 200, undefined, () => !full.crowing);
    expect(world.zones.filter((z) => z.visual === 'fire' && z.team === 1 && !z.dead).length).toBe(1);
    expect(world.pickups.filter((p) => !p.dead && p.kind === 'coin').length).toBe(coinsAfterCut);
  });
});

// ── 맞물림: 단계 · 소품 연쇄 · 두 대장 · 전대 · 메아리 ────────────────────────────

describe('기절 틈과 단계 바뀜', () => {
  it('얼어 있는 동안 단계가 바뀌어도 들어서기가 얼음이 풀린 뒤 이어 돌고, 그 뒤 틈이 선다', () => {
    const { world, boss } = bossFight('t.boss');
    simP(world.players[0]).iframes = 1e9;
    runTicks(world, 600, undefined, () => boss.boss!.phase === 0 && !boss.boss!.invuln && sim(boss).bossRun!.mode !== 1);
    applyStatus(world, boss, 'freeze', 1, 1, 0, -1);
    expect(boss.afflicted & SB_FREEZE).not.toBe(0);
    // 얼어 있는 채로 단계 경계까지 깎는다
    damageEnemy(world, boss, boss.maxHp, 0, SRC_ENV, 'phys', false, 0, 0, null, 0, false);
    runTicks(world, 1);
    expect(boss.boss!.phase).toBe(1);
    expect(boss.boss!.invuln).toBe(true);
    runTicks(world, 60, undefined, () => (boss.afflicted & SB_FREEZE) === 0);
    expect(boss.lockImmune).toBeGreaterThan(1.9);
    // 들어서기가 끝나 무늬가 돈다 (멈춰 서지 않는다)
    runTicks(world, 900, undefined, () => !boss.boss!.invuln);
    expect(boss.boss!.invuln).toBe(false);
  });
});

describe('소품 연쇄', () => {
  it('늘어선 통 다섯이 한 틱에 다 터지고, onBreak 는 안쪽부터 한 번씩 불린다', () => {
    const { world, player } = simWorld();
    const ids = [9301, 9302, 9303, 9304, 9305];
    const bs = ids.map((id, i) => barrelAt(world, 150 + i * 80, 200, id));
    const victim = sim(spawnTestEnemy(world, 't.tank', 470, 240));
    const hp = victim.hp;
    playerCtx(player).shoot({ proj: 't.shot', x: 150, y: 100, angle: Math.PI / 2, speed: 600, damage: 50, life: 1, raw: true });
    runTicks(world, 20, undefined, () => bs[0].dead);
    expect(bs.every((b) => b.dead)).toBe(true);
    expect(world.breakables).toBe(0);
    expect(rules.events).toEqual(['break:t.r.barrel:9305', 'break:t.r.barrel:9304', 'break:t.r.barrel:9303', 'break:t.r.barrel:9302', 'break:t.r.barrel:9301']);
    // 곁의 통 둘(9304 · 9305)의 터짐에 맞았다 (90 안)
    expect(hp - victim.hp).toBe(80);
    expect(world.zones.filter((z) => z.team === 1 && z.visual === 'telegraph').length).toBe(5);
  });
});

describe('두 대장: 둘이 한꺼번에 쓰러질 때', () => {
  it('두 대장이 같은 틱에 쓰러지면 빈 두 자리를 다음 서열이 채운다', () => {
    const m = baseRunMods();
    m.flags.twoLeaders = true;
    const { world, player } = simWorld({ spec: { mods: m } });
    const f = spawnFlockOf(world, 6);
    expect(f.filter((e) => e.leader).length).toBe(2);
    const ctx = playerCtx(player);
    ctx.hit(f[0], { damage: 999, raw: true });
    ctx.hit(f[1], { damage: 999, raw: true });
    runTicks(world, 120);
    expect(f.filter((e) => !e.dead && e.leader).map((e) => e.rank)).toEqual([2, 3]);
  });
});

function spawnFlockOf(world: World, n: number): SimEnemy[] {
  const f = spawnTestFlock(
    world,
    [
      { enemy: 't.leader', count: 1 },
      { enemy: 't.minion', count: n - 1 },
    ],
    400,
    0,
  ).map(sim);
  for (const e of f) holdStill(e);
  return f;
}

describe('쓰러지는 연출의 감시', () => {
  it('긴 무늬 도중에 쓰러져도 기본 쓰러짐 연출(1.5초)이 끝까지 돈다', () => {
    const { world, player, boss } = bossFight('t.r.warden');
    simP(player).iframes = 1e9;
    rules.bossRun = function* () {
      rules.events.push('long.start');
      yield 20;
    };
    runTicks(world, 600, undefined, () => rules.events.indexOf('long.start') >= 0);
    // 무늬가 9초째 돌고 있다 (DEATH_MAX 8초보다 길다)
    runTicks(world, 9 * 60);
    expect(boss.boss!.invuln).toBe(false);
    playerCtx(player).hit(boss, { damage: 1e9, raw: true });
    expect(sim(boss).bossRun!.dying).toBe(true);
    const t0 = world.time;
    runTicks(world, 400, undefined, () => boss.dead);
    expect(boss.dead).toBe(true);
    expect(world.time - t0).toBeGreaterThan(1.4);
  });
});

describe('함께하기: 막기와 온 자리', () => {
  it('손님이 친 우두머리의 막기는 손님 기기(미리 보기)와 방장(판정)에서 같은 온 자리를 받는다', () => {
    const { host, guest } = pair({ objective: 'boss', kind: 'boss', bossId: 't.r.warden' });
    const boss = sim(host.world.getEnemy(host.world.combat.bossId)!);
    for (let i = 0; i < 400 && boss.boss!.invuln; i++) stepBoth(host.world, guest.world);
    expect(boss.boss!.invuln).toBe(false);
    const r = guest.world.getEnemy(boss.id)!;
    expect(r.boss!.invuln).toBe(false);
    const me = simP(guest.world.players[1]);
    me.x = me.px = boss.x - 200;
    me.y = me.py = boss.y;
    rules.guards.length = 0;
    rules.bossGuardMul = 0.5;
    const hp = boss.hp;
    me.build.weaponCtx.hit(r, { damage: 40, raw: true });
    stepBoth(host.world, guest.world);
    const bossCalls = rules.guards.filter((g) => g.who === 'boss');
    // 손님의 미리 보기 한 번, 방장의 판정 한 번
    expect(bossCalls.length).toBe(2);
    expect(bossCalls[0].from).toEqual(bossCalls[1].from);
    expect(Math.cos(bossCalls[1].from!.dir)).toBeGreaterThan(0.99);
    expect(hp - boss.hp).toBeCloseTo(20, 6);
  });
});

describe('되살리기 · 다시 세우기와 새 상태', () => {
  it('구성을 다시 세우면 쥔 출처의 눈금은 남고, 내려놓은 출처의 눈금은 걷힌다', () => {
    const { player } = simWorld();
    giveCard(player, 't.r.meter');
    expect(player.gauges['card:t.r.meter#stack']).toEqual({ value: 1, max: 3, style: 'pips' });
    const weapon = { defId: player.weapon.defId, level: player.weapon.level, awakened: player.weapon.awakened };
    restoreBuild(player, { weapon, skills: [], cards: [{ defId: 't.r.meter', stacks: 1 }] });
    expect(player.gauges['card:t.r.meter#stack']).toEqual({ value: 1, max: 3, style: 'pips' });
    restoreBuild(player, { weapon, skills: [], cards: [] });
    expect(player.gauges['card:t.r.meter#stack']).toBeUndefined();
  });

  it("판 진행 층이 스탯 출처를 다시 세우며 'purse' · 'echo' 를 걷어도 다음 틱에 되건다", () => {
    const m = baseRunMods();
    m.flags.heavyPurse = true;
    m.flags.skillEcho = true;
    const { world, player } = simWorld({ spec: { mods: m } });
    const p = simP(player);
    giveSkill(player, 't.aura');
    p.coins = 200;
    runTicks(world, 1);
    const slow = p.stats.get('moveSpeed');
    const power = p.stats.get('skillPower');
    expect(p.stats.modsOf('purse').length).toBe(1);
    // settle 처럼: 밤손님 · 굴의 것 밖의 출처를 다 걷는다
    for (const id of p.stats.sourceIds()) if (id !== 'char' && id !== 'meta' && !id.startsWith('skill:')) p.stats.clearMods(id);
    runTicks(world, 1);
    expect(p.stats.get('moveSpeed')).toBeCloseTo(slow, 9);
    expect(p.stats.get('skillPower')).toBeCloseTo(power, 9);
  });
});

describe('우두머리 울음 셈의 수명', () => {
  it('싸움을 닫은 뒤(endCombat)에도 읽을 수 있고, 다음 싸움을 열 때 0 이 된다', () => {
    const { world, boss } = bossFight('t.r.warden');
    simP(world.players[0]).iframes = 1e9;
    rules.bossRun = function* (ctx) {
      yield* ctx.crow({ charge: 0.5, damage: 0, radius: 100 });
    };
    runTicks(world, 600, undefined, () => rules.events.indexOf('warden.done') >= 0);
    expect(sim(boss).bossRun!.crowsDone).toBe(1);
    expect(world.bossCrowsDone).toBe(1);
    // 판 진행 층은 싸움을 닫은 뒤 지도로 가며 읽는다
    world.endCombat();
    expect(world.bossCrowsDone).toBe(1);
    world.beginCombat(testSpec({ seed: 3, biomeId: 't.yard', nodeIndex: 0 }));
    expect(world.bossCrowsDone).toBe(0);
  });
});

describe('함께하기: 싸움이 닫힐 때 손님 기기의 닭 탄', () => {
  const liveShots = (w: World): number => w.projectiles.filter((p) => !p.dead && p.team === 1).length;

  it('우두머리가 쓰러지면 방장처럼 손님 기기의 닭 탄 · 장판도 걷힌다 (쓰러지기 직전에 뿌린 탄까지)', () => {
    const { host, guest } = pair({ objective: 'boss', kind: 'boss', bossId: 't.r.warden' });
    const H = host.world;
    const G = guest.world;
    simP(H.players[0]).iframes = 1e9;
    simP(G.players[1]).iframes = 1e9;
    const boss = sim(H.getEnemy(H.combat.bossId)!);
    for (let i = 0; i < 400 && boss.boss!.invuln; i++) stepBoth(H, G, 1, true);
    expect(boss.boss!.invuln).toBe(false);
    rules.bossRun = function* () {
      yield 20;
    };
    // 느리고 오래 가는 탄 다섯: 쓰러진 뒤에도 몇 초는 날아갈 것이다
    for (let k = 0; k < 5; k++) spawnEnemyShot(H, boss, { proj: 't.eb', angle: k, speed: 20, damage: 1, life: 30 }, boss.x, boss.y);
    stepBoth(H, G, 1, true);
    expect(liveShots(G)).toBe(5);
    // 같은 편지에 "쓰러지기 직전 탄"과 "쓰러짐"이 함께 실린다
    spawnEnemyShot(H, boss, { proj: 't.eb', angle: 0, speed: 20, damage: 1, life: 30 }, boss.x, boss.y);
    playerCtx(H.players[0]).hit(boss, { damage: 1e9, raw: true });
    expect(boss.bossRun!.dying).toBe(true);
    expect(liveShots(H)).toBe(0);
    stepBoth(H, G, 2, true);
    expect(liveShots(G)).toBe(0);
  });

  it('길목을 이겨 싸움이 닫히면 손님 기기의 닭 탄도 걷힌다', () => {
    const { host, guest } = pair();
    const H = host.world;
    const G = guest.world;
    simP(G.players[1]).iframes = 1e9;
    for (let k = 0; k < 4; k++) spawnEnemyShot(H, null, { proj: 't.eb', angle: k, speed: 20, damage: 1, life: 30 }, 300, 300);
    stepBoth(H, G, 1, true);
    expect(liveShots(G)).toBe(4);
    H.combat.cleared = true;
    H.projectiles.forEach((p) => {
      if (p.team === 1) p.dead = true;
    });
    stepBoth(H, G, 2, true);
    expect(liveShots(G)).toBe(0);
  });
});
