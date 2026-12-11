import { SUIT_COLOR } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

const NAME = { ko: '바람잡이' };
/** 움직이는 동안 쏘는 속도 */
const RATE = 0.12;

interface Mem {
  on?: boolean;
}

/**
 * 족보가 선 것을 알린다. onAcquire 는 고르기 창이 떠 있을 때 불리므로 알림은 싸움이 다시 도는 첫 틱에 낸다
 * (길목 사이에 서도 ctx.counter 라 다음 싸움까지 남는다). 기운 색 고리가 퍼지고 박이 울고 머리 위에 족보 이름이 뜬다.
 */
function stood(ctx: PlayerCtx): void {
  const n = ctx.counter('stood');
  if (n <= 0) return;
  ctx.counter('stood', -n);
  const pl = ctx.player;
  ctx.fx('ring', pl.x, pl.y, { s: 140, c: SUIT_COLOR.wind });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  ctx.fx('text', pl.x, pl.y - 34, { str: NAME.ko, id: pl.slot });
}

/**
 * 바람잡이 (cards.md §13). 바람 3장이면 선다. 걷거나 회피하는 동안 쏘는 속도 +12%.
 * 보정은 움직임이 바뀔 때만 다시 건다. setMods 는 길목을 넘어 남으니, 길목의 첫 틱(mem 이 빈 때)에는 지금 상태로 다시 맞춘다.
 */
export default defineSet({
  id: 'baramjabi',
  name: NAME,
  desc: { ko: '움직이는 동안 연장을 더 빨리 쏜다.' },
  detail: [{ ko: '움직이는 동안 쏘는 속도 +12%' }],
  need: { suit: 'wind', count: 3 },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx);
      const pl = ctx.player;
      const m = ctx.mem as Mem;
      const moving = Math.hypot(pl.input.mx, pl.input.my) > 0.1 || pl.dashT > 0;
      if (m.on === moving) return;
      m.on = moving;
      ctx.setMods('mv', moving ? [{ stat: 'fireRate', pct: RATE }] : []);
    },
  },
});
