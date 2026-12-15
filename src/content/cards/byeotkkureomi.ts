import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

/** 대장닭 한 마리에 피해 +0.5% */
const PER = 0.005;

/** 쓰러뜨린 대장닭 수로 피해 보정을 다시 건다. 한도는 1장 +30% · 2장 +50% */
function apply(ctx: PlayerCtx, count: number): void {
  const cap = ctx.level >= 2 ? 0.5 : 0.3;
  ctx.setMods('u', [{ stat: 'damage', pct: Math.min(cap, PER * count) }]);
}

/**
 * 볏 꾸러미 (cards.md §9). 이 패를 얻은 뒤 쓰러뜨린 대장닭마다 피해 +0.5%. 판 내내 가고 이어하기에도 실린다(setMods).
 * 셈(counter)은 판 끝까지 남으니, 둘째 장을 얻으면 그때까지 센 수로 늘어난 한도를 다시 건다.
 */
export default defineCard({
  id: 'byeotkkureomi',
  name: { ko: '볏 꾸러미' },
  desc: { ko: '대장닭을 쓰러뜨릴 때마다 피해가 는다.' },
  detail: [{ ko: '한 마리에 피해 +0.5%. 이번 판 내내 간다' }, { ko: '+30%까지. 2장: +50%까지' }],
  suit: 'shadow',
  rank: 'kkut',
  icon: { motif: 'comb', tint: P.shade },
  unlock: 'ach.byeotsujip',
  hooks: {
    onAcquire(ctx) {
      const c = ctx.counter('u');
      if (c > 0) apply(ctx, c);
    },
    onUsurp(ctx) {
      apply(ctx, ctx.counter('u', 1));
    },
  },
});
