import { defineSet } from '@/sim/registry';
import { stood } from './_stood';

const NAME = { ko: '팔땡' };

/** 팔땡 (cards.md §13). 달 3장이면 선다. 재주 재사용 가속 +10%, 범위 +10%. 팔월은 공산, 달의 달이다. */
export default defineSet({
  id: 'palttaeng',
  name: NAME,
  desc: { ko: '재주가 빨리 돌고 범위가 넓어진다.' },
  detail: [{ ko: '재주 재사용 가속 +10%, 범위 +10%' }],
  need: { suit: 'moon', count: 3 },
  mods: [
    { stat: 'skillHaste', add: 0.1 },
    { stat: 'area', pct: 0.1 },
  ],
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx, NAME.ko, 'moon', false);
    },
  },
});
