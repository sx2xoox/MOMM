import { describe, expect, it } from 'vitest';
import { MUZZLE_DIST } from '@/sim/internal';
import { FOOT } from '@/render/layers/shared';
import { muzzleShift, nearSimMuzzle, setMuzzleRigs, SIM_MUZZLE } from '@/render/muzzle';
import type { RigSet } from '@/render/layers/shared';
import type { Player } from '@/sim/types';

const rigs = {
  creatures: { guest: { height: 30, hand: { x: 8, y: -13 }, draw() {} } },
  held: { tool: { muzzle: 24, draw() {} } },
  props: {},
  allies: {},
  bossOverlays: {},
  drawChicken() {},
} as unknown as RigSet;

const player = (aim: number, more: Partial<Player> = {}): Player =>
  ({ x: 100, y: 50, aim, facing: Math.cos(aim) >= 0 ? 1 : -1, radius: 12, downed: false, charId: 'guest', weapon: { defId: 'tool' }, ...more }) as unknown as Player;

describe('연장 끝 맞추기', () => {
  it('시뮬레이션의 총구 거리와 같은 값을 쓴다', () => {
    expect(SIM_MUZZLE).toBe(MUZZLE_DIST);
  });

  it('리그를 모르면 차이를 내지 않는다', () => {
    setMuzzleRigs(null);
    const out = { x: 1, y: 1 };
    expect(muzzleShift(player(0), out)).toBe(false);
  });

  it('오른쪽을 겨누면 손 자리에서 연장 길이만큼 나간 점이 된다', () => {
    setMuzzleRigs(rigs);
    const out = { x: 0, y: 0 };
    expect(muzzleShift(player(0), out)).toBe(true);
    // 그림의 끝 = 발(중심 + 반지름×FOOT) + 손 + 조준×연장 길이, 시뮬레이션의 총구 = 중심 + 조준×18
    expect(out.x).toBeCloseTo(8 + 24 - 18, 6);
    expect(out.y).toBeCloseTo(12 * FOOT - 13, 6);
  });

  it('왼쪽을 겨누면 손이 반대편으로 간다', () => {
    setMuzzleRigs(rigs);
    const out = { x: 0, y: 0 };
    muzzleShift(player(Math.PI), out);
    expect(out.x).toBeCloseTo(-8 - (24 - 18), 6);
    expect(out.y).toBeCloseTo(12 * FOOT - 13, 6);
  });

  it('쓰러져 있으면 차이를 내지 않는다', () => {
    setMuzzleRigs(rigs);
    expect(muzzleShift(player(0, { downed: true }), { x: 0, y: 0 })).toBe(false);
  });

  it('총구 근처에서 난 일만 가린다', () => {
    const p = player(Math.PI / 2);
    expect(nearSimMuzzle(p, 100, 50 + 18, 1)).toBe(true);
    expect(nearSimMuzzle(p, 100 + 9, 50 + 18, 10)).toBe(true);
    expect(nearSimMuzzle(p, 160, 50, 10)).toBe(false);
  });
});
