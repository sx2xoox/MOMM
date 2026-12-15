import { defineSet } from '@/sim/registry';
import { stood } from './_stood';

const NAME = { ko: '밑장 빼기' };

/**
 * 밑장 빼기 (cards.md §13). 그림자 3장이면 선다. 회피 횟수 +1.
 * 늘어난 칸은 엔진이 최대치를 다시 셈한 뒤 회피의 재사용 시계로 채운다.
 */
export default defineSet({
  id: 'mitjangppaegi',
  name: NAME,
  desc: { ko: '회피를 한 번 더 쓸 수 있다.' },
  detail: [{ ko: '회피 횟수 +1' }],
  need: { suit: 'shadow', count: 3 },
  mods: [{ stat: 'dashCharges', add: 1 }],
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx, NAME.ko, 'shadow', false);
    },
  },
});
