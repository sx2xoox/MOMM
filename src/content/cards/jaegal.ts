import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { crowing } from './_lib';

/**
 * 재갈 (cards.md §9). 울음을 모으는 닭에게 피해 +15% 씩(15 … 75%).
 * 울음 게이지는 받은 피해만큼 깎이니(피해 ÷ 최대 체력 × 1.5) 더한 피해가 그대로 울음을 끊는 힘이 된다.
 */
export default defineCard({
  id: 'jaegal',
  name: { ko: '재갈' },
  desc: { ko: '우는 닭이 더 아프게 맞는다.' },
  detail: [{ ko: '우는 닭에게 피해 +15%' }, { ko: '장마다 +15%' }],
  suit: 'shadow',
  rank: 'pi',
  icon: { motif: 'beak', tint: P.shade },
  unlock: 'ach.mokcheong',
  hooks: {
    modifyHit(ctx, spec, target) {
      if (crowing(target)) spec.damage *= 1 + 0.15 * ctx.level;
    },
  },
});
