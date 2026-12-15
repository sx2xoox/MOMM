import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { clamp } from './_lib';

const NEAR = 160;
const FAR = 520;
const CAP = [0.4, 0.65];

/**
 * 솔개 (cards.md §11). 밤손님과 닭 사이가 160 을 넘으면 피해가 늘기 시작해 520 에서 +40%(2장 +65%).
 * 연장 · 재주 · 패의 타격 모두에 듣는다(raw 와 상태이상 틱은 엔진이 빼 준다). 고도리(족보)의 한 마리다.
 */
export default defineCard({
  id: 'solgae',
  name: { ko: '솔개' },
  desc: { ko: '멀리 있는 닭일수록 더 아프게 맞는다.' },
  detail: [{ ko: '거리 160부터 늘어 520에서 +40%' }, { ko: '2장: +65%' }],
  suit: 'wind',
  rank: 'kkut',
  icon: { motif: 'swallow', variant: 0, tint: P.jade },
  hooks: {
    modifyHit(ctx, spec, target) {
      const pl = ctx.player;
      const k = clamp((Math.hypot(target.x - pl.x, target.y - pl.y) - NEAR) / (FAR - NEAR), 0, 1);
      if (k <= 0) return;
      spec.damage *= 1 + (CAP[Math.min(ctx.level, CAP.length) - 1] ?? 0) * k;
    },
  },
});
