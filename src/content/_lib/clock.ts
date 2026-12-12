/**
 * 닭 쪽 콘텐츠(닭 · 수식어 · 우두머리)가 함께 쓰는 시계. 정의를 등록하지 않는 도우미다 — 쓰는 파일에서 import 한다.
 *
 * PlayerCtx 에는 ctx.every 가 있지만 EnemyCtx 에는 없다. 닭 하나의 시계는 e.data 에 둔다
 * (e.data 는 콘텐츠가 쓰라고 둔 닭마다의 숫자 칸이다. 닭 쪽 코드는 방장에서만 돌고, e.data 는 복제되지 않는다).
 */
import type { Enemy, EnemyCtx } from '@/sim/types';

/**
 * 이 닭에게 seconds 마다 한 번 true. PlayerCtx.every 와 같이 처음 부를 때는 false 이고, 그때부터 seconds 뒤에 처음 true 다.
 * 시계는 e.data['every:' + key] 에 다음 때를 적어 둔다. 한 닭에 여러 시계를 쓰려면 key 를 달리한다
 * (닭의 onTick 과 수식어의 onTick 이 같은 닭의 e.data 를 함께 쓰니, 수식어는 key 에 제 id 를 넣는다).
 * onTick 은 등장 중 · 도망 중 · 기절 · 빙결 중에는 불리지 않는다. 그동안 밀린 때는 한 번만 true 로 돌려준다.
 */
export function enemyEvery(e: Enemy, ctx: EnemyCtx, key: string, seconds: number): boolean {
  const slot = `every:${key}`;
  const now = ctx.time;
  const at = e.data[slot];
  if (at === undefined) {
    e.data[slot] = now + seconds;
    return false;
  }
  if (now < at) return false;
  e.data[slot] = at + seconds > now ? at + seconds : now + seconds;
  return true;
}
