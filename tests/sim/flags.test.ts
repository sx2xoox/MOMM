/**
 * 싸움 쪽 규칙 깃발 (RunMods.flags → CombatSpec.mods → world.mods.flags).
 * 깃발마다 켜면 무엇이 바뀌는지, 끄면 예전 그대로인지를 본다.
 *  깊이: crowStubborn · bossEscort · dawnLingers · eliteRaid · bossCrows · quickHeir · dawnQuick
 *  변덕: twoLeaders · lowestLeads · noFodderXp · crowBounty · skillEcho · noShops(줍기) · heavyPurse(걸음)
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { P } from '@/render/palette';
import { BOSS_CROW, BOSS_CROW_EVERY } from '@/sim/boss';
import { CROW_SHAVE, CROW_SHAVE_STUBBORN } from '@/sim/damage';
import { composeFlock, ESCORT_EVERY, ESCORT_FIRST, RAID_AT, spawnFlock } from '@/sim/director';
import { DAWN_LINGER } from '@/sim/enemies';
import { MIN_ENEMY_ZONE_DELAY } from '@/sim/zones';
import { PROMOTE_DELAY, QUICK_PROMOTE_DELAY } from '@/sim/flocks';
import { SB_STUN } from '@/sim/internal';
import type { SimEnemy, SimPlayer, SimZone } from '@/sim/internal';
import { baseRunMods, COMBAT_FLAGS } from '@/sim/mods';
import { CROW_BOUNTY_COINS, CROW_BOUNTY_XP, NO_FODDER_XP_MUL, NO_SHOPS_XP_PER_COIN, spawnPickup } from '@/sim/pickups';
import { ECHO_DELAY, ECHO_POWER, PURSE_MAX_STEPS, PURSE_STEP } from '@/sim/players';
import { Enemies } from '@/sim/registry';
import { RUN_FLAGS } from '@/sim/run';
import { DT } from '@/sim/types';
import type { EnemyTier, RunMods } from '@/sim/types';
import type { World } from '@/sim/world';
import { countFx, giveCard, giveSkill, holdStill, playerCtx, removeSkill, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import { simWorld, trace } from './_defs';
import { flags } from './_flags';

const sim = (e: unknown): SimEnemy => e as SimEnemy;
const simP = (p: unknown): SimPlayer => p as SimPlayer;
const ticks = (s: number): number => Math.round(s / DT);

beforeEach(() => flags.reset());

/** 깃발을 켠 판의 수치 */
function mods(...on: string[]): RunMods {
  const m = baseRunMods();
  for (const f of on) m.flags[f] = true;
  return m;
}

/** 우는 닭 하나를 세우고 울음이 반쯤 찰 때까지 돌린다 */
function crowing(on: string[]): ReturnType<typeof simWorld> & { crier: SimEnemy } {
  const t = simWorld({ spec: { mods: mods(...on) } });
  const crier = sim(spawnTestEnemy(t.world, 't.f.crier', 500, 0));
  runTicks(t.world, 120, undefined, () => crier.crowing && crier.crow > 0.5);
  expect(crier.crowing).toBe(true);
  return { ...t, crier };
}

/** 우두머리 싸움. 밤손님은 맞지 않게 무적을 둘러 둔다 (오래 돌리는 시험) */
function bossFight(bossId: string, on: string[]): ReturnType<typeof simWorld> & { boss: SimEnemy } {
  const t = simWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId, mods: mods(...on) } });
  simP(t.player).iframes = 1e9;
  return { ...t, boss: sim(t.world.getEnemy(t.world.combat.bossId)) };
}

/** 그 자리(r 안)에 떨어진 줍는 것의 값들. 같은 틱 안에 튀어나가므로 틱을 돌린 뒤에는 r 을 넉넉히 준다 */
const pickupsAt = (w: World, kind: string, x: number, y: number, r = 1e-6): number[] =>
  w.pickups.filter((p) => !p.dead && p.kind === kind && Math.hypot(p.x - x, p.y - y) <= r).map((p) => p.value);

describe('깃발 이름', () => {
  it('싸움 엔진이 읽는 깃발은 전부 RUN_FLAGS 에 있다 (변덕 검사가 이 목록을 본다)', () => {
    for (const f of COMBAT_FLAGS) expect(RUN_FLAGS as readonly string[]).toContain(f);
  });
});

describe('끈질긴 울음 (crowStubborn)', () => {
  it('맞은 울음닭의 울음이 깎이는 양이 1.5 → 0.75 로 준다', () => {
    for (const [on, k] of [
      [false, CROW_SHAVE],
      [true, CROW_SHAVE_STUBBORN],
    ] as const) {
      const { player, crier } = crowing(on ? ['crowStubborn'] : []);
      const before = crier.crow;
      playerCtx(player).hit(crier, { damage: 8, raw: true });
      expect(before - crier.crow).toBeCloseTo((8 / 80) * k, 6);
    }
    expect(CROW_SHAVE).toBe(1.5);
    expect(CROW_SHAVE_STUBBORN).toBe(0.75);
  });

  it('우두머리의 울음을 끊는 문턱(최대 체력의 5%)은 그대로다', () => {
    const { world, player, boss, log } = bossFight('t.f.idle', ['crowStubborn']);
    flags.bossRun = function* (ctx) {
      yield* ctx.crow({ charge: 3, damage: 0, radius: 200 });
    };
    runTicks(world, 600, undefined, () => boss.crowing);
    playerCtx(player).hit(boss, { damage: boss.maxHp * 0.05, raw: true });
    runTicks(world, 2);
    expect(boss.crowing).toBe(false);
    expect(log.counters.bossCrowCuts).toBe(1);
  });
});

describe('새벽 그을음 (dawnLingers)', () => {
  it('다 운 자리에 원 110 · 0.45초 전조(닭의 장판 하한) · 5초 · 초당 12 의 불길이 남는다', () => {
    const { world, player, crier } = crowing(['dawnLingers']);
    // 거짓 새벽의 고리는 다치지 않게 해 두고, 남는 불길만 잰다
    crier.crowDamage = 0;
    runTicks(world, 120, undefined, () => countFx(world, 'crowRelease') > 0);
    const lingers = world.zones.filter((z) => z.team === 1 && z.visual === 'fire') as SimZone[];
    expect(lingers.length).toBe(1);
    const z = lingers[0];
    expect(z.shape).toEqual({ kind: 'circle', r: DAWN_LINGER.radius });
    expect(DAWN_LINGER.radius).toBe(110);
    expect(z.color).toBe(P.dawn);
    expect(z.delay).toBeGreaterThanOrEqual(MIN_ENEMY_ZONE_DELAY);
    expect(DAWN_LINGER.delay).toBeGreaterThanOrEqual(MIN_ENEMY_ZONE_DELAY);
    expect(z.duration).toBeCloseTo(5, 1);
    expect(z.x).toBe(crier.x);
    expect(z.y).toBe(crier.y);
    expect(z.attacker).toBe('t.f.crier');

    const p = simP(player);
    p.x = p.px = z.x;
    p.y = p.py = z.y;
    p.iframes = 0;
    const hp0 = player.hp;
    // 전조(0.45초) 동안은 아무 일도 없다
    runTicks(world, ticks(0.4));
    expect(player.hp).toBe(hp0);
    // 0.45 · 1.45 · 2.45 초에 한 번씩 12
    runTicks(world, ticks(2.1));
    expect(hp0 - player.hp).toBeCloseTo(3 * 12);
    runTicks(world, ticks(3.1));
    expect(world.zones.includes(z)).toBe(false);
    expect(hp0 - player.hp).toBeCloseTo(5 * 12);
  });

  it('우두머리가 다 울면 원이 160 이다', () => {
    const { world, boss } = bossFight('t.f.idle', ['dawnLingers']);
    flags.bossRun = function* (ctx) {
      yield* ctx.crow({ charge: 0.5, damage: 0, radius: 200 });
    };
    runTicks(world, 600, undefined, () => countFx(world, 'crowRelease') > 0);
    const z = world.zones.find((q) => q.team === 1 && q.visual === 'fire');
    expect(z?.shape).toEqual({ kind: 'circle', r: DAWN_LINGER.bossRadius });
    expect(DAWN_LINGER.bossRadius).toBe(160);
    expect(z?.x).toBe(boss.x);
  });

  it('끄면 불길이 남지 않는다', () => {
    const { world, crier } = crowing([]);
    crier.crowDamage = 0;
    runTicks(world, 120, undefined, () => countFx(world, 'crowRelease') > 0);
    expect(countFx(world, 'crowRelease')).toBe(1);
    expect(world.zones.filter((z) => z.team === 1 && z.visual === 'fire').length).toBe(0);
  });
});

describe('울음 잔치 (crowBounty)', () => {
  it('울던 닭을 잡으면 그 자리에 엽전 3 과 낟알 5 가 떨어진다', () => {
    for (const on of [false, true]) {
      const { world, player, crier, log } = crowing(on ? ['crowBounty'] : []);
      const x = crier.x;
      const y = crier.y;
      playerCtx(player).hit(crier, { damage: 999, raw: true });
      expect(log.counters.crowCuts).toBe(1);
      expect(pickupsAt(world, 'coin', x, y).filter((v) => v === CROW_BOUNTY_COINS).length).toBe(on ? 1 : 0);
      expect(pickupsAt(world, 'xp', x, y).filter((v) => v === CROW_BOUNTY_XP).length).toBe(on ? 1 : 0);
    }
    expect([CROW_BOUNTY_COINS, CROW_BOUNTY_XP]).toEqual([3, 5]);
  });

  it('우두머리의 울음을 끊어도 떨어진다', () => {
    const { world, player, boss, log } = bossFight('t.f.idle', ['crowBounty']);
    flags.bossRun = function* (ctx) {
      yield* ctx.crow({ charge: 3, damage: 0, radius: 200 });
    };
    runTicks(world, 600, undefined, () => boss.crowing);
    playerCtx(player).hit(boss, { damage: boss.maxHp * 0.06, raw: true });
    runTicks(world, 1);
    expect(log.counters.bossCrowCuts).toBe(1);
    expect(pickupsAt(world, 'coin', boss.x, boss.y, 10)).toEqual([CROW_BOUNTY_COINS]);
    expect(pickupsAt(world, 'xp', boss.x, boss.y, 10)).toEqual([CROW_BOUNTY_XP]);
  });

  it('울지 않던 닭을 잡으면 아무것도 더 떨어지지 않는다', () => {
    const { world, player } = simWorld({ spec: { mods: mods('crowBounty') } });
    const e = spawnTestEnemy(world, 't.dummy', 300, 0);
    playerCtx(player).hit(e, { damage: 999, raw: true });
    expect(pickupsAt(world, 'coin', 300, 0).filter((v) => v === CROW_BOUNTY_COINS).length).toBe(0);
    expect(pickupsAt(world, 'xp', 300, 0).filter((v) => v === CROW_BOUNTY_XP).length).toBe(0);
  });
});

describe('알곡만 (noFodderXp)', () => {
  it('잔챙이는 낟알을 떨구지 않고, 다른 급은 ×1.3', () => {
    for (const on of [false, true]) {
      const { world, player } = simWorld({ spec: { mods: on ? mods('noFodderXp') : baseRunMods() } });
      const fodder = spawnTestEnemy(world, 't.minion', 300, 0);
      const grunt = spawnTestEnemy(world, 't.leader', -300, 0);
      holdStill(fodder);
      holdStill(grunt);
      const ctx = playerCtx(player);
      ctx.hit(fodder, { damage: 999, raw: true });
      ctx.hit(grunt, { damage: 999, raw: true });
      const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
      expect(sum(pickupsAt(world, 'xp', 300, 0))).toBeCloseTo(on ? 0 : 1);
      expect(sum(pickupsAt(world, 'xp', -300, 0))).toBeCloseTo(on ? NO_FODDER_XP_MUL : 1);
    }
    expect(NO_FODDER_XP_MUL).toBe(1.3);
  });
});

describe('장 없는 밤 (noShops) — 줍기', () => {
  it('엽전을 주우면 엽전 대신 낟알(값 × 2)이 들고, 엽전 알림은 오르지 않는다', () => {
    for (const on of [false, true]) {
      const { world, player, log } = simWorld({ spec: { mods: on ? mods('noShops') : baseRunMods() } });
      spawnPickup(world, 'coin', 10, 0, 3, 0);
      runTicks(world, 120, undefined, () => world.pickups.length === 0);
      expect(world.pickups.length).toBe(0);
      expect(player.coins).toBe(on ? 0 : 3);
      expect(log.coins).toBe(on ? 0 : 3);
      expect(log.xp).toBeCloseTo(on ? 3 * NO_SHOPS_XP_PER_COIN : 0);
      expect(countFx(world, 'pickupCoin')).toBe(on ? 0 : 1);
      expect(countFx(world, 'pickupXp')).toBe(on ? 1 : 0);
    }
    expect(NO_SHOPS_XP_PER_COIN).toBe(2);
  });
});

describe('무거운 전대 (heavyPurse) — 걸음', () => {
  it('가진 엽전 20 마다 걸음 −1%, −30% 까지. 엽전이 바뀌면 곧바로 따라간다', () => {
    const { world, player } = simWorld({ spec: { mods: mods('heavyPurse') } });
    const p = simP(player);
    const walk = p.stats.get('moveSpeed');
    expect(walk).toBe(200);
    const steps: Array<[number, number]> = [
      [19, 0],
      [59, 2],
      [100, 5],
      [599, 29],
      [5000, PURSE_MAX_STEPS],
    ];
    for (const [coins, n] of steps) {
      p.coins = coins;
      runTicks(world, 1);
      expect(p.stats.get('moveSpeed')).toBeCloseTo(walk * (1 - 0.01 * n));
    }
    expect([PURSE_STEP, PURSE_MAX_STEPS]).toEqual([20, 30]);
    // 실제 걸음도 느리다
    runTicks(world, 30, { mx: 1 });
    expect(p.vx).toBeCloseTo(walk * 0.7);
    // 주워서 바뀌어도 (39 → 40)
    p.coins = 39;
    runTicks(world, 1);
    expect(p.stats.get('moveSpeed')).toBeCloseTo(walk * 0.99);
    spawnPickup(world, 'coin', p.x + 10, p.y, 1, 0);
    runTicks(world, 120, undefined, () => world.pickups.length === 0);
    expect(p.coins).toBe(40);
    runTicks(world, 1);
    expect(p.stats.get('moveSpeed')).toBeCloseTo(walk * 0.98);
    // 판 진행 층이 보정을 다시 세우며 걷어 가도 다음 틱에 되단다
    p.stats.clearMods('purse');
    runTicks(world, 1);
    expect(p.stats.get('moveSpeed')).toBeCloseTo(walk * 0.98);
  });

  it('끄면 엽전이 많아도 걸음이 그대로다', () => {
    const { world, player } = simWorld();
    const p = simP(player);
    p.coins = 5000;
    runTicks(world, 1);
    expect(p.stats.get('moveSpeed')).toBe(200);
    expect(p.stats.sourceIds()).not.toContain('purse');
  });
});

describe('한 우물 (skillEcho)', () => {
  it('재주의 cast 가 나가면 0.3초 뒤 한 번 더 나간다. 재사용은 다시 돌지 않고 onSkill 은 한 번', () => {
    for (const on of [false, true]) {
      const { world, player } = simWorld({ spec: { mods: on ? mods('skillEcho') : baseRunMods() } });
      flags.reset();
      giveCard(player, 't.echo');
      giveSkill(player, 't.f.bell');
      spawnTestEnemy(world, 't.tank', 400, 0);
      runTicks(world, 120, undefined, () => flags.events.length > 0);
      expect(flags.events.length).toBe(1);
      const first = Number(flags.events[0].slice(5));
      const cdAfter = player.skills[0].cd;
      runTicks(world, ticks(ECHO_DELAY) - 2);
      expect(flags.events.length).toBe(1);
      runTicks(world, 3);
      expect(flags.events.length).toBe(on ? 2 : 1);
      if (on) expect(Number(flags.events[1].slice(5)) - first).toBeCloseTo(ECHO_DELAY, 1);
      expect(trace.count('echo.onSkill')).toBe(1);
      // 메아리는 재사용을 다시 돌리지 않는다: 첫 cast 뒤로 흐른 만큼만 줄었다
      expect(player.skills[0].cd).toBeCloseTo(cdAfter - (ticks(ECHO_DELAY) + 1) * DT, 6);
    }
  });

  it('메아리가 나가기 전에 재주가 바뀌면 메아리는 흩어진다', () => {
    const { world, player } = simWorld({ spec: { mods: mods('skillEcho') } });
    giveSkill(player, 't.f.bell');
    spawnTestEnemy(world, 't.tank', 400, 0);
    runTicks(world, 120, undefined, () => flags.events.length > 0);
    removeSkill(player, 't.f.bell');
    runTicks(world, ticks(ECHO_DELAY) + 2);
    expect(flags.events.length).toBe(1);
  });

  it('cast 가 없는 재주를 쥔 동안은 재주 피해 +60%', () => {
    for (const on of [false, true]) {
      const { world, player } = simWorld({ spec: { mods: on ? mods('skillEcho') : baseRunMods() } });
      const p = simP(player);
      giveSkill(player, 't.f.bell');
      runTicks(world, 1);
      expect(p.stats.get('skillPower')).toBe(1);
      giveSkill(player, 't.aura');
      runTicks(world, 1);
      expect(p.stats.get('skillPower')).toBeCloseTo(on ? 1 + ECHO_POWER : 1);
      removeSkill(player, 't.aura');
      runTicks(world, 1);
      expect(p.stats.get('skillPower')).toBe(1);
    }
  });
});

describe('금세 추스름 (quickHeir)', () => {
  it('대장을 잃은 무리가 0.8 → 0.4초 굳고, 1.6 → 0.9초에 물려받는다', () => {
    for (const [on, stun, delay] of [
      [false, 0.8, PROMOTE_DELAY],
      [true, 0.4, QUICK_PROMOTE_DELAY],
    ] as const) {
      const { world, player } = simWorld({ spec: { mods: on ? mods('quickHeir') : baseRunMods() } });
      const flock = spawnTestFlock(
        world,
        [
          { enemy: 't.leader', count: 1 },
          { enemy: 't.minion', count: 3 },
        ],
        400,
        0,
      );
      const second = sim(flock[1]);
      playerCtx(player).hit(flock[0], { damage: 999, raw: true });
      expect(second.statuses.stun?.t).toBeCloseTo(stun);
      runTicks(world, ticks(stun) - 2);
      expect(second.afflicted & SB_STUN).toBe(SB_STUN);
      runTicks(world, 3);
      expect(second.afflicted & SB_STUN).toBe(0);
      runTicks(world, ticks(delay - stun) - 3);
      expect(second.leader).toBe(false);
      runTicks(world, 3);
      expect(second.leader).toBe(true);
    }
    expect([PROMOTE_DELAY, QUICK_PROMOTE_DELAY]).toEqual([1.6, 0.9]);
  });
});

describe('이른 새벽 (dawnQuick)', () => {
  it('울음 끊기 길목에서 거짓 새벽이 다 운 울음 셋이 아니라 둘에 온다', () => {
    for (const on of [false, true]) {
      const { world, player, crier } = crowing(on ? ['dawnQuick'] : []);
      world.combat.objective = 'silence';
      crier.crowDamage = 0;
      runTicks(world, 120, undefined, () => countFx(world, 'crowRelease') > 0);
      // 다시 울게 한다
      runTicks(world, 30);
      crier.cds[0] = 0;
      runTicks(world, 200, undefined, () => countFx(world, 'crowRelease') > 1);
      expect(countFx(world, 'crowRelease')).toBe(2);
      if (on) {
        expect(world.combat.dawn).toBe(0);
        expect(player.hp).toBe(75);
      } else {
        expect(world.combat.dawn).toBeCloseTo(2 / 3);
        expect(player.hp).toBe(100);
      }
    }
  });
});

describe('두 대장 (twoLeaders)', () => {
  it('넷 이상으로 나온 무리는 서열 0 · 1 이 대장이고, 셋 이하는 하나다', () => {
    const { world } = simWorld({ spec: { mods: mods('twoLeaders') } });
    const big = spawnTestFlock(
      world,
      [
        { enemy: 't.leader', count: 1 },
        { enemy: 't.minion', count: 3 },
      ],
      400,
      0,
    );
    expect(big.map((e) => e.leader)).toEqual([true, true, false, false]);
    const small = spawnTestFlock(
      world,
      [
        { enemy: 't.leader', count: 1 },
        { enemy: 't.minion', count: 2 },
      ],
      -400,
      0,
    );
    expect(small.map((e) => e.leader)).toEqual([true, false, false]);
  });

  it('서열 1 이 대장이 될 수 없는 닭이면 그 아래 첫 닭이 서열 1 로 올라와 대장이 된다', () => {
    const { world } = simWorld({ spec: { mods: mods('twoLeaders') } });
    const f = spawnTestFlock(
      world,
      [
        { enemy: 't.leader', count: 1 },
        { enemy: 't.chick', count: 2 },
        { enemy: 't.minion', count: 2 },
      ],
      400,
      0,
    );
    expect(f.map((e) => [e.defId, e.leader, e.rank])).toEqual([
      ['t.leader', true, 0],
      ['t.minion', true, 1],
      ['t.chick', false, 2],
      ['t.chick', false, 3],
      ['t.minion', false, 4],
    ]);
  });

  it('하나만 쓰러져도 무리가 굳고, 빈 자리를 다음 서열이 채운다. 살아 있는 닭이 둘이면 대장은 하나', () => {
    const { world, player, log } = simWorld({ spec: { mods: mods('twoLeaders') } });
    const f = spawnTestFlock(
      world,
      [
        { enemy: 't.leader', count: 1 },
        { enemy: 't.minion', count: 4 },
      ],
      400,
      0,
    ).map(sim);
    for (const e of f) holdStill(e);
    const ctx = playerCtx(player);
    const wait = ticks(PROMOTE_DELAY) + 2;
    const leaders = (): number[] => f.filter((e) => !e.dead && e.leader).map((e) => e.rank);

    ctx.hit(f[1], { damage: 999, raw: true });
    expect(f[0].afflicted & SB_STUN).toBe(SB_STUN);
    expect(countFx(world, 'leaderDown')).toBe(1);
    runTicks(world, wait);
    expect(leaders()).toEqual([0, 2]);
    expect(f[2].promotions).toBe(1);

    ctx.hit(f[0], { damage: 999, raw: true });
    runTicks(world, wait);
    // 셋이 남았다: 대장 둘
    expect(leaders()).toEqual([2, 3]);

    ctx.hit(f[2], { damage: 999, raw: true });
    runTicks(world, wait);
    // 둘이 남았다: 남은 대장 하나로 족하다
    expect(leaders()).toEqual([3]);
    expect(f[4].leader).toBe(false);
    expect(log.counters.usurps).toBe(3);
  });

  it('연출가가 내보낸 무리는 대장마다 대장 기질(eliteChance)을 굴린다', () => {
    const m = mods('twoLeaders');
    m.eliteChance = 1;
    const { world } = simWorld({ idle: false, spec: { mods: m } });
    simP(world.players[0]).iframes = 1e9;
    runTicks(world, 120, undefined, () => world.flocks.length > 0);
    const f = world.flocks[0];
    expect(f.members.length).toBeGreaterThanOrEqual(4);
    expect(f.members[0].leader && f.members[1].leader).toBe(true);
    expect(f.members[0].affixes.length).toBe(1);
    expect(f.members[1].affixes.length).toBe(1);
    expect(f.members.slice(2).every((e) => e.affixes.length === 0)).toBe(true);
  });

  it('끄면 무리가 커도 대장은 하나다', () => {
    const { world } = simWorld();
    const f = spawnTestFlock(
      world,
      [
        { enemy: 't.leader', count: 1 },
        { enemy: 't.minion', count: 4 },
      ],
      400,
      0,
    );
    expect(f.map((e) => e.leader)).toEqual([true, false, false, false, false]);
  });
});

describe('뒤집힌 서열 (lowestLeads)', () => {
  const TIER: Record<EnemyTier, number> = { fodder: 0, grunt: 1, heavy: 2, elite: 3 };
  const key = (id: string): number => {
    const d = Enemies.get(id);
    return (d.noLeader === true ? 1e12 : 0) + TIER[d.tier] * 1e9 + d.hp;
  };

  it('급이 낮은 닭이 앞, 같은 급이면 체력이 낮은 닭이 앞이다. 대장이 될 수 없는 닭은 맨 뒤', () => {
    let fodderLed = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { world } = simWorld({ seed, spec: { biomeId: 't.f.mixed', mods: mods('lowestLeads') } });
      const out = composeFlock(world, 24);
      const keys = out.map((m) => key(m.enemy));
      expect(keys).toEqual([...keys].sort((a, b) => a - b));
      const f = spawnFlock(world, out, 400, 0, false)!;
      const head = f.members[0];
      const capable = f.members.filter((e) => e.def.noLeader !== true);
      expect(head.leader).toBe(head.def.noLeader !== true);
      if (capable.some((e) => e.def.tier === 'fodder')) {
        expect(head.def.tier).toBe('fodder');
        fodderLed++;
      }
      // 무거운 닭이 있으면 대장이 될 수 있는 닭 가운데 맨 끝이다
      const heavy = capable.findIndex((e) => e.def.tier === 'heavy');
      if (heavy >= 0) expect(heavy).toBe(capable.length - 1);
    }
    expect(fodderLed).toBeGreaterThan(0);
  });

  it('물려받기는 뒤집힌 서열을 그대로 따라 더 큰 닭으로 올라간다', () => {
    const { world, player } = simWorld({ spec: { biomeId: 't.f.mixed', mods: mods('lowestLeads') } });
    const [a, b, c] = spawnTestFlock(
      world,
      [
        { enemy: 't.minion', count: 1 },
        { enemy: 't.leader', count: 1 },
        { enemy: 't.f.heavy', count: 1 },
      ],
      400,
      0,
    );
    expect(a.leader).toBe(true);
    playerCtx(player).hit(a, { damage: 999, raw: true });
    runTicks(world, ticks(PROMOTE_DELAY) + 2);
    expect(b.leader).toBe(true);
    playerCtx(player).hit(b, { damage: 9999, raw: true });
    runTicks(world, ticks(PROMOTE_DELAY) + 2);
    // 하나만 남으면 아무도 물려받지 않는다
    expect(c.leader).toBe(false);
  });

  it('끄면 대장 감이 앞이다', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const { world } = simWorld({ seed, spec: { biomeId: 't.f.mixed' } });
      const out = composeFlock(world, 24);
      expect(['t.f.heavy', 't.leader']).toContain(out[0].enemy);
    }
  });
});

describe('우두머리 호위 (bossEscort)', () => {
  it('15초에 첫 무리, 그 뒤 30초마다 대장 있는 무리가 온다', () => {
    const { world } = bossFight('t.f.idle', ['bossEscort']);
    const d = world.director!;
    expect([ESCORT_FIRST, ESCORT_EVERY]).toEqual([15, 30]);
    runTicks(world, ticks(ESCORT_FIRST) - 3);
    expect(d.escorts.size).toBe(0);
    runTicks(world, 4);
    expect(d.escorts.size).toBe(1);
    const f = [...d.escorts][0];
    expect(f.members.length).toBeGreaterThan(1);
    expect(f.members[0].leader).toBe(true);
    runTicks(world, ticks(ESCORT_EVERY) - 4);
    expect(d.escorts.size).toBe(1);
    runTicks(world, 4);
    expect(d.escorts.size).toBe(2);
  });

  it('우두머리가 무적인 동안(단계 들어서기)에는 기다렸다가 풀리면 보낸다', () => {
    const { world, boss } = bossFight('t.f.idle', ['bossEscort']);
    const d = world.director!;
    runTicks(world, ticks(14));
    boss.boss!.invuln = true;
    runTicks(world, ticks(3));
    expect(d.escorts.size).toBe(0);
    boss.boss!.invuln = false;
    runTicks(world, 1);
    expect(d.escorts.size).toBe(1);
  });

  it('우두머리가 쓰러지면 호위는 낟알 없이 흩어져 사라지고, 다른 닭은 함께 쓰러진다', () => {
    const { world, player, boss, log } = bossFight('t.f.idle', ['bossEscort']);
    runTicks(world, ticks(ESCORT_FIRST) + 2);
    const escorts = [...world.director!.escorts].flatMap((f) => f.members);
    expect(escorts.length).toBeGreaterThan(0);
    const stray = spawnTestEnemy(world, 't.dummy', -300, 300);
    playerCtx(player).hit(boss, { damage: 1e6, raw: true });
    // 쓰러지는 연출이 시작되자마자 호위는 달아난다 (달아나는 닭은 맞지 않는다)
    expect(escorts.every((e) => e.dead || e.fleeT > 0)).toBe(true);
    runTicks(world, ticks(3));
    expect(escorts.every((e) => e.dead)).toBe(true);
    expect(stray.dead).toBe(true);
    const ids = new Set(escorts.map((e) => e.id));
    expect(log.kills.some((k) => ids.has(k.enemyId))).toBe(false);
    expect(log.kills.some((k) => k.enemyId === stray.id)).toBe(true);
    expect(log.kills.some((k) => k.boss)).toBe(true);
  });

  it('어미 싸움에는 보내지 않고, 끄면 아무도 오지 않는다', () => {
    for (const [id, on] of [
      ['eomi', true],
      ['t.f.idle', false],
    ] as const) {
      const { world } = bossFight(id, on ? ['bossEscort'] : []);
      runTicks(world, ticks(ESCORT_FIRST + 1));
      expect(world.director!.escorts.size).toBe(0);
      expect(world.director!.escortT).toBe(-1);
      expect(world.flocks.length).toBe(0);
    }
  });
});

describe('정예 마실 (eliteRaid)', () => {
  /** 버티기 싸움 (act 1: 55초). 진행도 0.4 = 22초 = 남은 시간 60% */
  function raidFight(on: boolean, nodeIndex: number): ReturnType<typeof simWorld> {
    const t = simWorld({ idle: false, spec: { objective: 'survive', kind: 'fight', nodeIndex, mods: on ? mods('eliteRaid') : baseRunMods() } });
    simP(t.player).iframes = 1e9;
    return t;
  }
  const elites = (w: World): SimEnemy[] => w.enemies.filter((e) => e.defId === 't.elite') as SimEnemy[];

  it('셋째 길목부터, 진행도가 처음 40% 를 넘을 때 정예 하나가 수식어 하나를 달고 무리를 끌고 온다', () => {
    const { world, player, log } = raidFight(true, 2);
    expect(world.director!.surviveT).toBe(55);
    runTicks(world, ticks(55 * RAID_AT) - 3);
    expect(elites(world).length).toBe(0);
    runTicks(world, 4);
    const [raid] = elites(world);
    expect(elites(world).length).toBe(1);
    expect(raid.elite && raid.leader).toBe(true);
    expect(raid.rank).toBe(0);
    expect(raid.affixes.length).toBe(1);
    expect(raid.flock!.members.length).toBeGreaterThan(1);
    // 한 싸움에 한 번
    runTicks(world, ticks(10));
    expect(elites(world).length).toBe(1);
    playerCtx(player).hit(raid, { damage: 1e5, raw: true });
    runTicks(world, 1);
    expect(log.kills.some((k) => k.defId === 't.elite' && k.elite)).toBe(true);
  });

  it('둘째 길목까지는 오지 않고, 끄면 오지 않는다', () => {
    for (const [on, node] of [
      [true, 1],
      [false, 4],
    ] as const) {
      const { world } = raidFight(on, node);
      runTicks(world, ticks(30));
      expect(elites(world).length).toBe(0);
    }
  });
});

describe('첫닭 흉내 (bossCrows)', () => {
  it('25초 동안 울지 않은 우두머리가 무늬를 마치고 3초를 모아 둘레 380 에 16 으로 운다', () => {
    const { world, boss } = bossFight('t.f.idle', ['bossCrows']);
    runTicks(world, ticks(BOSS_CROW_EVERY) - 2, undefined, () => boss.crowing);
    expect(boss.crowing).toBe(false);
    runTicks(world, ticks(2), undefined, () => boss.crowing);
    expect(boss.crowing).toBe(true);
    expect(world.time).toBeGreaterThanOrEqual(BOSS_CROW_EVERY);
    expect(boss.crowRadius).toBe(BOSS_CROW.radius);
    expect(boss.crowDamage).toBe(BOSS_CROW.damage);
    expect(boss.crowRate).toBeCloseTo(1 / BOSS_CROW.charge);
    expect(BOSS_CROW).toEqual({ charge: 3, damage: 16, radius: 380 });
    // 다 울고 나면 무늬로 돌아가고, 25초 뒤에 또 운다
    runTicks(world, ticks(4), undefined, () => !boss.crowing);
    expect(boss.bossRun!.crowsDone).toBe(1);
    const done = world.time;
    const stands = flags.count('stand');
    runTicks(world, ticks(BOSS_CROW_EVERY) - 2, undefined, () => boss.crowing);
    expect(boss.crowing).toBe(false);
    expect(flags.count('stand')).toBeGreaterThan(stands);
    runTicks(world, ticks(2), undefined, () => boss.crowing);
    expect(boss.crowing).toBe(true);
    expect(world.time - done).toBeGreaterThanOrEqual(BOSS_CROW_EVERY - 1e-6);
  });

  it('제 무늬의 울음도 센다: 운 뒤 25초는 끼우지 않는다', () => {
    const { world, boss } = bossFight('t.f.idle', ['bossCrows']);
    runTicks(world, ticks(20));
    flags.bossRun = function* (ctx) {
      yield* ctx.crow({ charge: 1, damage: 0, radius: 100 });
    };
    runTicks(world, ticks(2), undefined, () => boss.crowing);
    runTicks(world, ticks(3), undefined, () => !boss.crowing);
    const own = world.time;
    runTicks(world, ticks(BOSS_CROW_EVERY) - 2, undefined, () => boss.crowing);
    expect(boss.crowing).toBe(false);
    runTicks(world, ticks(2), undefined, () => boss.crowing);
    expect(boss.crowing).toBe(true);
    expect(world.time - own).toBeGreaterThanOrEqual(BOSS_CROW_EVERY - 1e-6);
  });

  it('첫닭과 어미는 끼워 울지 않고, 끄면 아무도 울지 않는다', () => {
    for (const [id, on] of [
      ['cheotdak', true],
      ['eomi', true],
      ['t.f.idle', false],
    ] as const) {
      const { world, boss } = bossFight(id, on ? ['bossCrows'] : []);
      runTicks(world, ticks(40), undefined, () => boss.crowing);
      expect(boss.crowing).toBe(false);
      expect(countFx(world, 'crowCharge')).toBe(0);
    }
  });
});
