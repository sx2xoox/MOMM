import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { lv, mark, markAt, marks } from './_lib';

/** 살아 있는 구름의 수 */
const MAX = 10;
/** 새 구름 자리에서 이 안에 구름이 있으면 깔지 않는다 */
const GAP = 40;

/**
 * 썩은 달걀 (cards.md §8). 중독된 채 쓰러진 닭 자리에 독 구름이 4초 남는다.
 * 0.5초마다 독 피해 2와 중독 한 겹. 반지름 70 · 85 · 100. 구름 위에 구름을 겹쳐 깔지 않는다.
 * 살아 있는 구름의 수와 자리는 mark · marks · markAt 으로 센다(반지름 · 끝나는 시각은 엔진이 스탯을 곱한 값).
 */
export default defineCard({
  id: 'sseogeundalgyal',
  name: { ko: '썩은 달걀' },
  desc: { ko: '중독된 닭이 쓰러지면 독 구름이 남는다.' },
  detail: [{ ko: '구름은 4초. 안의 닭은 계속 중독된다' }, { ko: '0.5초마다 중독 +1겹' }, { ko: '장마다 구름이 넓어진다' }],
  suit: 'poison',
  rank: 'tti',
  icon: { motif: 'crackedegg', variant: 0, tint: P.venom },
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
