import { SUIT_COLOR } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

const NAME = { ko: '끗발' };
const BASE = 0.04;
/** 운 1마다 더하는 치명타 확률 */
const PER_LUCK = 0.04;

interface Mem {
  v?: number;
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
  ctx.fx('ring', pl.x, pl.y, { s: 140, c: SUIT_COLOR.luck });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  ctx.fx('text', pl.x, pl.y - 34, { str: NAME.ko, id: pl.slot });
}

/** 지금 운으로 치명타 보정을 다시 건다. 값이 같으면 건드리지 않는다 */
function apply(ctx: PlayerCtx): void {
  const v = BASE + PER_LUCK * Math.max(0, ctx.stat('luck'));
  const m = ctx.mem as Mem;
  if (m.v !== undefined && Math.abs(m.v - v) < 1e-9) return;
  m.v = v;
  ctx.setMods('kb', [{ stat: 'critChance', add: v }]);
}

/**
 * 끗발 (cards.md §13). 복 3장이면 선다. 치명타 확률 +4%, 운 1마다 +4%p 더.
 * 설 때 곧바로 걸고, 그 뒤로는 1초마다 운을 다시 읽어 바뀌었을 때만 고쳐 건다(까치 · 장땡 · 살림 · 밤손님의 운).
 */
export default defineSet({
  id: 'kkeutbal',
  name: NAME,
  desc: { ko: '운이 좋을수록 치명타가 자주 난다.' },
  detail: [{ ko: '치명타 확률 +4%' }, { ko: '운 1마다 +4% 더' }],
  need: { suit: 'luck', count: 3 },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
      apply(ctx);
    },
    onTick(ctx) {
      stood(ctx);
      if (ctx.every('l', 1)) apply(ctx);
    },
  },
});
