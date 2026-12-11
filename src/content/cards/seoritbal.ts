import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { lv } from './_lib';

const TAU = Math.PI * 2;

/**
 * 서릿발 (cards.md §6). 얼어붙은 채 쓰러진 닭 자리에서 얼음 조각(cp.shard)이 사방으로 튄다.
 * 훅 안에서 쏜 탄이라 onHit 을 부르지 않는다. 조각에 얼어붙은 닭이 또 쓰러지면 다시 튄다.
 */
export default defineCard({
  id: 'seoritbal',
  name: { ko: '서릿발' },
  desc: { ko: '얼어붙은 닭이 쓰러지면 얼음 조각이 튄다.' },
  detail: [{ ko: '조각 6개가 사방으로 날아간다' }, { ko: '맞은 닭에 서리 +30%' }, { ko: '장마다 조각 +2' }],
  suit: 'frost',
  rank: 'tti',
  icon: { motif: 'icicle', variant: 0, tint: P.ice },
  hooks: {
    onKill(ctx, ev) {
      if (!ev.statuses.includes('freeze')) return;
      const count = 4 + 2 * ctx.level;
      ctx.volley({
        proj: 'cp.shard',
        x: ev.x,
        y: ev.y,
        angle: ctx.rng.angle(),
        count,
        // 고르게 한 바퀴: 끝과 끝이 겹치지 않게 한 칸을 비운다
        spread: TAU * (1 - 1 / count),
        fixedCount: true,
        speed: 440,
        damage: Math.max(lv(ctx, 6), Math.min(ev.maxHp * 0.12, lv(ctx, 40))),
        element: 'frost',
        range: 180,
        status: [{ id: 'chill', power: 0.3, duration: 3 }],
      });
      ctx.fx('snow', ev.x, ev.y, { n: 6 });
    },
  },
});
