import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { ar, lv } from './_lib';

const RANGE = 200;

/**
 * 혼불 (cards.md §5). 울음을 끊으면 그 자리에서 푸른 혼불이 퍼진다: 둘레 200 에 불 피해 30(장마다 +30)과 화상 4초.
 * 거짓 새벽이 퍼지던 자리에 푸른 고리가 대신 퍼진다.
 */
export default defineCard({
  id: 'honbul',
  name: { ko: '혼불' },
  desc: { ko: '울음을 끊으면 혼불이 퍼져 닭을 태운다.' },
  detail: [{ ko: '둘레 200에 불 피해 30과 화상 4초' }, { ko: '장마다 피해 +30' }],
  suit: 'fire',
  rank: 'tti',
  icon: { motif: 'wisp', tint: P.wisp },
  unlock: 'ach.moksuin',
  hooks: {
    onCrowCut(ctx, x, y) {
      const r = ar(ctx, RANGE);
      ctx.hitCircle(x, y, r, { damage: lv(ctx, 30) * ctx.level, element: 'fire', status: [{ id: 'burn', power: lv(ctx, 6), duration: 4 }] });
      ctx.fx('ring', x, y, { s: r, c: P.wisp });
      ctx.fx('ember', x, y, { n: 10, s: 1.6, c: P.wisp });
    },
  },
});
