/**
 * 알아서 겨누기: 520 안에서 가장 가까운 닭, 다만 우는 닭과 대장닭을 먼저.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { AUTO_AIM_RANGE, aimContext, emptyAimContext, pickAutoTarget } from '@/game/aim';
import { Enemies } from '@/sim/registry';
import { makeTestWorld, spawnTestEnemy } from '@/sim/testkit';

function plainEnemy(): string {
  const def = Enemies.all().find((d) => !d.id.startsWith('guide-'));
  if (!def) throw new Error('닭이 없다');
  return def.id;
}

describe('알아서 겨누기', () => {
  it('가장 가까운 닭을 고르고, 520 밖은 보지 않는다', () => {
    const { world } = makeTestWorld();
    const id = plainEnemy();
    const far = spawnTestEnemy(world, id, 300, 0);
    const near = spawnTestEnemy(world, id, 0, 120);
    spawnTestEnemy(world, id, AUTO_AIM_RANGE + 40, 0);
    expect(pickAutoTarget(world, 0, 0)).toBe(near);
    near.dead = true;
    expect(pickAutoTarget(world, 0, 0)).toBe(far);
    far.dead = true;
    expect(pickAutoTarget(world, 0, 0)).toBeNull();
  });

  it('우는 닭은 거의 두 배 멀어도 먼저 잡힌다', () => {
    const { world } = makeTestWorld();
    const id = plainEnemy();
    spawnTestEnemy(world, id, 100, 0);
    const crowing = spawnTestEnemy(world, id, -190, 0);
    crowing.crow = 0.4;
    expect(pickAutoTarget(world, 0, 0)).toBe(crowing);
  });

  it('대장닭은 1.4배 멀어도 먼저 잡힌다', () => {
    const { world } = makeTestWorld();
    const id = plainEnemy();
    spawnTestEnemy(world, id, 100, 0);
    const leader = spawnTestEnemy(world, id, 0, 135);
    leader.leader = true;
    expect(pickAutoTarget(world, 0, 0)).toBe(leader);
  });

  it('등장 중인 닭은 겨누지 않는다', () => {
    const { world } = makeTestWorld();
    const e = spawnTestEnemy(world, plainEnemy(), 80, 0, { spawnT: 0.5 });
    expect(e.spawnT).toBeGreaterThan(0);
    expect(pickAutoTarget(world, 0, 0)).toBeNull();
  });

  it('겨눔의 바탕: 화면 위치, 픽셀당 월드 단위, 표적 각도', () => {
    const { world, player } = makeTestWorld();
    spawnTestEnemy(world, plainEnemy(), player.x, player.y + 200);
    const screen = {
      zoom: 2,
      worldToScreen: (wx: number, wy: number, out = { x: 0, y: 0 }) => {
        out.x = 640 + wx * 2;
        out.y = 360 + wy * 2;
        return out;
      },
    };
    const ctx = aimContext(world, player, screen, emptyAimContext());
    expect(ctx.playerScreenX).toBe(640 + player.x * 2);
    expect(ctx.unitsPerPixel).toBe(0.5);
    expect(ctx.hasTarget).toBe(true);
    expect(ctx.autoAimAngle).toBeCloseTo(Math.PI / 2, 5);
    expect(ctx.autoAimDist).toBeCloseTo(200, 3);
    const none = aimContext(world, null, screen, ctx);
    expect(none.hasTarget).toBe(false);
    expect(none.autoAimAngle).toBeNull();
  });
});
