/** 서열(대장이 쓰러지면 → 굳음 → 물려받음 → 수식어)과 울음(차오름 · 끊기 · 거짓 새벽) */
import { describe, expect, it } from 'vitest';
import { baseRunMods, giveCard, PROMOTE_DELAY } from '@/sim';
import { killEnemy, SRC_ENV } from '@/sim/damage';
import { SB_STUN, ST_CROW } from '@/sim/internal';
import type { SimEnemy, SimPlayer } from '@/sim/internal';
import type { Enemy } from '@/sim/types';
import { countFx, holdStill, playerCtx, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import { simWorld, trace } from './_defs';

const sim = (e: unknown): SimEnemy => e as SimEnemy;
const PROMOTE_TICKS = Math.ceil(PROMOTE_DELAY * 60) + 2;

describe('서열', () => {
  it('무리의 첫째가 대장이고, 나머지는 서열 순이다', () => {
    const { world } = simWorld();
    const flock = spawnTestFlock(
      world,
      [
        { enemy: 't.leader', count: 1 },
        { enemy: 't.minion', count: 3 },
      ],
      400,
      0,
    );
    expect(flock.map((e) => e.leader)).toEqual([true, false, false, false]);
    expect(flock.map((e) => e.rank)).toEqual([0, 1, 2, 3]);
    expect(new Set(flock.map((e) => e.flockId)).size).toBe(1);
    expect(world.flocks.length).toBe(1);
    runTicks(world, 1);
    expect(world.combat.flocks).toBe(1);
  });

  it('대장이 쓰러지면 무리가 굳고 흩어지며, 1.6초 뒤 다음 서열이 더 세져서 물려받는다', () => {
    const { world, player, log } = simWorld();
    giveCard(player, 't.echo');
    const flock = spawnTestFlock(
      world,
      [
        { enemy: 't.leader', count: 1 },
        { enemy: 't.minion', count: 3 },
      ],
      400,
      0,
    );
    const [leader, second, third, last] = flock;
    const ctx = playerCtx(player);

    ctx.hit(leader, { damage: 999 });
    expect(leader.dead).toBe(true);
    expect(countFx(world, 'leaderDown')).toBe(1);
    for (const m of [second, third, last]) {
      expect(sim(m).afflicted & SB_STUN).toBe(SB_STUN);
      // 쓰러진 대장에게서 먼 쪽으로 튕긴다
      expect(sim(m).kx * (m.x - leader.x) + sim(m).ky * (m.y - leader.y)).toBeGreaterThan(0);
    }
    runTicks(world, 1);
    expect(log.kills.length).toBe(1);
    expect(log.kills[0]).toMatchObject({ defId: 't.leader', leader: true, usurp: 1 });
    expect(log.counters.usurps).toBe(1);
    expect(log.counters['max:usurpChain']).toBe(1);
    expect(trace.count('echo.onUsurp')).toBe(1);
    expect(trace.count('echo.onKill')).toBe(1);
    expect(second.anim).toBe('stun');
    expect(second.leader).toBe(false);

    // 물려받기 전에는 아무도 대장이 아니다
    runTicks(world, PROMOTE_TICKS - 12);
    expect(flock.filter((e) => e.leader && !e.dead).length).toBe(0);
    expect(countFx(world, 'promote')).toBe(0);
    runTicks(world, 12);
    expect(second.leader).toBe(true);
    expect(second.promotions).toBe(1);
    expect(countFx(world, 'promote')).toBe(1);
    // 체력 ×1.5 가득, 몸집 ×1.12, 그리고 수식어 하나 (시험 수식어 '큰': 체력 ×2, 몸집 ×1.25)
    expect(second.affixes).toEqual(['t.big']);
    expect(second.maxHp).toBe(20 * 1.5 * 2);
    expect(second.hp).toBe(second.maxHp);
    expect(second.scale).toBeCloseTo(1.12 * 1.25);
    expect(second.radius).toBeCloseTo(9 * 1.12 * 1.25);
    expect(trace.count('affix.onSpawn')).toBe(1);
    expect(third.leader).toBe(false);

    // 물려받은 대장을 또 잡으면 찬탈이 이어진다
    ctx.hit(second, { damage: 999 });
    runTicks(world, 1);
    expect(log.kills[1].usurp).toBe(2);
    expect(log.counters.usurps).toBe(2);
    expect(log.counters['max:usurpChain']).toBe(2);
    runTicks(world, PROMOTE_TICKS);
    expect(third.leader).toBe(true);

    // 혼자 남으면 아무도 물려받지 않는다
    ctx.hit(third, { damage: 999 });
    runTicks(world, 1);
    expect(log.kills[2].usurp).toBe(3);
    expect(log.counters['max:usurpChain']).toBe(3);
    runTicks(world, PROMOTE_TICKS + 30);
    expect(last.leader).toBe(false);
    expect(countFx(world, 'promote')).toBe(2);
    ctx.hit(last, { damage: 999 });
    runTicks(world, 1);
    expect(log.kills[3].usurp).toBe(0);
    expect(world.flocks.length).toBe(0);
    expect(world.combat.flocks).toBe(0);
  });

  it('대장이 아닌 닭을 잡으면 무리는 흔들리지 않는다', () => {
    const { world, player, log } = simWorld();
    const flock = spawnTestFlock(
      world,
      [
        { enemy: 't.leader', count: 1 },
        { enemy: 't.minion', count: 2 },
      ],
      400,
      0,
    );
    playerCtx(player).hit(flock[2], { damage: 999 });
    runTicks(world, 1);
    expect(log.kills[0].usurp).toBe(0);
    expect(countFx(world, 'leaderDown')).toBe(0);
    expect(sim(flock[1]).afflicted & SB_STUN).toBe(0);
    expect(flock[0].leader).toBe(true);
    expect(log.counters.usurps).toBeUndefined();
  });

  it('찬탈하면 낟알이 더 떨어지고 엽전이 나온다', () => {
    const { world, player } = simWorld();
    const flock = spawnTestFlock(
      world,
      [
        { enemy: 't.leader', count: 1 },
        { enemy: 't.minion', count: 1 },
      ],
      400,
      0,
    );
    playerCtx(player).hit(flock[0], { damage: 999 });
    const xp = world.pickups.filter((p) => p.kind === 'xp').reduce((s, p) => s + p.value, 0);
    // 낟알 1 × (1 + 0.5 × 찬탈 1)
    expect(xp).toBeCloseTo(1.5);
    const coins = world.pickups.filter((p) => p.kind === 'coin');
    expect(coins.some((c) => c.value === 3)).toBe(true);
  });

  it('대장이 될 수 없는 닭(noLeader)은 건너뛴다', () => {
    const { world, player } = simWorld();
    const flock = spawnTestFlock(
      world,
      [
        { enemy: 't.leader', count: 1 },
        { enemy: 't.chick', count: 2 },
        { enemy: 't.minion', count: 1 },
      ],
      400,
      0,
    );
    playerCtx(player).hit(flock[0], { damage: 999 });
    runTicks(world, PROMOTE_TICKS);
    expect(flock[1].leader).toBe(false);
    expect(flock[2].leader).toBe(false);
    expect(flock[3].leader).toBe(true);

    // 병아리뿐인 무리는 처음부터 대장이 없다
    const chicks = spawnTestFlock(world, [{ enemy: 't.chick', count: 3 }], -400, 0);
    expect(chicks.some((e) => e.leader)).toBe(false);
  });

  it('판의 "수식어 하나 더"가 물려받는 대장에게 적용된다', () => {
    const mods = baseRunMods();
    mods.extraAffixes = 1;
    // 깊이 100: 깊은 곳에서만 나오는 시험 수식어(t.late)도 뽑힌다
    const { world, player } = simWorld({ spec: { mods, depth: 100 } });
    const flock = spawnTestFlock(
      world,
      [
        { enemy: 't.leader', count: 1 },
        { enemy: 't.minion', count: 2 },
      ],
      400,
      0,
    );
    playerCtx(player).hit(flock[0], { damage: 999 });
    runTicks(world, PROMOTE_TICKS);
    expect(flock[1].affixes.slice().sort()).toEqual(['t.big', 't.late']);
  });

  it('밤손님이 잡지 않은 대장도 무리를 흔들지만, 찬탈로 세지는 않는다', () => {
    const { world, log } = simWorld();
    const flock = spawnTestFlock(
      world,
      [
        { enemy: 't.leader', count: 1 },
        { enemy: 't.minion', count: 2 },
      ],
      400,
      0,
    );
    killEnemy(world, sim(flock[0]), -1, SRC_ENV);
    runTicks(world, PROMOTE_TICKS);
    expect(countFx(world, 'leaderDown')).toBe(1);
    expect(flock[1].leader).toBe(true);
    expect(log.kills.length).toBe(0);
    expect(log.counters.usurps).toBeUndefined();
  });
});

describe('울음', () => {
  /** 울음닭을 세우고 울음이 시작될 때까지 돌린다 */
  function crying(opts?: Parameters<typeof simWorld>[0]): ReturnType<typeof simWorld> & { crier: Enemy } {
    const t = simWorld(opts);
    (t.player as SimPlayer).iframes = 0;
    const crier = spawnTestEnemy(t.world, 't.crier', 300, 0);
    sim(crier).cds[0] = 0;
    runTicks(t.world, 60, undefined, () => sim(crier).state === ST_CROW);
    expect(sim(crier).state).toBe(ST_CROW);
    return { ...t, crier };
  }

  it('전조 뒤에 게이지가 charge 초에 걸쳐 차오르고, 다 차면 새벽 고리가 퍼진다', () => {
    const { world, player, crier } = crying();
    expect(countFx(world, 'crowCharge')).toBe(1);
    expect(crier.anim).toBe('crow');
    expect(crier.crow).toBeGreaterThan(0);
    expect(crier.crow).toBeLessThan(0.05);
    const ring = world.zones.find((z) => z.visual === 'telegraph')!;
    expect(ring.shape.kind).toBe('ring');
    runTicks(world, 60);
    expect(crier.crow).toBeCloseTo(0.5, 1);
    // 바닥의 고리가 게이지만큼 자란다
    expect((ring.shape as { r: number }).r).toBeCloseTo(10 + 190 * crier.crow, 0);
    expect(countFx(world, 'crowRelease')).toBe(0);
    expect(player.hp).toBe(100);
    runTicks(world, 62);
    expect(countFx(world, 'crowRelease')).toBe(1);
    expect(crier.crow).toBe(0);
    expect(world.zones.some((z) => z.visual === 'dawn')).toBe(true);
    expect(player.hp).toBe(100);
  });

  it('퍼지는 고리가 훑고 간 밤손님은 한 번만 덴다', () => {
    const { world, player, crier } = crying();
    player.x = 180;
    runTicks(world, 180);
    expect(countFx(world, 'crowRelease')).toBe(1);
    expect(player.hp).toBe(80);
    expect((player as SimPlayer).lastAttacker).toBe('t.crier');
    expect(crier.dead).toBe(false);
  });

  it('범위 밖에 있으면 데지 않는다', () => {
    const { world, player } = crying();
    player.x = -100;
    runTicks(world, 180);
    expect(countFx(world, 'crowRelease')).toBe(1);
    expect(player.hp).toBe(100);
  });

  it('울음이 닿은 닭은 한동안 북돋워진다', () => {
    const { world, crier } = crying();
    const near = spawnTestEnemy(world, 't.move.static', 380, 0);
    const far = spawnTestEnemy(world, 't.move.static', -500, 0);
    runTicks(world, 130);
    expect(sim(near).buffMul).toBe(1.5);
    expect(world.speedOf(sim(near))).toBeCloseTo(120);
    expect(sim(far).buffMul).toBe(1);
    expect(sim(crier).buffMul).toBe(1);
    runTicks(world, 250);
    expect(sim(near).buffMul).toBe(1);
  });

  it('맞으면 게이지가 깎인다 (준 피해 ÷ 최대 체력 × 1.5)', () => {
    const { world, player, crier } = crying();
    runTicks(world, 60);
    const before = crier.crow;
    playerCtx(player).hit(crier, { damage: 16 });
    // 16 / 80 × 1.5 = 0.3
    expect(before - crier.crow).toBeCloseTo(0.3);
    expect(crier.dead).toBe(false);
    // 깎인 만큼 늦게 운다
    runTicks(world, 62);
    expect(countFx(world, 'crowRelease')).toBe(0);
    runTicks(world, 40);
    expect(countFx(world, 'crowRelease')).toBe(1);
  });

  it('우는 도중에 잡으면 울음이 끊긴다', () => {
    const { world, player, log, crier } = crying();
    giveCard(player, 't.echo');
    runTicks(world, 60);
    playerCtx(player).hit(crier, { damage: 999 });
    runTicks(world, 1);
    expect(countFx(world, 'crowCut')).toBe(1);
    expect(log.counters.crowCuts).toBe(1);
    expect(trace.count('echo.onCrowCut')).toBe(1);
    expect(world.zones.filter((z) => z.visual === 'telegraph' && !z.dead).length).toBe(0);
    runTicks(world, 200);
    expect(countFx(world, 'crowRelease')).toBe(0);
    expect(player.hp).toBe(100);
  });

  it('울지 않을 때 잡으면 끊은 것이 아니다', () => {
    const { world, player, log } = simWorld();
    const crier = spawnTestEnemy(world, 't.crier', 300, 0);
    holdStill(crier);
    playerCtx(player).hit(crier, { damage: 999 });
    runTicks(world, 1);
    expect(countFx(world, 'crowCut')).toBe(0);
    expect(log.counters.crowCuts).toBeUndefined();
  });

  it('판의 울음 빠르기가 차오르는 속도에 곱해진다', () => {
    const mods = baseRunMods();
    mods.crowSpeed = 2;
    const { world } = crying({ spec: { mods } });
    runTicks(world, 64);
    expect(countFx(world, 'crowRelease')).toBe(1);
  });

  it('기절한 동안은 게이지가 멈춘다', () => {
    const { world, player, crier } = crying();
    runTicks(world, 30);
    playerCtx(player).applyStatus(crier, { id: 'stun', power: 1, duration: 1 });
    const at = crier.crow;
    runTicks(world, 50);
    expect(crier.crow).toBe(at);
    expect(crier.anim).toBe('crow');
    runTicks(world, 120);
    expect(countFx(world, 'crowRelease')).toBe(1);
  });
});
