/**
 * 싸움이 닫힌 뒤의 정리 시간(clear window): 남은 것은 밤손님에게 날아와 주워진다.
 * 폭죽도 날아오지만 칠 닭이 없으니 빈 마당에서 터지지 않는다(번쩍 · 흔들림 · 터짐 없음). 싸움 중에는 그대로 터진다.
 */
import { describe, expect, it } from 'vitest';
import { countFx, killAll, runTicks } from '@/sim/testkit';
import { simWorld } from './_defs';

/** 연출가가 도는 작은 싸움을 세워, 닭을 다 쓰러뜨려 싸움이 닫힐 때까지 돌린다 */
function clearedWorld(): ReturnType<typeof simWorld> {
  const made = simWorld({ idle: false, spec: { budget: 2 } });
  const { world } = made;
  for (let i = 0; i < 120 && !world.combat.cleared; i++) {
    runTicks(world, 30);
    killAll(world);
  }
  expect(world.combat.cleared).toBe(true);
  return made;
}

describe('정리 시간의 폭죽', () => {
  it('싸움이 닫힌 뒤 날아온 폭죽은 주워지기만 하고 터지지 않는다', () => {
    const { world, player, log } = clearedWorld();
    world.fx.length = 0;
    world.dropPickup('bomb', player.x + 120, player.y);
    runTicks(world, 120);
    expect(world.pickups.filter((p) => !p.dead && p.kind === 'bomb').length).toBe(0);
    expect(countFx(world, 'pickupItem')).toBeGreaterThanOrEqual(1);
    expect(countFx(world, 'explode')).toBe(0);
    expect(countFx(world, 'shake')).toBe(0);
    expect(countFx(world, 'flash')).toBe(0);
    expect(log.cleared).toBe(true);
  });

  it('우두머리가 쓰러지는 동안(휴전) 주운 폭죽도 터지지 않는다', () => {
    const { world, player } = simWorld();
    world.truce = true;
    world.fx.length = 0;
    world.dropPickup('bomb', player.x + 20, player.y);
    runTicks(world, 60);
    expect(world.pickups.filter((p) => !p.dead && p.kind === 'bomb').length).toBe(0);
    expect(countFx(world, 'pickupItem')).toBeGreaterThanOrEqual(1);
    expect(countFx(world, 'explode')).toBe(0);
  });

  it('싸움 중에 주운 폭죽은 그대로 터진다', () => {
    const { world, player } = simWorld();
    world.fx.length = 0;
    world.dropPickup('bomb', player.x + 20, player.y);
    runTicks(world, 60);
    expect(countFx(world, 'explode')).toBe(1);
  });
});
