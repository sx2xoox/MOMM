import { defineSet } from '@/sim/registry';
import { hasStatus } from '../_lib/common';
import { stood } from './_stood';

const NAME = { ko: '흔들기' };
/** 화상 걸린 닭이 받는 피해 배율 */
const MUL = 1.12;

/**
 * 흔들기 (cards.md §13). 불 3장. 화상 걸린 닭에게 들어가는 피해가 12% 는다.
 * 화투에서 같은 달 석 장을 흔들면 판돈이 곱이 된다. 불 석 장도 같다.
 */
export default defineSet({
  id: 'heundeulgi',
  name: NAME,
  desc: { ko: '불타는 닭이 더 아프게 맞는다.' },
  detail: [{ ko: '화상 걸린 닭에게 피해 +12%' }],
  need: { suit: 'fire', count: 3 },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx, NAME.ko, 'fire', false);
    },
    modifyHit(_ctx, spec, target) {
      if (hasStatus(target, 'burn')) spec.damage *= MUL;
    },
  },
});
