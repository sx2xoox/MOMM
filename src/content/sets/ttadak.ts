import { P } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import { roll } from '../cards/_lib';
import { stood } from './_stood';

const NAME = { ko: '따닥' };
const CHANCE = 0.25;
/** 한 번 더 들어가는 몫(치명타 피해의) */
const SHARE = 0.5;

/**
 * 따닥 (cards.md §13). 벼락 3장. 치명타가 나면 25% 로 그 피해의 절반이 한 번 더 들어간다(같은 기운, 스탯을 다시 타지 않는다).
 * 확률은 roll 로 굴려 쌍륙을 쥐면 44% 가 된다. 그 치명타에 쓰러진 닭에게는 나가지 않는다.
 */
export default defineSet({
  id: 'ttadak',
  name: NAME,
  desc: { ko: '치명타가 가끔 한 번 더 들어간다.' },
  detail: [{ ko: '25% 확률로 그 피해의 절반을 한 번 더' }],
  need: { suit: 'shock', count: 3 },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx, NAME.ko, 'shock', false);
    },
    onCrit(ctx, ev) {
      const e = ev.target;
      if (ev.killed || e.dead || !roll(ctx, CHANCE)) return;
      const x = ev.x;
      const y = ev.y;
      ctx.hit(e, { damage: ev.damage * SHARE, element: ev.element, raw: true });
      ctx.fx('spark', x, y, { c: P.violet });
    },
  },
});
