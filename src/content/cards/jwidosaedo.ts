import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { hasStatus } from './_lib';

/**
 * 쥐도 새도 모르게 (cards.md §9). 기절한 닭에게 피해 +30% 씩(30 · 60 · 90%).
 * 대장을 잃은 무리가 0.8초 멈추는 그 틈이 이 패의 장날이다. 빙결은 동태의 몫이라 치지 않는다.
 */
export default defineCard({
  id: 'jwidosaedo',
  name: { ko: '쥐도 새도 모르게' },
  desc: { ko: '기절한 닭이 더 아프게 맞는다.' },
  detail: [{ ko: '기절한 닭에게 피해 +30%' }, { ko: '대장을 잃고 멈춘 무리가 그렇다' }, { ko: '장마다 +30%' }],
  suit: 'shadow',
  rank: 'tti',
  icon: { motif: 'trail', tint: P.shade },
  unlock: 'ach.sedaejjae',
  hooks: {
    modifyHit(ctx, spec, target) {
      if (hasStatus(target, 'stun')) spec.damage *= 1 + 0.3 * ctx.level;
    },
  },
});
