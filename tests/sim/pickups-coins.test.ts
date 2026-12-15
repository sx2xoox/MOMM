/**
 * 엽전 셈은 장이 있든 없든 하나다: 값 × coinGain × 판의 엽전 배율(mods.coins), 반올림해 적어도 1.
 * 장 없는 밤(noShops)에는 그렇게 센 엽전이 하나에 낟알 NO_SHOPS_XP_PER_COIN 으로 바뀐다
 * (변덕 jangeomneun: "엽전 1을 주우면 낟알 2"). 엽전 배율을 주는 변덕(무거운 전대 ×2 등)이 장 없는 밤에도 낟알로 이어진다.
 */
import { describe, expect, it } from 'vitest';
import { baseRunMods } from '@/sim/mods';
import { NO_SHOPS_XP_PER_COIN, spawnPickup } from '@/sim/pickups';
import type { RunMods } from '@/sim/types';
import { runTicks } from '@/sim/testkit';
import { simWorld } from './_defs';

function mods(coins: number, noShops: boolean): RunMods {
  const m = baseRunMods();
  m.coins = coins;
  if (noShops) m.flags.noShops = true;
  return m;
}

function pickCoin(coins: number, noShops: boolean, value: number): ReturnType<typeof simWorld> {
  const t = simWorld({ spec: { mods: mods(coins, noShops) } });
  spawnPickup(t.world, 'coin', 10, 0, value, 0);
  runTicks(t.world, 120, undefined, () => t.world.pickups.length === 0);
  expect(t.world.pickups.length).toBe(0);
  return t;
}

describe('엽전 셈 (creditPickup)', () => {
  it('장이 있으면 엽전 배율만큼 엽전이 든다', () => {
    const { player, log } = pickCoin(2, false, 3);
    expect(player.coins).toBe(6);
    expect(log.coins).toBe(6);
    expect(log.xp).toBe(0);
  });

  it('장 없는 밤에도 엽전 배율이 먼저 붙고, 센 엽전 하나가 낟알 2 가 된다', () => {
    const { player, log } = pickCoin(2, true, 3);
    expect(player.coins).toBe(0);
    expect(log.coins).toBe(0);
    expect(log.xp).toBeCloseTo(3 * 2 * NO_SHOPS_XP_PER_COIN);
  });

  it('배율이 깎아도 엽전은 적어도 1, 그래서 낟알도 적어도 2', () => {
    const shop = pickCoin(0.2, false, 1);
    expect(shop.player.coins).toBe(1);
    const none = pickCoin(0.2, true, 1);
    expect(none.log.xp).toBeCloseTo(NO_SHOPS_XP_PER_COIN);
  });

  it('배율이 1 이면 예전과 같다 (값 × 2)', () => {
    const { log } = pickCoin(1, true, 3);
    expect(log.xp).toBeCloseTo(3 * NO_SHOPS_XP_PER_COIN);
  });
});
