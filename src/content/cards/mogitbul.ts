import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { crowing, gate, lv } from './_lib';

/** 연기 반지름 */
const SMOKE_R = 90;
/** 같은 닭에게 다시 피우기까지 */
const AGAIN = 8;

/**
 * 모깃불 (cards.md §8). 울음을 모으기 시작한 닭 발밑에 독 연기가 5초 핀다.
 * 0.5초마다 독 피해 3(장마다 +3)과 중독 한 겹. 같은 닭에게는 8초에 한 번.
 * 우는 닭은 제자리에 서 있으니 연기를 다 마신다. 틱 피해와 중독이 울음 게이지를 꾸준히 깎는다.
 */
export default defineCard({
  id: 'mogitbul',
  name: { ko: '모깃불' },
  desc: { ko: '울기 시작한 닭 발밑에 독 연기가 핀다.' },
  detail: [{ ko: '연기는 5초. 0.5초마다 중독 +1겹' }, { ko: '같은 닭에게는 8초에 한 번' }, { ko: '장마다 연기 피해 +3' }],
  suit: 'poison',
  rank: 'tti',
  icon: { motif: 'brazier', variant: 0, tint: P.venom },
  unlock: 'ach.ssangpi',
  hooks: {
    onTick(ctx) {
      if (!ctx.every('c', 0.1)) return;
      for (const e of ctx.world.enemies) {
        if (e.dead || e.spawnT > 0 || !crowing(e) || !gate(ctx, 'c', e.id, AGAIN)) continue;
        ctx.zone({
          x: e.x,
          y: e.y,
          shape: { kind: 'circle', r: SMOKE_R },
          visual: 'poison',
          color: P.venom,
          duration: 5,
          tick: 0.5,
          damage: lv(ctx, 3) * ctx.level,
          element: 'poison',
          status: [{ id: 'poison', power: lv(ctx, 1.5), stacks: 1, duration: 5 }],
        });
        ctx.fx('ember', e.x, e.y, { n: 6, c: P.venom });
      }
    },
  },
});
