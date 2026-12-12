import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

/** 엽전 몇 닢마다 */
const PER = 5;
/** 그만큼마다 피해 +1% */
const STEP = 0.01;

/** 가진 엽전으로 피해 보정을 맞춘다. 값이 바뀐 때만 다시 건다 */
function apply(ctx: PlayerCtx): void {
  const cap = ctx.level >= 2 ? 0.7 : 0.4;
  const v = Math.min(cap, STEP * Math.floor(ctx.player.coins / PER));
  const m = ctx.mem as { v?: number };
  if (m.v === v) return;
  m.v = v;
  ctx.setMods('c', v > 0 ? [{ stat: 'damage', pct: v }] : []);
}

/**
 * 티끌 모아 태산 (cards.md §12). 가진 엽전 5닢마다 피해 +1%. 1장 +40%(200닢) · 2장 +70%(350닢)까지.
 * 0.5초마다 엽전을 다시 센다. 장에서 쓰고 들어온 길목은 들어서자마자 줄어든 값으로 맞춘다.
 */
export default defineCard({
  id: 'tikkeul',
  name: { ko: '티끌 모아 태산' },
  desc: { ko: '엽전을 쥐고 있을수록 피해가 는다.' },
  detail: [{ ko: '가진 엽전 5닢마다 피해 +1%' }, { ko: '+40%까지. 2장: +70%까지' }],
  suit: 'luck',
  rank: 'kkut',
  icon: { motif: 'mountain', variant: 0, tint: P.gardenia },
  hooks: {
    onAcquire(ctx) {
      apply(ctx);
    },
    onNodeEnter(ctx) {
      apply(ctx);
    },
    onTick(ctx) {
      if (ctx.every('c', 0.5)) apply(ctx);
    },
  },
});
