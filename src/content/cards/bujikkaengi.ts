import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { hasStatus } from './_lib';

/** 부지깽이 (cards.md §5). 화상 걸린 닭에게 치명타 확률이 오른다(장마다 +7%p) */
export default defineCard({
  id: 'bujikkaengi',
  name: { ko: '부지깽이' },
  desc: { ko: '불타는 닭은 치명타를 잘 맞는다.' },
  detail: [{ ko: '화상 걸린 닭에게 치명타 확률 +7%' }, { ko: '장마다 +7%' }],
  suit: 'fire',
  rank: 'pi',
  icon: { motif: 'brazier', variant: 2, tint: P.wisp },
  hooks: {
    modifyHit(ctx, spec, target) {
      if (!hasStatus(target, 'burn')) return;
      spec.critAdd = (spec.critAdd ?? 0) + 0.07 * ctx.level;
    },
  },
});
