import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 낮달 (cards.md §10). 거짓 새벽(kind 'dawn')에 받는 피해를 35% + 15% × 장수 덜어 낸다(−50 · −65 · −80%) */
export default defineCard({
  id: 'natdal',
  name: { ko: '낮달' },
  desc: { ko: '거짓 새벽이 덜 아프다.' },
  detail: [{ ko: '거짓 새벽에 받는 피해 -50%' }, { ko: '장마다 -15% 더' }],
  suit: 'moon',
  rank: 'tti',
  icon: { motif: 'crescent', variant: 0, tint: P.moon },
  unlock: 'ach.samgyeong',
  hooks: {
    modifyHurt(ctx, damage, _attackerId, kind) {
      if (kind !== 'dawn') return damage;
      return damage * (1 - (0.35 + 0.15 * ctx.level));
    },
  },
});
