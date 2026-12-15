/** 장판: 전조·한 번 터짐·지속 틱·모양·스탯·당김과 둔화, 닭의 장판 */
import { describe, expect, it } from 'vitest';
import { MIN_ENEMY_ZONE_DELAY } from '@/sim';
import { inZone } from '@/sim/zones';
import type { SimEnemy, SimZone } from '@/sim/internal';
import type { ZoneShape } from '@/sim/types';
import { enemyCtx, playerCtx, runTicks, spawnTestEnemy } from '@/sim/testkit';
import { simWorld } from './_defs';

const zoneAt = (shape: ZoneShape, angle = 0): SimZone => ({ x: 0, y: 0, angle, shape }) as unknown as SimZone;

describe('모양', () => {
  it('circle', () => {
    const z = zoneAt({ kind: 'circle', r: 50 });
    expect(inZone(z, 40, 0, 0)).toBe(true);
    expect(inZone(z, 60, 0, 0)).toBe(false);
    expect(inZone(z, 60, 0, 12)).toBe(true);
  });

  it('ring: r 이 바깥 반지름이고 안쪽으로 width 만큼이다', () => {
    const z = zoneAt({ kind: 'ring', r: 100, width: 20 });
    expect(inZone(z, 90, 0, 0)).toBe(true);
    expect(inZone(z, 0, 95, 0)).toBe(true);
    expect(inZone(z, 70, 0, 0)).toBe(false);
    expect(inZone(z, 110, 0, 0)).toBe(false);
    expect(inZone(z, 70, 0, 12)).toBe(true);
  });

  it('rect: 각도만큼 돌아간 사각', () => {
    const z = zoneAt({ kind: 'rect', w: 100, h: 20 }, Math.PI / 2);
    expect(inZone(z, 0, 45, 0)).toBe(true);
    expect(inZone(z, 45, 0, 0)).toBe(false);
    expect(inZone(z, 9, 0, 0)).toBe(true);
  });

  it('cone: 각도를 중심으로 arc 만큼 벌어진 부채꼴', () => {
    const z = zoneAt({ kind: 'cone', r: 100, arc: Math.PI / 2 }, 0);
    expect(inZone(z, 80, 0, 0)).toBe(true);
    expect(inZone(z, 50, 40, 0)).toBe(true);
    expect(inZone(z, 0, 80, 0)).toBe(false);
    expect(inZone(z, -50, 0, 0)).toBe(false);
    expect(inZone(z, 120, 0, 0)).toBe(false);
  });

  it('line: 원점에서 각도 방향으로 len, 굵기 width', () => {
    const z = zoneAt({ kind: 'line', len: 200, width: 20 }, 0);
    expect(inZone(z, 150, 8, 0)).toBe(true);
    expect(inZone(z, 150, 14, 0)).toBe(false);
    expect(inZone(z, 215, 0, 0)).toBe(false);
    expect(inZone(z, -5, 0, 0)).toBe(true);
    expect(inZone(z, -30, 0, 0)).toBe(false);
  });
});

describe('밤손님의 장판', () => {
  it('duration 0: 전조 뒤 한 번 터지고 사라진다', () => {
    const { world, player } = simWorld();
    const inside = spawnTestEnemy(world, 't.dummy', 100, 0);
    const outside = spawnTestEnemy(world, 't.dummy', 100, 200);
    const z = playerCtx(player).zone({ x: 100, y: 0, shape: { kind: 'circle', r: 40 }, visual: 'fire', delay: 0.5, duration: 0, damage: 15, element: 'fire' });
    runTicks(world, 28);
    expect(inside.hp).toBe(100);
    expect(z.age).toBeLessThan(z.delay);
    runTicks(world, 4);
    expect(inside.hp).toBe(85);
    expect(outside.hp).toBe(100);
    expect(z.pulse).toBeGreaterThan(0);
    runTicks(world, 30);
    expect(inside.hp).toBe(85);
    expect(world.zones).toHaveLength(0);
  });

  it('지속 장판은 tick 마다 피해를 준다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 100, 0);
    playerCtx(player).zone({ x: 100, y: 0, shape: { kind: 'circle', r: 40 }, visual: 'poison', duration: 2, tick: 0.5, damage: 4 });
    runTicks(world, 20);
    expect(e.hp).toBe(96);
    runTicks(world, 130);
    // 0 · 0.5 · 1.0 · 1.5초에 한 번씩
    expect(e.hp).toBe(84);
    expect(world.zones).toHaveLength(0);
  });

  it('크기에 area, 지속에 duration 스탯이 곱해진다 (raw 면 그대로)', () => {
    const { world, player } = simWorld();
    player.stats.setMods('t', [
      { stat: 'area', pct: 0.5 },
      { stat: 'duration', pct: 1 },
    ]);
    const ctx = playerCtx(player);
    const a = ctx.zone({ x: 0, y: 0, shape: { kind: 'circle', r: 40 }, visual: 'fire', duration: 2, damage: 1 });
    const b = ctx.zone({ x: 0, y: 0, shape: { kind: 'circle', r: 40 }, visual: 'fire', duration: 2, damage: 1, raw: true });
    expect(a.shape).toMatchObject({ r: 60 });
    expect(a.duration).toBe(4);
    expect(b.shape).toMatchObject({ r: 40 });
    expect(b.duration).toBe(2);
    expect(world.zones).toHaveLength(2);
  });

  it('피해에는 맞는 순간의 스탯이 곱해지고, 상태이상과 넉백이 실린다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 100, 0);
    playerCtx(player).zone({
      x: 60,
      y: 0,
      shape: { kind: 'circle', r: 60 },
      visual: 'fire',
      duration: 0,
      damage: 10,
      element: 'fire',
      knockback: 200,
      status: [{ id: 'burn', power: 2, duration: 3 }],
    });
    player.stats.setMods('t', [{ stat: 'dmgFire', pct: 1 }]);
    runTicks(world, 2);
    expect(e.hp).toBeLessThanOrEqual(80);
    expect(e.statuses.burn?.t).toBeGreaterThan(0);
    // 장판 중심에서 바깥으로 밀린다
    expect((e as SimEnemy).kx).toBeGreaterThan(0);
  });

  it('follow 는 주인을 따라다니고, grow 는 자란다', () => {
    const { world, player } = simWorld();
    const z = playerCtx(player).zone({ x: 0, y: 0, shape: { kind: 'circle', r: 20 }, visual: 'moon', duration: 3, damage: 0, follow: true, grow: 30 });
    runTicks(world, 60, { mx: 1 });
    expect(z.x).toBeCloseTo(player.x, 6);
    expect(player.x).toBeGreaterThan(150);
    expect((z.shape as { r: number }).r).toBeCloseTo(50, 0);
  });

  it('slow 는 안의 닭을 느리게, pull 은 가운데로 당긴다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 160, 0) as SimEnemy;
    playerCtx(player).zone({ x: 100, y: 0, shape: { kind: 'circle', r: 80 }, visual: 'frost', duration: 2, damage: 0, slow: 0.4, pull: 60 });
    runTicks(world, 30);
    expect(e.statuses.slow?.power).toBeCloseTo(0.4);
    expect(e.x).toBeLessThan(160);
    expect(e.hp).toBe(100);
    runTicks(world, 150);
    // 장판이 사라지면 둔화도 곧 풀린다
    expect(e.statuses.slow?.t ?? 0).toBeLessThanOrEqual(0);
  });

  it('부서지는 소품도 장판에 부서진다', () => {
    const { world, player } = simWorld({ props: true, spec: { biomeId: 't.cluttered', seed: 5 } });
    const hay = world.props.find((p) => p.defId === 't.hay')!;
    playerCtx(player).zone({ x: hay.x, y: hay.y, shape: { kind: 'circle', r: 30 }, visual: 'fire', duration: 0, damage: 50 });
    runTicks(world, 2);
    expect(hay.dead).toBe(true);
  });
});

describe('닭의 장판', () => {
  it('전조는 최소 0.45초가 강제된다', () => {
    const { world } = simWorld();
    const z = enemyCtx(world).zone(null, { x: 0, y: 0, shape: { kind: 'circle', r: 50 }, visual: 'fire', delay: 0, duration: 0, damage: 10 });
    expect(z.delay).toBe(MIN_ENEMY_ZONE_DELAY);
    const slow = enemyCtx(world).zone(null, { x: 500, y: 0, shape: { kind: 'circle', r: 50 }, visual: 'fire', delay: 1.2, duration: 0, damage: 10 });
    expect(slow.delay).toBe(1.2);
  });

  it('전조 동안은 아프지 않고, 터질 때 안에 있으면 맞는다', () => {
    const { world, player } = simWorld();
    runTicks(world, 61);
    enemyCtx(world).zone(null, { x: 0, y: 0, shape: { kind: 'circle', r: 50 }, visual: 'slam', delay: 0.5, duration: 0, damage: 12 });
    runTicks(world, 25);
    expect(player.hp).toBe(100);
    runTicks(world, 10);
    expect(player.hp).toBe(88);
  });

  it('전조를 보고 걸어 나가면 맞지 않는다', () => {
    const { world, player } = simWorld();
    runTicks(world, 61);
    enemyCtx(world).zone(null, { x: 0, y: 0, shape: { kind: 'circle', r: 50 }, visual: 'slam', delay: 0.5, duration: 0, damage: 12 });
    runTicks(world, 40, { mx: 1 });
    expect(player.x).toBeGreaterThan(60);
    expect(player.hp).toBe(100);
  });

  it('지속 장판은 틱마다 때리고(맞은 뒤 무적 시간은 지킨다), slow 는 밤손님을 느리게 한다', () => {
    const { world, player } = simWorld();
    runTicks(world, 61);
    enemyCtx(world).zone(null, { x: 0, y: 0, shape: { kind: 'circle', r: 300 }, visual: 'ink', delay: 0.5, duration: 3, tick: 0.25, damage: 5, slow: 0.5 });
    runTicks(world, 60);
    const x0 = player.x;
    runTicks(world, 60, { mx: 1 });
    // 걸음 200 의 절반쯤
    expect(player.x - x0).toBeGreaterThan(80);
    expect(player.x - x0).toBeLessThan(115);
    runTicks(world, 120);
    // 3초 동안 무적 0.6초 간격으로 4~5번
    expect(player.hp).toBeLessThanOrEqual(80);
    expect(player.hp).toBeGreaterThanOrEqual(70);
    expect(world.zones).toHaveLength(0);
  });

  it('닭을 따라다니는 장판은 그 닭이 쓰러지면 사라진다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.walker', 400, 0);
    const z = enemyCtx(world).zone(e, { x: e.x, y: e.y, shape: { kind: 'circle', r: 30 }, visual: 'fire', delay: 0.5, duration: 9, damage: 1, follow: true });
    runTicks(world, 30);
    expect(z.x).toBeCloseTo(e.x, 6);
    expect(e.x).toBeLessThan(400);
    playerCtx(player).hit(e, { damage: 999 });
    runTicks(world, 2);
    expect(world.zones).toHaveLength(0);
  });
});
