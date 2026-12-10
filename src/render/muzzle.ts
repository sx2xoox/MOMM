/**
 * 연장 끝이 화면에서 어디인가.
 *
 * 시뮬레이션은 탄을 "몸 중심에서 조준 쪽으로 SIM_MUZZLE" 만큼 떨어진 점에서 낸다(판정이 그림에 매이지 않게).
 * 그림의 연장은 손에 들려 있어서 그 끝은 다른 자리다 — 그대로 두면 탄과 불꽃이 연장 옆 허공에서 나온다.
 * 그리는 쪽이 이 차이를 알고 메운다: 탄은 연장 끝에서 나와 짧은 시간 안에 제 길로 붙고, 불꽃은 연장 끝에서 튄다.
 */
import type { Player } from '@/sim/types';
import { creatureRigName, FOOT, heldRigName, type RigSet } from './layers/shared';

/** src/sim/internal.ts 의 MUZZLE_DIST 와 같아야 한다 (tests/render/muzzle.test.ts 가 지킨다) */
export const SIM_MUZZLE = 18;

export interface Offset {
  x: number;
  y: number;
}

let rigs: RigSet | null = null;

/** 렌더러가 만들어질 때 제 리그를 알려 준다. 연출(fx)도 같은 리그로 자리를 잡는다 */
export function setMuzzleRigs(set: RigSet | null): void {
  rigs = set;
}

/**
 * 그림의 연장 끝 − 시뮬레이션의 총구 (월드 단위). 밤손님이 어디 서 있든 같다.
 * 리그를 모르거나 쓰러져 있으면 false (차이 없음).
 */
export function muzzleShift(p: Player, out: Offset): boolean {
  if (!rigs || p.downed) return false;
  const body = rigs.creatures[creatureRigName(p.charId)];
  const held = rigs.held[heldRigName(p.weapon.defId)];
  if (!body || !held) return false;
  const more = held.muzzle - SIM_MUZZLE;
  out.x = body.hand.x * p.facing + Math.cos(p.aim) * more;
  out.y = p.radius * FOOT + body.hand.y + Math.sin(p.aim) * more;
  return true;
}

/** (x, y) 가 이 밤손님의 시뮬레이션 총구 근처에서 난 일인가. slack = 봐주는 거리 */
export function nearSimMuzzle(p: Player, x: number, y: number, slack: number): boolean {
  const dx = x - (p.x + Math.cos(p.aim) * SIM_MUZZLE);
  const dy = y - (p.y + Math.sin(p.aim) * SIM_MUZZLE);
  return dx * dx + dy * dy <= slack * slack;
}
