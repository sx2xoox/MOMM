import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { gate } from '@/content/cards/_lib';

/** 살 (docs/plan/cards.md). 맞힌 닭에 저주를 붙인다. 닭마다 따로 도는 재사용 gate 의 본보기. 먹물통 각성의 열쇠 */
export default defineCard({
  id: 'verify-sal',
  name: { ko: '살' },
  desc: { ko: '맞힌 닭에 저주가 붙는다.' },
  detail: [{ ko: '저주 걸린 닭은 피해를 12% 더 받는다' }, { ko: '저주 5초. 같은 닭에게는 6초에 한 번' }, { ko: '장마다 +6%' }],
  suit: 'shadow',
  rank: 'tti',
  icon: { motif: 'crowfeather', tint: P.shade },
  hooks: {
    onHit(ctx, ev) {
      if (!gate(ctx, 's', ev.target.id, 6)) return;
      ctx.applyStatus(ev.target, { id: 'curse', power: 0.06 + 0.06 * ctx.level, duration: 5 });
      ctx.fx('ink', ev.target.x, ev.target.y, { n: 3, c: P.shade });
    },
  },
});
