import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { hasStatus } from './_lib';

/** 동태 (cards.md §6). 얼어붙은 닭에게 들어가는 피해를 키운다. */
export default defineCard({
  id: 'dongtae',
  name: { ko: '동태' },
  desc: { ko: '얼어붙은 닭이 더 아프게 맞는다.' },
  detail: [{ ko: '얼어붙은 닭에게 피해 +15%' }, { ko: '장마다 +15%' }],
  suit: 'frost',
  rank: 'pi',
  icon: { motif: 'frozenleaf', variant: 2, tint: P.ice },
  hooks: {
    modifyHit(ctx, spec, target) {
      if (hasStatus(target, 'freeze')) spec.damage *= 1 + 0.15 * ctx.level;
    },
  },
});
