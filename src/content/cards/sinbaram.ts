import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

const LAST = 5;

/** 신바람 (cards.md §11). 울음을 끊으면 5초 동안 이동 속도와 쏘는 속도 +12%(장마다 +12%). 켜진 동안 또 끊으면 5초로 다시 잡는다. */
export default defineCard({
  id: 'sinbaram',
  name: { ko: '신바람' },
  desc: { ko: '울음을 끊으면 잠깐 신이 난다.' },
  detail: [{ ko: '5초 동안 이동 속도와 쏘는 속도 +12%' }, { ko: '장마다 +12%' }],
  suit: 'wind',
  rank: 'tti',
  icon: { motif: 'pinwheel', variant: 1, tint: P.jade },
  hooks: {
    onCrowCut(ctx) {
      const v = 0.12 * ctx.level;
      ctx.buff(
        'sin',
        [
          { stat: 'moveSpeed', pct: v },
          { stat: 'fireRate', pct: v },
        ],
        LAST,
      );
      ctx.fx('leaf', ctx.player.x, ctx.player.y, { n: 4, c: P.jade });
    },
  },
});
