import { defineSet } from '@/sim/registry';
import { stood } from './_ireum';

const NAME = { ko: '멍텅구리' };
const CARDS = ['gutpan', 'hwimori', 'yeotjangsu'];

/**
 * 멍텅구리 (cards.md §14). 굿판 · 휘모리 · 엿장수 맘대로(셋 다 잠긴 시끄러운 열끗). 재주 칸이 하나 늘어 다섯 개까지 든다.
 * 족보가 깨지면(패를 잃으면) 칸은 줄지만 이미 든 다섯째 재주는 그 판이 끝날 때까지 남는다. 새로 다섯째를 들지는 못한다
 * (엔진: 칸 수는 4 + skillSlots, 칸이 모자라도 든 재주를 떨구지 않고 새로 주지만 않는다).
 */
export default defineSet({
  id: 'meongteongguri',
  name: NAME,
  desc: { ko: '재주 칸이 하나 는다.' },
  detail: [{ ko: '재주를 다섯 개까지 든다' }],
  need: { cards: CARDS },
  mods: [{ stat: 'skillSlots', add: 1 }],
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx, NAME.ko, CARDS);
    },
  },
});
