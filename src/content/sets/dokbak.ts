import { defineSet } from '@/sim/registry';
import { stood } from './_stood';

const NAME = { ko: '독박' };
/** 중독 한 겹마다 받는 피해 */
const STEP = 0.02;

/**
 * 독박 (cards.md §13). 독 6장. 중독된 닭은 겹마다 2% 더 아프게 맞는다(20겹이면 +40%). 누가 건 중독이든 센다.
 * 중독 틱은 여기를 지나지 않는다(상태이상 틱은 훅을 타지 않는다). 독을 쌓는 손과 때리는 손이 따로 있어야 한다.
 */
export default defineSet({
  id: 'dokbak',
  name: NAME,
  desc: { ko: '중독이 깊은 닭일수록 더 아프게 맞는다.' },
  detail: [{ ko: '중독 한 겹마다 받는 피해 +2%' }, { ko: '20겹이면 +40%' }],
  need: { suit: 'poison', count: 6 },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx, NAME.ko, 'poison', true);
    },
    modifyHit(_ctx, spec, target) {
      const p = target.statuses.poison;
      if (p !== undefined && p.t > 0 && p.stacks > 0) spec.damage *= 1 + STEP * p.stacks;
    },
  },
});
