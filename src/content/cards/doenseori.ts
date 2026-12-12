import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { flock, lv } from './_lib';

/**
 * 된서리 (cards.md §6). 대장닭이 쓰러지면 남은 무리에 서리 1 을 한꺼번에 얹어 그 자리에서 얼린다.
 * 대장을 잃은 기절(0.8초)이 빙결(1.6초)로 길어지는 셈이다. 방금 얼었다 풀린 닭(서리 면역)은 피해만 받는다.
 */
export default defineCard({
  id: 'doenseori',
  name: { ko: '된서리' },
  desc: { ko: '대장닭이 쓰러지면 무리가 얼어붙는다.' },
  detail: [{ ko: '남은 무리가 그 자리에서 언다' }, { ko: '서리 피해 12를 함께 준다' }, { ko: '장마다 피해 +12' }],
  suit: 'frost',
  rank: 'tti',
  icon: { motif: 'frozenleaf', variant: 0, tint: P.ice },
  hooks: {
    onUsurp(ctx, ev) {
      const damage = lv(ctx, 12) * ctx.level;
      for (const e of flock(ctx, ev)) {
        ctx.hit(e, { damage, element: 'frost', status: [{ id: 'chill', power: 1, duration: 2 }] });
      }
      ctx.fx('ring', ev.x, ev.y, { s: 160, c: P.ice });
      ctx.fx('snow', ev.x, ev.y, { n: 12 });
    },
  },
});
