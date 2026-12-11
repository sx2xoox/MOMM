/**
 * 깊이 20 (D1 · D2, docs/plan/meta.md §1). 깊이 n 을 고르면 1~n 이 낮은 것부터 다 켜진다(buildRunMods).
 * 걸음마다 그 깊이와 바로 앞 깊이의 판을 나란히 세워, 그 걸음이 더한 것이 싸움터나 판에서 실제로 일어나는지 본다.
 * 싸움은 진짜 콘텐츠(족제비 · 초경)로 돌린다. 족제비의 재주는 걷어 내서 시험 닭을 건드리지 않게 한다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { EMPTY_INPUT } from '@/input/types';
import { P } from '@/render/palette';
import { BOSS_CROW, BOSS_CROW_EVERY } from '@/sim/boss';
import { CROW_SHAVE, CROW_SHAVE_STUBBORN } from '@/sim/damage';
import { ESCORT_EVERY, ESCORT_FIRST, RAID_AT } from '@/sim/director';
import { DAWN_LINGER } from '@/sim/enemies';
import { PROMOTE_DELAY, QUICK_PROMOTE_DELAY } from '@/sim/flocks';
import type { SimEnemy, SimPlayer } from '@/sim/internal';
import { baseRunMods } from '@/sim/mods';
import { spawnPickup } from '@/sim/pickups';
import { Biomes, Mutators } from '@/sim/registry';
import { buildRunMods, combatSpec, feathersFor, pilotStep, price, REST_HEAL, Run } from '@/sim/run';
import { countFx, giveCard, killAll, makeTestWorld, playerCtx, removeSkill, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { TestWorldOpts } from '@/sim/testkit';
import { DT } from '@/sim/types';
import type { MapNode, Offer, RunConfig, RunMods } from '@/sim/types';
import type { World } from '@/sim/world';

const sim = (e: unknown): SimEnemy => e as SimEnemy;
const simP = (p: unknown): SimPlayer => p as SimPlayer;
const ticks = (s: number): number => Math.round(s / DT);
const ids = Array.from({ length: 20 }, (_, i) => `gipi${String(i + 1).padStart(2, '0')}`);

/** 깊이 n 의 판 수치 (변덕 없이) */
const at = (depth: number): RunMods => buildRunMods(depth, []).mods;

/** 깊이 n 의 싸움 하나. 밤손님은 재주를 내려놓고 서 있기만 한다 */
function fight(depth: number, opts: TestWorldOpts = {}): ReturnType<typeof makeTestWorld> {
  const t = makeTestWorld({ ...opts, spec: { ...opts.spec, mods: at(depth) } });
  for (const p of t.world.players) for (const s of [...p.skills]) removeSkill(p, s.defId);
  return t;
}

/** 밤손님은 맞지 않는다 (오래 돌리는 싸움) */
function untouchable(w: World): void {
  for (const p of w.players) simP(p).iframes = 1e9;
}

/** 우는 닭 하나를 세우고 울음 게이지가 fill 을 넘을 때까지 돌린다 (0 이면 모으기 시작한 틱) */
function crier(depth: number, fill = 0): ReturnType<typeof fight> & { crier: SimEnemy } {
  const t = fight(depth);
  const c = sim(spawnTestEnemy(t.world, 'ureumdak', 380, 0));
  runTicks(t.world, ticks(20), undefined, () => c.crowing && c.crow > fill);
  expect(c.crowing).toBe(true);
  return { ...t, crier: c };
}

/** 우두머리 싸움 (기본은 새벽잡이). 밤손님은 맞지 않는다 */
function bossFight(depth: number, bossId = 'saebyeokjabi'): ReturnType<typeof fight> & { boss: SimEnemy } {
  const t = fight(depth, { idle: false, spec: { objective: 'boss', kind: 'boss', bossId } });
  untouchable(t.world);
  return { ...t, boss: sim(t.world.getEnemy(t.world.combat.bossId)) };
}

/** 대장 있는 무리 (암탉 넷). 서열 0 이 대장이다 */
function henFlock(w: World): SimEnemy[] {
  return spawnTestFlock(w, [{ enemy: 'amtak', count: 4 }], 420, 0).map(sim);
}

// ── 판 (Run) ────────────────────────────────────────────────────────────────

const QUIET = { seenStory: (): boolean => true };

function config(depth: number, seed: string, perks: string[] = []): RunConfig {
  return {
    seed,
    mode: 'story',
    depth,
    whims: [],
    players: [{ slot: 0, name: '시험', charId: 'jokjebi', local: true }],
    metaMods: [[]],
    perks: [perks],
    unlocked: [],
  };
}

/** 고르기 자리에서 남의 차례를 기다리면 넘기고, 아니면 조종사가 고른다 */
function outside(run: Run): boolean {
  if ((run.phase === 'offer' || run.phase === 'levelup') && run.offer === null && run.waitingOn.length > 0) {
    run.remoteDone(run.waitingOn[0]);
    return true;
  }
  return pilotStep(run);
}

/** 싸움을 이긴다: 닭을 거듭 쓰러뜨리고 주울 것을 끌어온다. 단계 올림은 levelup 이 먼저 본다 */
function winFight(run: Run, levelup?: (o: Offer) => void): void {
  for (let i = 0; i < 300 * 60 && (run.phase === 'combat' || run.phase === 'levelup'); i++) {
    if (run.phase === 'levelup') {
      if (run.offer !== null) levelup?.(run.offer);
      if (!outside(run)) throw new Error('단계 올림에서 멈췄다');
      continue;
    }
    const w = run.world;
    untouchable(w);
    if (i % 6 === 0) killAll(w, 0);
    for (const pk of w.pickups) pk.towardId = 0;
    run.step([EMPTY_INPUT]);
    w.fx.length = 0;
  }
  if (run.phase === 'combat' || run.phase === 'levelup') throw new Error('싸움이 끝나지 않았다');
}

function toMap(run: Run): void {
  for (let guard = 0; guard < 2000 && run.phase !== 'map' && run.phase !== 'ended'; guard++) {
    if (run.phase === 'combat') winFight(run);
    else if (!outside(run)) throw new Error(`${run.phase} 에서 멈췄다`);
  }
}

/**
 * 지도를 걸어 kind 길목이 고를 수 있는 자리에 올 때까지 간다. 길은 지도만 보고 정한다(싸움 → 첫 길목).
 * 그래서 지도가 같은 두 깊이는 같은 씨앗에서 같은 길을 걷는다.
 */
function walkTo(run: Run, kind: MapNode['kind']): MapNode | null {
  for (let guard = 0; guard < 12 && run.phase === 'map'; guard++) {
    const hit = run.choices().find((n) => n.kind === kind);
    if (hit) return hit;
    const next = run.choices().find((n) => n.kind === 'fight') ?? run.choices()[0];
    run.pickNode(next.id);
    toMap(run);
  }
  return null;
}

/** 두 깊이에서 같은 씨앗으로 kind 길목 앞까지 걸어간다 */
function twin(kind: MapNode['kind'], depths: [number, number], base: string): [Run, Run, MapNode] {
  for (let i = 0; i < 30; i++) {
    const a = Run.create(config(depths[0], `${base}/${i}`), QUIET);
    const node = walkTo(a, kind);
    if (node === null) continue;
    const b = Run.create(config(depths[1], `${base}/${i}`), QUIET);
    const same = walkTo(b, kind);
    expect(same?.id).toBe(node.id);
    return [a, b, node];
  }
  throw new Error(`${kind} 길목을 찾지 못했다`);
}

/** 첫 싸움 길목에 들어선 판 */
function firstFight(depth: number, seed: string, perks: string[] = []): Run {
  const run = Run.create(config(depth, seed, perks), QUIET);
  const node = run.choices().find((n) => n.kind === 'fight')!;
  expect(run.pickNode(node.id)).toBe(true);
  expect(run.phase).toBe('combat');
  return run;
}

// ── 정의와 쌓임 ────────────────────────────────────────────────────────────

/** meta.md §1 표를 그대로 옮긴 값: 깊이 n 의 판 수치 */
function expected(n: number): RunMods {
  const m = baseRunMods();
  const on = (d: number, f: () => void): void => {
    if (n >= d) f();
  };
  on(1, () => (m.eliteChance += 0.25));
  on(2, () => (m.crowSpeed *= 1.15));
  on(3, () => (m.spawnRate *= 1.12));
  on(4, () => (m.flags.extraHunt = true));
  on(5, () => (m.extraAffixes += 1));
  on(6, () => (m.healing *= 0.8));
  on(7, () => (m.enemyDamage *= 1.12));
  on(8, () => (m.flags.crowStubborn = true));
  on(9, () => (m.coins *= 0.8));
  on(10, () => (m.flags.bossEscort = true));
  on(11, () => m.playerMods.push({ stat: 'dashCooldown', pct: 0.2 }));
  on(12, () => (m.flags.dawnLingers = true));
  on(13, () => (m.flags.eliteRaid = true));
  on(14, () => (m.flags.costlyShop = true));
  on(15, () => (m.flags.bossCrows = true));
  on(16, () => (m.flags.quickHeir = true));
  on(17, () => {
    m.enemyHp *= 1.15;
    m.bossHp *= 1.15;
  });
  on(18, () => (m.flags.dawnQuick = true));
  on(19, () => (m.flags.noRestHeal = true));
  on(20, () => (m.flags.fewerChoices = true));
  return m;
}

describe('깊이 20 · 정의와 쌓임', () => {
  it('gipi01–gipi20 이 깊이 1–20 에 하나씩 선다. 깊이에는 bounty 도 여는 업적도 없다', () => {
    const depths = Mutators.all().filter((m) => m.kind === 'depth');
    for (let d = 1; d <= 20; d++) {
      expect(depths.filter((m) => m.depth === d).map((m) => m.id)).toEqual([ids[d - 1]]);
      const def = Mutators.get(ids[d - 1]);
      expect(def.kind).toBe('depth');
      expect(def.bounty).toBeUndefined();
      expect(def.unlock).toBeUndefined();
      expect(def.name.ko.length).toBeGreaterThan(0);
      expect(def.detail!.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('깊이 n 의 판 수치는 1~n 을 낮은 것부터 쌓은 값이다 (meta.md §1 표)', () => {
    for (let n = 0; n <= 20; n++) {
      const { mods, bounty } = buildRunMods(n, []);
      const want = expected(n);
      for (const k of ['enemyHp', 'enemyDamage', 'enemySpeed', 'spawnRate', 'eliteChance', 'bossHp', 'xp', 'coins', 'healing', 'extraAffixes', 'crowSpeed'] as const) {
        expect(mods[k], `깊이 ${n} 의 ${k}`).toBeCloseTo(want[k], 9);
      }
      expect(mods.playerMods).toEqual(want.playerMods);
      expect(mods.flags).toEqual(want.flags);
      // 깊이는 깃털 배율을 따로 받는다 (변덕의 bounty 와 섞이지 않는다)
      expect(bounty).toBe(0);
    }
  });

  it('깊이 20 은 걸음 스물이 다 켜진 판이다: 체력만 올리는 걸음은 17 하나다', () => {
    const m = at(20);
    expect(m.enemyHp).toBeCloseTo(1.15);
    expect(m.bossHp).toBeCloseTo(1.15);
    expect(m.enemySpeed).toBe(1);
    expect(m.xp).toBe(1);
    expect(Object.keys(m.flags).sort()).toEqual(
      ['bossCrows', 'bossEscort', 'costlyShop', 'crowStubborn', 'dawnLingers', 'dawnQuick', 'eliteRaid', 'extraHunt', 'fewerChoices', 'noRestHeal', 'quickHeir'].sort(),
    );
    // 한 걸음씩 내려가면 앞 깊이에 없던 것이 하나씩 붙는다
    for (let n = 1; n <= 20; n++) expect(JSON.stringify(at(n))).not.toBe(JSON.stringify(at(n - 1)));
  });

  it('깊이는 깃털을 걸음마다 +12% 따로 불린다: 이긴 판 420 이 깊이 10 에 920, 20 에 1,430 안팎 (meta.md §0)', () => {
    // 시작 6 + 길목 207 + 우두머리 132 + 이김 60 = 405, 상자와 사건의 덤 15
    const won = (depth: number): number => feathersFor({ nodeFeathers: 207, bonusFeathers: 15, bossKills: 6, won: true, depth, bounty: buildRunMods(depth, []).bounty });
    expect(won(0)).toBe(420);
    expect(Math.abs(won(10) / 920 - 1)).toBeLessThan(0.03);
    expect(Math.abs(won(20) / 1430 - 1)).toBeLessThan(0.03);
  });
});

// ── 걸음마다 ────────────────────────────────────────────────────────────────

describe('깊이 20 · 걸음마다 판이 실제로 바뀐다', () => {
  it('깊이 1 · 대장 기질: 연출가가 보낸 무리의 대장닭 넷에 하나꼴로 수식어를 달고 온다', () => {
    const share = (depth: number): { leaders: number; marked: number } => {
      let leaders = 0;
      let marked = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const { world } = fight(depth, { seed, idle: false, spec: { objective: 'survive' } });
        untouchable(world);
        const seen = new Set<number>();
        for (let t = 0; t < ticks(50); t++) {
          runTicks(world, 1);
          for (const f of world.flocks) {
            if (seen.has(f.id)) continue;
            seen.add(f.id);
            const head = f.members[0];
            if (head === undefined || !head.leader) continue;
            leaders++;
            if (head.affixes.length > 0) marked++;
          }
          if (t % 45 === 44) killAll(world);
        }
      }
      return { leaders, marked };
    };
    const off = share(0);
    const on = share(1);
    expect(off.leaders).toBeGreaterThan(30);
    expect(off.marked).toBe(0);
    expect(on.leaders).toBeGreaterThan(30);
    expect(on.marked / on.leaders).toBeGreaterThan(0.12);
    expect(on.marked / on.leaders).toBeLessThan(0.4);
  });

  it('깊이 2 · 이른 울음: 울음이 15% 빨리 차서 울음닭이 더 일찍 다 운다', () => {
    const crow = (depth: number): { rate: number; took: number } => {
      const { world, crier: c } = crier(depth);
      untouchable(world);
      const rate = c.crowRate;
      const from = world.time;
      runTicks(world, ticks(10), undefined, () => countFx(world, 'crowRelease') > 0);
      expect(countFx(world, 'crowRelease')).toBe(1);
      return { rate, took: world.time - from };
    };
    const slow = crow(1);
    const quick = crow(2);
    expect(slow.rate).toBeCloseTo(1 / 6, 6);
    expect(quick.rate / slow.rate).toBeCloseTo(1.15, 6);
    expect(quick.took).toBeCloseTo(slow.took / 1.15, 1);
  });

  it('깊이 2 · 이른 울음: 우두머리의 울음도 같은 배율을 탄다', () => {
    // 첫닭 흉내(깊이 15)의 울음은 3초를 모은다. 깊이 15 는 이른 울음을 품고 있다
    const { world, boss } = bossFight(15);
    runTicks(world, ticks(BOSS_CROW_EVERY + 20), undefined, () => boss.crowing && boss.crowRadius === BOSS_CROW.radius);
    expect(boss.crowing).toBe(true);
    expect(boss.crowRate).toBeCloseTo(1.15 / BOSS_CROW.charge, 6);
  });

  it('깊이 3 · 떼거리: 무리 하나의 예산이 12% 커지고, 같은 싸움에 닭이 더 나온다', () => {
    let fewer = 0;
    let more = 0;
    for (let i = 0; i < 6; i++) {
      const a = firstFight(2, `gipi03/${i}`);
      const b = firstFight(3, `gipi03/${i}`);
      expect(b.world.spec!.budget / a.world.spec!.budget).toBeCloseTo(1.12, 9);
      for (const run of [a, b]) {
        untouchable(run.world);
        for (let t = 0; t < ticks(12); t++) run.step([EMPTY_INPUT]);
      }
      fewer += a.world.enemies.length;
      more += b.world.enemies.length;
    }
    expect(more).toBeGreaterThan(fewer * 1.04);
  });

  it('깊이 4 · 사냥철: 경마다 사냥 길목이 하나 더 선다', () => {
    let plain = 0;
    let deep = 0;
    for (let i = 0; i < 12; i++) {
      const hunts = (depth: number): number => Run.create(config(depth, `gipi04/${i}`), QUIET).map.nodes.filter((n) => n.kind === 'hunt').length;
      const a = hunts(3);
      const b = hunts(4);
      expect(b).toBeGreaterThan(a);
      plain += a;
      deep += b;
    }
    expect(deep - plain).toBe(12);
  });

  it('깊이 5 · 두 겹 물림: 대장을 물려받은 닭이 수식어를 둘 단다', () => {
    const heir = (depth: number): SimEnemy => {
      const { world, player } = fight(depth, { spec: { depth: 12 } });
      const flock = henFlock(world);
      for (const m of flock) expect(m.affixes.length).toBe(0);
      playerCtx(player).hit(flock[0], { damage: 1e4, raw: true });
      runTicks(world, ticks(PROMOTE_DELAY + 0.2), undefined, () => flock.slice(1).some((m) => m.leader));
      const next = flock.slice(1).find((m) => m.leader);
      expect(next).toBeDefined();
      return next!;
    };
    expect(heir(4).affixes.length).toBe(1);
    expect(heir(5).affixes.length).toBe(2);
  });

  it('깊이 6 · 덜 익은 홍시: 무엇으로 낫든 20% 덜 낫는다', () => {
    const healed = (depth: number): number => {
      const { player } = fight(depth);
      simP(player).hp = 40;
      playerCtx(player).heal(30);
      return player.hp - 40;
    };
    expect(healed(5)).toBeCloseTo(30);
    expect(healed(6)).toBeCloseTo(24);
  });

  it('깊이 6 · 덜 익은 홍시: 싸움터에서 주운 홍시도 덜 채운다', () => {
    const ate = (depth: number): number => {
      const { world, player } = fight(depth);
      simP(player).hp = 40;
      spawnPickup(world, 'heal', player.x + 10, player.y, 0, 0);
      runTicks(world, 120, undefined, () => world.pickups.length === 0);
      expect(world.pickups.length).toBe(0);
      return player.hp - 40;
    };
    const ripe = ate(5);
    expect(ripe).toBeGreaterThan(10);
    expect(ate(6) / ripe).toBeCloseTo(0.8, 2);
  });

  it('깊이 7 · 날 선 부리: 닭이 주는 피해가 12% 는다', () => {
    const bite = (depth: number): number => {
      const { world, player } = fight(depth);
      expect(world.threat).toBeCloseTo(depth >= 7 ? 1.12 : 1, 9);
      spawnTestEnemy(world, 'amtak', player.x + 20, player.y);
      runTicks(world, ticks(10), undefined, () => player.hp < player.maxHp);
      expect(player.hp).toBeLessThan(player.maxHp);
      return player.maxHp - player.hp;
    };
    const dull = bite(6);
    const sharp = bite(7);
    expect(sharp / dull).toBeCloseTo(1.12, 6);
  });

  it('깊이 8 · 끈질긴 울음: 맞은 울음닭의 울음이 반만 깎인다', () => {
    const shaved = (depth: number): number => {
      const { player, crier: c } = crier(depth, 0.5);
      const before = c.crow;
      playerCtx(player).hit(c, { damage: 8, raw: true });
      expect(c.crowing).toBe(true);
      return before - c.crow;
    };
    expect(shaved(7)).toBeCloseTo((8 / 34) * CROW_SHAVE, 6);
    expect(shaved(8)).toBeCloseTo((8 / 34) * CROW_SHAVE_STUBBORN, 6);
    expect(CROW_SHAVE_STUBBORN / CROW_SHAVE).toBe(0.5);
  });

  it('깊이 9 · 빈 주머니: 주운 엽전이 20% 준다', () => {
    const picked = (depth: number): number => {
      const { world, player, log } = fight(depth);
      spawnPickup(world, 'coin', player.x + 10, player.y, 10, 0);
      runTicks(world, 120, undefined, () => world.pickups.length === 0);
      expect(world.pickups.length).toBe(0);
      expect(player.coins).toBe(log.coins);
      return log.coins;
    };
    expect(picked(8)).toBe(10);
    expect(picked(9)).toBe(8);
  });

  it('깊이 10 · 우두머리 호위: 우두머리 싸움 15초에 대장 있는 그 경의 무리가 온다', () => {
    for (const depth of [9, 10]) {
      const { world } = bossFight(depth);
      const d = world.director!;
      runTicks(world, ticks(ESCORT_FIRST) - 3);
      expect(d.escorts.size).toBe(0);
      runTicks(world, ticks(6));
      if (depth < 10) {
        expect(d.escorts.size).toBe(0);
        expect(d.escortT).toBe(-1);
        continue;
      }
      expect(d.escorts.size).toBe(1);
      const f = [...d.escorts][0];
      expect(f.members.length).toBeGreaterThan(1);
      expect(f.members[0].leader).toBe(true);
      const kin = new Set(Biomes.get('chogyeong').spawns.map((s) => s.enemy));
      for (const m of f.members) expect(kin.has(m.defId)).toBe(true);
    }
  });

  it('깊이 10 · 우두머리 호위: 그 뒤 30초마다 하나씩 오고, 우두머리가 쓰러지면 낟알 없이 흩어진다', () => {
    const { world, player, boss, log } = bossFight(10);
    const d = world.director!;
    const sent = new Set<number>();
    const watch = (): void => {
      for (const f of d.escorts) sent.add(f.id);
    };
    runTicks(world, ticks(ESCORT_FIRST + 1), undefined, () => (watch(), false));
    expect(sent.size).toBe(1);
    runTicks(world, ticks(ESCORT_EVERY - 2), undefined, () => (watch(), false));
    expect(sent.size).toBe(1);
    runTicks(world, ticks(3), undefined, () => (watch(), false));
    expect(sent.size).toBe(2);
    const escorts = world.enemies.filter((e) => !e.dead && e.flock !== null && sent.has(e.flock.id)).map((e) => e.id);
    expect(escorts.length).toBeGreaterThan(2);
    // 우두머리를 쓰러뜨린다 (단계를 넘기며 무적인 동안은 기다린다)
    for (let i = 0; i < 40 && !sim(boss).dead; i++) {
      if (boss.boss !== null && !boss.boss.invuln) playerCtx(player).hit(boss, { damage: boss.maxHp, raw: true });
      runTicks(world, ticks(0.5));
    }
    expect(d.escortT).toBe(-1);
    runTicks(world, ticks(10), undefined, () => log.cleared);
    runTicks(world, ticks(3));
    const killed = new Set(log.kills.map((k) => k.enemyId));
    for (const id of escorts) {
      expect(killed.has(id), `호위 ${id} 는 잡힌 것으로 세지 않는다`).toBe(false);
      expect(world.getEnemy(id)).toBeNull();
    }
  });

  it('깊이 10 · 우두머리 호위: 호위를 잡아도 닭과 대장닭으로 센다. 서열 패(판돈)가 우두머리 싸움에서도 일감을 얻는다', () => {
    const { world, player, log } = bossFight(10);
    giveCard(player, 'pandon');
    runTicks(world, ticks(ESCORT_FIRST + 0.5));
    const [f] = [...world.director!.escorts];
    const head = sim(f.members[0]);
    runTicks(world, ticks(3), undefined, () => f.members.every((m) => m.spawnT <= 0));
    const purse = player.coins;
    playerCtx(player).hit(head, { damage: 1e5, raw: true });
    runTicks(world, 1);
    expect(log.kills.some((k) => k.enemyId === head.id && k.leader && k.usurp === 1)).toBe(true);
    expect(log.counters.usurps).toBe(1);
    // 판돈 1장: 첫 대장 엽전 +2 (줍는 엽전이 아니라 곧장 든다)
    expect(player.coins - purse).toBe(2);
    // 깊이 10 은 두 겹 물림(5)을 품는다: 호위 무리를 물려받은 닭도 수식어 둘
    const n = runTicks(world, ticks(3), undefined, () => f.members.some((m) => m.leader && !m.dead));
    expect(n).toBeLessThan(ticks(3));
    expect(f.members.find((m) => m.leader && !m.dead)!.affixes.length).toBe(2);
  });

  it('깊이 10 · 15: 첫닭 싸움에는 호위만 붙고 끼워 우는 울음이 없다. 어미 싸움에는 둘 다 없다', () => {
    const watch = (id: string): { mimic: boolean; escort: boolean } => {
      const { world, boss } = bossFight(15, id);
      let mimic = false;
      let escort = false;
      runTicks(world, ticks(BOSS_CROW_EVERY + 15), undefined, () => {
        escort ||= world.director!.escorts.size > 0;
        if (boss.crowing && boss.crowRadius === BOSS_CROW.radius && boss.crowDamage === BOSS_CROW.damage) mimic = true;
        return false;
      });
      // 우두머리는 그동안 내내 서서 싸웠다
      expect(boss.dead).toBe(false);
      expect(world.combat.cleared).toBe(false);
      expect(world.time).toBeGreaterThan(BOSS_CROW_EVERY + 14);
      return { mimic, escort };
    };
    // 견줄 거리: 여느 우두머리(알할멈)는 둘 다 받는다
    expect(watch('alhalmeom')).toEqual({ mimic: true, escort: true });
    expect(watch('cheotdak')).toEqual({ mimic: false, escort: true });
    expect(watch('eomi')).toEqual({ mimic: false, escort: false });
  });

  it('깊이 11 · 무거운 발: 회피가 20% 더디게 찬다', () => {
    const recharge = (depth: number): number => {
      const { world, player } = fight(depth);
      const p = simP(player);
      expect(player.stats.get('dashCooldown')).toBeCloseTo(depth >= 11 ? 1.2 : 1, 9);
      const full = p.dashCharges;
      runTicks(world, 1, { dash: true });
      expect(p.dashCharges).toBe(full - 1);
      return runTicks(world, ticks(10), undefined, () => p.dashCharges === full);
    };
    const light = recharge(10);
    const heavy = recharge(11);
    expect(light * DT).toBeCloseTo(1.6, 1);
    expect(heavy / light).toBeCloseTo(1.2, 1);
  });

  it('깊이 12 · 새벽 그을음: 다 운 자리에 둘레 110 의 새벽빛 불길이 4초 남는다', () => {
    for (const depth of [11, 12]) {
      const { world, crier: c } = crier(depth);
      untouchable(world);
      runTicks(world, ticks(10), undefined, () => countFx(world, 'crowRelease') > 0);
      // 울음이 터질 때 퍼지는 새벽 고리(ring)는 깊이와 상관없이 나온다. 남는 것은 둥근 불길이다
      const lingers = world.zones.filter((z) => z.team === 1 && z.color === P.dawn && z.shape.kind === 'circle');
      if (depth < 12) {
        expect(lingers.length).toBe(0);
        continue;
      }
      expect(lingers.length).toBe(1);
      const z = lingers[0];
      expect(z.shape).toEqual({ kind: 'circle', r: 110 });
      // 전조는 설계서의 0.4초 이상 (닭의 장판 하한 0.45 로 올라가도 이 시험은 그대로 선다)
      expect(DAWN_LINGER).toMatchObject({ radius: 110, duration: 4, damage: 8 });
      expect(z.delay).toBeGreaterThanOrEqual(0.4);
      expect(z.x).toBe(c.x);
      expect(z.y).toBe(c.y);
      runTicks(world, ticks(4.5));
      expect(world.zones.includes(z)).toBe(false);
    }
  });

  it('깊이 12 · 새벽 그을음: 불길은 전조 동안 아프지 않고, 그 뒤 4초 동안 1초에 8씩(피해 배율을 곱해) 태운다', () => {
    const { world, player } = crier(12);
    untouchable(world);
    runTicks(world, ticks(10), undefined, () => countFx(world, 'crowRelease') > 0);
    const z = world.zones.find((o) => o.team === 1 && o.color === P.dawn && o.shape.kind === 'circle')!;
    expect(z).toBeDefined();
    expect(z.delay).toBeGreaterThanOrEqual(DAWN_LINGER.delay);
    // 퍼지는 새벽 고리는 이미 지나간 것으로 치고, 울음닭은 치운다. 밤손님을 불길 가운데에 세운다
    for (const o of world.zones) if (o.sweep) o.swept = 0xff;
    killAll(world);
    const p = simP(player);
    p.iframes = 0;
    p.hp = p.maxHp;
    p.x = p.px = z.x + 20;
    p.y = p.py = z.y;
    const hits: Array<{ age: number; lost: number }> = [];
    let hp = p.hp;
    runTicks(world, ticks(6), undefined, () => {
      if (p.hp < hp) hits.push({ age: z.age, lost: hp - p.hp });
      hp = p.hp;
      return false;
    });
    expect(hits.length).toBe(4);
    expect(hits[0].age).toBeGreaterThanOrEqual(z.delay);
    for (let i = 1; i < hits.length; i++) expect(hits[i].age - hits[i - 1].age).toBeCloseTo(DAWN_LINGER.tick, 1);
    // 깊이 12 는 날 선 부리(×1.12)를 품는다
    for (const h of hits) expect(h.lost).toBeCloseTo(DAWN_LINGER.damage * world.threat, 6);
    expect(world.threat).toBeCloseTo(1.12, 9);
  });

  it('깊이 13 · 정예 마실: 셋째 길목부터 여느 싸움의 40% 에 경의 정예가 무리를 끌고 온다', () => {
    const raid = (depth: number, nodeIndex: number): World => {
      const { world } = fight(depth, { idle: false, spec: { objective: 'survive', kind: 'fight', nodeIndex } });
      untouchable(world);
      return world;
    };
    const elites = (w: World): SimEnemy[] => w.enemies.filter((e) => e.elite && !e.dead) as SimEnemy[];
    const w = raid(13, 2);
    const due = w.director!.surviveT * RAID_AT;
    runTicks(w, ticks(due) - 3);
    expect(elites(w).length).toBe(0);
    runTicks(w, 6);
    const [head] = elites(w);
    expect(head).toBeDefined();
    expect(Biomes.get('chogyeong').elites).toContain(head.defId);
    expect(head.leader).toBe(true);
    expect(head.affixes.length).toBe(1);
    expect(head.flock!.members.length).toBeGreaterThan(1);
    // 깊이 12 에서는, 그리고 둘째 길목까지는 오지 않는다
    for (const [depth, node] of [
      [12, 2],
      [13, 1],
    ] as const) {
      const quiet = raid(depth, node);
      runTicks(quiet, ticks(due + 5));
      expect(elites(quiet).length).toBe(0);
    }
  });

  it('깊이 14 · 바가지: 장의 값이 모두 1.5배다', () => {
    const [cheap, dear, node] = twin('shop', [13, 14], 'gipi14');
    cheap.pickNode(node.id);
    dear.pickNode(node.id);
    const a = cheap.offer;
    const b = dear.offer;
    if (a === null || a.kind !== 'shop' || b === null || b.kind !== 'shop') throw new Error('장이 아니다');
    expect(b.items.map((it) => it.option)).toEqual(a.items.map((it) => it.option));
    expect(a.items.length).toBeGreaterThan(3);
    for (let i = 0; i < a.items.length; i++) expect(b.items[i].price).toBe(Math.max(1, Math.round(a.items[i].price * 1.5)));
    expect(b.rerollPrice).toBe(price(10, 1, 0, true));
    expect(a.rerollPrice).toBe(price(10, 1, 0, false));
  });

  it('깊이 15 · 첫닭 흉내: 우두머리가 25초에 한 번 3초를 모아 둘레 380 에 16 으로 운다. 끊으면 비틀거린다', () => {
    const crows = (depth: number): { boss: SimEnemy; world: World; log: ReturnType<typeof bossFight>['log']; seen: Array<{ r: number; dmg: number; t: number }> } => {
      const { world, boss, log } = bossFight(depth);
      const seen: Array<{ r: number; dmg: number; t: number }> = [];
      let was = false;
      runTicks(world, ticks(BOSS_CROW_EVERY + 15), undefined, () => {
        if (boss.crowing && !was) seen.push({ r: boss.crowRadius, dmg: boss.crowDamage, t: world.time });
        was = boss.crowing;
        return seen.some((s) => s.r === BOSS_CROW.radius);
      });
      return { boss, world, log, seen };
    };
    const off = crows(14);
    expect(off.seen.some((s) => s.r === BOSS_CROW.radius && s.dmg === BOSS_CROW.damage)).toBe(false);
    const on = crows(15);
    const mimic = on.seen.find((s) => s.r === BOSS_CROW.radius)!;
    expect(mimic).toBeDefined();
    expect(mimic.dmg).toBe(BOSS_CROW.damage);
    expect(mimic.t).toBeGreaterThanOrEqual(BOSS_CROW_EVERY);
    expect(BOSS_CROW).toEqual({ charge: 3, damage: 16, radius: 380 });
    // 끊기: 최대 체력의 5% 를 잃게 치면 울음이 끊기고 그 우두머리 울음 끊기가 센다
    const { world, boss, log } = on;
    playerCtx(world.players[0]).hit(boss, { damage: boss.maxHp * 0.06, raw: true });
    runTicks(world, 2);
    expect(boss.crowing).toBe(false);
    expect(log.counters.bossCrowCuts).toBe(1);
    // 비틀거림: 1.4초 동안 굳어 다음 무늬를 꺼내지 않는다
    const reeled = runTicks(world, ticks(3), undefined, () => boss.anim !== 'stun');
    expect(reeled * DT).toBeGreaterThan(1.3);
    expect(reeled * DT).toBeLessThan(1.6);
  });

  it('깊이 16 · 금세 추스름: 대장을 잃은 무리가 0.4초 굳고 0.9초에 물려받는다', () => {
    const after = (depth: number): { stun: number; promote: number } => {
      const { world, player } = fight(depth);
      const flock = henFlock(world);
      playerCtx(player).hit(flock[0], { damage: 1e4, raw: true });
      const stun = flock[1].statuses.stun?.t ?? 0;
      const n = runTicks(world, ticks(3), undefined, () => flock.slice(1).some((m) => m.leader));
      return { stun, promote: n * DT };
    };
    const slow = after(15);
    const quick = after(16);
    expect(slow.stun).toBeCloseTo(0.8, 6);
    expect(quick.stun).toBeCloseTo(0.4, 6);
    expect(slow.promote).toBeCloseTo(PROMOTE_DELAY, 1);
    expect(quick.promote).toBeCloseTo(QUICK_PROMOTE_DELAY, 1);
  });

  it('깊이 17 · 질긴 살: 닭과 우두머리의 체력이 15% 는다', () => {
    const a = firstFight(16, 'gipi17');
    const b = firstFight(17, 'gipi17');
    expect(b.world.spec!.hpMul / a.world.spec!.hpMul).toBeCloseTo(1.15, 9);
    for (const run of [a, b]) {
      untouchable(run.world);
      for (let t = 0; t < ticks(8) && run.world.enemies.length === 0; t++) run.step([EMPTY_INPUT]);
    }
    const [x] = a.world.enemies;
    const [y] = b.world.enemies;
    expect(y.defId).toBe(x.defId);
    expect(y.maxHp / x.maxHp).toBeCloseTo(1.15, 6);
    // 우두머리: 판이 주문서에 넣는 체력 배율, 그리고 그 배율로 선 새벽잡이
    const order = (depth: number) =>
      combatSpec({ seed: 'g', serial: 0, biomeId: 'chogyeong', act: 1, nodeIndex: 7, nodeId: 20, kind: 'boss', objective: 'boss', bossId: 'saebyeokjabi', mods: at(depth), players: 1, depth: 7 });
    const boss = (depth: number): number => {
      const { world } = fight(depth, { idle: false, spec: order(depth) });
      return world.getEnemy(world.combat.bossId)!.maxHp;
    };
    expect(order(17).hpMul / order(16).hpMul).toBeCloseTo(1.15, 9);
    expect(boss(17) / boss(16)).toBeCloseTo(1.15, 6);
  });

  it('깊이 18 · 이른 새벽: 울음 끊기 싸움에서 다 운 울음 둘이면 거짓 새벽이 온다', () => {
    for (const depth of [17, 18]) {
      const { world, player, crier: c } = crier(depth);
      world.combat.objective = 'silence';
      untouchable(world);
      runTicks(world, ticks(10), undefined, () => countFx(world, 'crowRelease') > 0);
      runTicks(world, 30);
      c.cds[0] = 0;
      runTicks(world, ticks(20), undefined, () => countFx(world, 'crowRelease') > 1);
      expect(countFx(world, 'crowRelease')).toBe(2);
      if (depth >= 18) {
        // 새벽이 왔다: 게이지가 비고, 거짓 새벽이 최대 체력의 25% 를 태운다(무적을 지난다)
        expect(world.combat.dawn).toBe(0);
        expect(player.hp).toBeCloseTo(player.maxHp * 0.75);
      } else {
        expect(world.combat.dawn).toBeCloseTo(2 / 3);
        expect(player.hp).toBe(player.maxHp);
      }
    }
  });

  it('깊이 19 · 빈 쉼터: 쉼터에서 체력을 채울 수 없고 단련만 남는다', () => {
    const [warm, cold, node] = twin('rest', [18, 19], 'gipi19');
    for (const run of [warm, cold]) {
      const p = simP(run.world.players[0]);
      p.hp = p.maxHp * 0.4;
      expect(run.pickNode(node.id)).toBe(true);
    }
    const a = warm.offer;
    const b = cold.offer;
    if (a === null || a.kind !== 'rest' || b === null || b.kind !== 'rest') throw new Error('쉼터가 아니다');
    const maxHp = warm.world.players[0].maxHp;
    expect(a.canHeal).toBe(true);
    // 깊이 18 은 덜 익은 홍시(×0.8)를 품는다
    expect(a.heal).toBe(Math.round(Math.min(maxHp * 0.6, maxHp * REST_HEAL * 0.8)));
    expect(b.canHeal).toBe(false);
    expect(b.heal).toBeUndefined();
    expect(b.canTrain).toBe(a.canTrain);
  });

  it('깊이 20 · 두 갈래: 단계가 오를 때 고를 것이 셋에서 둘로 준다', () => {
    const firstLevelUp = (depth: number): number => {
      const run = firstFight(depth, 'gipi20');
      let n = -1;
      winFight(run, (o) => {
        if (n < 0 && o.kind === 'levelup') n = o.options.length;
      });
      expect(n).toBeGreaterThan(0);
      return n;
    };
    expect(firstLevelUp(19)).toBe(3);
    expect(firstLevelUp(20)).toBe(2);
  });

  it('깊이 20 · 두 갈래: 다락(extraChoice)이 있으면 넷에서 셋으로 준다', () => {
    const offered = (depth: number): number => {
      const run = firstFight(depth, 'gipi20/darak', ['extraChoice']);
      let n = -1;
      winFight(run, (o) => {
        if (n < 0 && o.kind === 'levelup') n = o.options.length;
      });
      return n;
    };
    expect(offered(19)).toBe(4);
    expect(offered(20)).toBe(3);
  });
});

// ── 함께 켜진 걸음 ──────────────────────────────────────────────────────────

describe('깊이 20 · 걸음이 함께 켜졌을 때', () => {
  it('우두머리 싸움: 호위(10)가 붙고, 우두머리의 울음이 1.15배로 차며(2 · 15), 다 운 자리에 둘레 160 의 그을음(12)이 남는다', () => {
    const { world, boss } = bossFight(20);
    const d = world.director!;
    let rate = 0;
    let charge = 0;
    runTicks(world, ticks(BOSS_CROW_EVERY + 30), undefined, () => {
      if (boss.crowing && rate === 0) {
        rate = boss.crowRate;
        charge = boss.crowRadius === BOSS_CROW.radius ? BOSS_CROW.charge : 6;
      }
      return countFx(world, 'crowRelease') > 0;
    });
    expect(countFx(world, 'crowRelease')).toBe(1);
    expect(world.time).toBeGreaterThan(ESCORT_FIRST);
    expect(d.escorts.size).toBeGreaterThan(0);
    expect(rate).toBeCloseTo(1.15 / charge, 6);
    const lingers = world.zones.filter((z) => z.team === 1 && z.color === P.dawn && z.shape.kind === 'circle');
    expect(lingers.length).toBe(1);
    expect(lingers[0].shape).toEqual({ kind: 'circle', r: DAWN_LINGER.bossRadius });
    expect(lingers[0].x).toBeCloseTo(boss.x, 6);
    expect(lingers[0].y).toBeCloseTo(boss.y, 6);
  });

  it('여느 싸움: 정예 마실(13)의 정예를 잡으면 무리가 0.4초 굳고(16) 0.9초에 물려받은 닭이 수식어 둘(5)을 단다', () => {
    const { world, player, log } = fight(16, { idle: false, spec: { objective: 'survive', kind: 'fight', nodeIndex: 2, depth: 12 } });
    untouchable(world);
    const due = world.director!.surviveT * RAID_AT;
    runTicks(world, ticks(due) + 3);
    const head = world.enemies.find((e) => e.elite && !e.dead) as SimEnemy;
    expect(head).toBeDefined();
    expect(head.leader).toBe(true);
    runTicks(world, ticks(3), undefined, () => head.spawnT <= 0 && head.flock!.members.every((m) => m.spawnT <= 0));
    const mates = head.flock!.members.filter((m) => m !== head && !m.dead);
    expect(mates.length).toBeGreaterThan(0);
    playerCtx(player).hit(head, { damage: 1e5, raw: true });
    runTicks(world, 1);
    expect(log.kills.some((k) => k.enemyId === head.id && k.elite && k.leader)).toBe(true);
    expect(mates[0].statuses.stun?.t ?? 0).toBeCloseTo(0.4 - DT, 6);
    const n = runTicks(world, ticks(3), undefined, () => mates.some((m) => m.leader));
    expect((n + 1) * DT).toBeCloseTo(QUICK_PROMOTE_DELAY, 1);
    const heir = mates.find((m) => m.leader)!;
    expect(heir.affixes.length).toBe(2);
  });
});
