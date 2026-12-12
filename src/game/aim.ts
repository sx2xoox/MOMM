/**
 * 겨눔의 바탕. 입력 관리자가 마우스·막대를 월드 각도로 바꾸려면 밤손님이 화면 어디에 있는지,
 * 알아서 겨누기는 누구를 노릴지 알아야 한다. 그 둘을 틱마다 여기서 만든다.
 *
 * 알아서 겨눌 표적: 520 안의 닭 가운데 가장 가까운 것. 다만 우는 닭과 대장닭을 먼저 본다
 * (DESIGN 2장: 울음닭은 언제나 먼저 처리할 표적이고, 대장을 노리는 것이 매 순간의 판단이다).
 * 거리에 견주는 무게로 고른다 — 우는 닭은 거의 두 배 멀어도, 대장닭은 1.4배 멀어도 먼저 잡힌다.
 */
import type { AimContext } from '@/input/types';
import type { Enemy, Player, WorldView } from '@/sim/types';

export const AUTO_AIM_RANGE = 520;
/** 우는 닭: 울음이 이만큼 찼으면 "우는 중" */
const CROWING = 0.02;
const W_CROW = 0.5;
const W_LEADER = 0.7;
const W_BOSS = 0.85;

/** 겨눌 만한 닭인가: 살아 있고, 등장 연출이 끝났다 */
function targetable(e: Enemy): boolean {
  return !e.dead && e.spawnT <= 0 && e.hp > 0;
}

/** 표적 하나를 고른다. 없으면 null. 무게를 곱한 거리가 가장 짧은 닭 */
export function pickAutoTarget(world: WorldView, x: number, y: number, range = AUTO_AIM_RANGE): Enemy | null {
  let best: Enemy | null = null;
  let bestScore = Infinity;
  const r2 = range * range;
  const list = world.enemies;
  for (let i = 0; i < list.length; i++) {
    const e = list[i]!;
    if (!targetable(e)) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 > r2) continue;
    let w = 1;
    if (e.crow > CROWING) w = W_CROW;
    else if (e.leader) w = W_LEADER;
    else if (e.boss !== null) w = W_BOSS;
    const score = Math.sqrt(d2) * w;
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

export interface ScreenMap {
  /** 월드 → 화면(CSS 픽셀, 무대의 왼쪽 위가 0,0) */
  worldToScreen(wx: number, wy: number, out?: { x: number; y: number }): { x: number; y: number };
  /** CSS 픽셀 / 월드 단위 */
  readonly zoom: number;
}

const pt = { x: 0, y: 0 };

/** 틱마다 입력 관리자에 넘길 겨눔의 바탕. out 을 고쳐서 돌려준다 */
export function aimContext(world: WorldView, p: Player | null, screen: ScreenMap | null, out: AimContext): AimContext {
  if (p === null) {
    out.autoAimAngle = null;
    out.hasTarget = false;
    return out;
  }
  if (screen) {
    screen.worldToScreen(p.x, p.y, pt);
    out.playerScreenX = pt.x;
    out.playerScreenY = pt.y;
    out.unitsPerPixel = screen.zoom > 0 ? 1 / screen.zoom : 1;
  }
  const target = pickAutoTarget(world, p.x, p.y);
  if (target) {
    out.autoAimAngle = Math.atan2(target.y - p.y, target.x - p.x);
    out.autoAimDist = Math.hypot(target.x - p.x, target.y - p.y);
    out.hasTarget = true;
  } else {
    out.autoAimAngle = null;
    out.autoAimDist = 200;
    out.hasTarget = false;
  }
  return out;
}

export function emptyAimContext(): AimContext {
  return { playerScreenX: 0, playerScreenY: 0, unitsPerPixel: 1, autoAimAngle: null, autoAimDist: 200, hasTarget: false };
}
