import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

/** 회피로 스치는 거리(밤손님 가운데에서. 닭의 몸 반지름은 엔진이 더한다) */
const REACH = 46;

interface Mem {
  /** 이번 회피에서 이미 저주를 건 닭 */
  seen?: Record<number, true>;
}

/** 회피하는 동안 스친 닭마다 한 번씩 저주를 건다 */
function brush(ctx: PlayerCtx): void {
  const m = ctx.mem as Mem;
  const seen = (m.seen ??= {});
  const pl = ctx.player;
  // enemiesIn 의 배열은 다음 호출 때 다시 쓰인다. 거는 도중 다른 훅이 부를 수 있으니 먼저 옮겨 둔다
  const hit = ctx.enemiesIn(pl.x, pl.y, REACH).filter((e) => !e.dead && seen[e.id] !== true);
  for (const e of hit) {
    seen[e.id] = true;
    ctx.applyStatus(e, { id: 'curse', power: 0.05 * ctx.level, duration: 5 });
  }
}

/**
 * 밤이슬 (cards.md §9). 회피로 스친 닭에 저주 5% 씩(5 … 25%) 5초. 한 번의 회피에서 한 닭에게 한 번.
 * 회피가 끝나는 틱에는 dashT 가 이미 0 이라 onTick 이 보지 못한다. 그 마지막 자리는 onDashEnd 가 본다.
 */
export default defineCard({
  id: 'bamiseul',
  name: { ko: '밤이슬' },
  desc: { ko: '회피로 스친 닭에 저주가 붙는다.' },
  detail: [{ ko: '저주 걸린 닭은 피해를 5% 더 받는다' }, { ko: '저주 5초. 장마다 +5%' }],
  suit: 'shadow',
  rank: 'pi',
  icon: { motif: 'inkblot', tint: P.shade },
  hooks: {
    onDash(ctx) {
      (ctx.mem as Mem).seen = {};
    },
    onTick(ctx) {
      if (ctx.player.dashT > 0) brush(ctx);
    },
    onDashEnd(ctx) {
      brush(ctx);
    },
  },
});
