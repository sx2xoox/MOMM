import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { lv, mark, markAt, marks } from '@/content/cards/_lib';

const MAX = 10;
const GAP = 40;

/**
 * 썩은 달걀 (docs/plan/cards.md). 중독된 닭이 쓰러진 자리에 독 구름을 남긴다. 공기놀이 비기의 열쇠.
 * 살아 있는 구름의 수와 자리는 mark · marks · markAt 으로 센다(반지름 · 끝나는 시각은 엔진이 스탯을 곱한 값).
 */
export default defineCard({
  id: 'verify-sseogeundalgyal',
  name: { ko: '썩은 달걀' },
  desc: { ko: '중독된 닭이 쓰러지면 독 구름이 남는다.' },
  detail: [{ ko: '구름은 4초. 안의 닭은 계속 중독된다' }, { ko: '0.5초마다 중독 +1겹' }, { ko: '장마다 구름이 넓어진다' }],
  suit: 'poison',
  rank: 'tti',
  icon: { motif: 'crackedegg', tint: P.venom },
  hooks: {
    onKill(ctx, ev) {
      if (!ev.statuses.includes('poison')) return;
      if (marks(ctx, 'z').length >= MAX || markAt(ctx, 'z', ev.x, ev.y, GAP) !== null) return;
      const z = ctx.zone({
        x: ev.x,
        y: ev.y,
        shape: { kind: 'circle', r: 55 + 15 * ctx.level },
        visual: 'poison',
        color: P.venom,
        duration: 4,
        tick: 0.5,
        damage: lv(ctx, 2),
        element: 'poison',
        status: [{ id: 'poison', power: lv(ctx, 1.2), stacks: 1, duration: 5 }],
      });
      mark(ctx, 'z', z);
    },
  },
});
