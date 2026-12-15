import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 성에 (cards.md §6). 맞힐 때마다 서리를 쌓는다. 서리가 1 이 차면 엔진이 얼린다(1.6초, 우두머리 0.4초). */
export default defineCard({
  id: 'seonge',
  name: { ko: '성에' },
  desc: { ko: '맞힌 닭에 서리가 쌓인다.' },
  detail: [{ ko: '맞힐 때마다 서리 +5%' }, { ko: '가득 차면 얼어붙는다' }, { ko: '장마다 +5%' }],
  suit: 'frost',
  rank: 'pi',
  icon: { motif: 'snowflake', variant: 1, tint: P.ice },
  hooks: {
    onHit(ctx, ev) {
      // 쓰러진 닭이면 applyStatus 가 알아서 건너뛴다
      ctx.applyStatus(ev.target, { id: 'chill', power: 0.05 * ctx.level, duration: 3 });
    },
  },
});
