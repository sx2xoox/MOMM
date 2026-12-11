import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { flock, lv } from './_lib';

const FLING = 520;

/**
 * 풍비박산 (cards.md §11). 대장닭이 쓰러지면 남은 무리를 그 자리에서 바깥으로 날린다: 바람 피해 12(장마다 +12)와 밀치기 520.
 * 피해 타격이라 밀어내는 힘 스탯(키질)이 붙는다. 포위를 한 번에 푸는 패다.
 */
export default defineCard({
  id: 'pungbibaksan',
  name: { ko: '풍비박산' },
  desc: { ko: '대장닭이 쓰러지면 무리가 흩어진다.' },
  detail: [{ ko: '남은 무리가 사방으로 날려 간다' }, { ko: '바람 피해 12를 함께 준다' }, { ko: '장마다 피해 +12' }],
  suit: 'wind',
  rank: 'tti',
  icon: { motif: 'feather', variant: 2, tint: P.jade },
  hooks: {
    onUsurp(ctx, ev) {
      const damage = lv(ctx, 12) * ctx.level;
      for (const e of flock(ctx, ev)) {
        ctx.hit(e, { damage, element: 'wind', knockback: FLING, dirX: e.x - ev.x, dirY: e.y - ev.y });
      }
      ctx.fx('ring', ev.x, ev.y, { s: 140, c: P.jade });
      ctx.fx('leaf', ev.x, ev.y, { n: 8, c: P.jade });
    },
  },
});
