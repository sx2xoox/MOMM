import { P } from '@/render/palette';
import { defineSet } from '@/sim/registry';

/**
 * 밑장 빼기 (cards.md §13). 그림자 3장이면 선다. 회피 횟수 +1.
 * 늘어난 칸은 엔진이 최대치를 다시 셈한 뒤 회피의 재사용 시계로 채운다.
 * 서는 순간에는 그림자 색 고리와 먹물 튐, 도장 소리로 알린다.
 */
export default defineSet({
  id: 'mitjangppaegi',
  name: { ko: '밑장 빼기' },
  desc: { ko: '회피를 한 번 더 쓸 수 있다.' },
  detail: [{ ko: '회피 횟수 +1' }],
  need: { suit: 'shadow', count: 3 },
  mods: [{ stat: 'dashCharges', add: 1 }],
  hooks: {
    onAcquire(ctx) {
      const { x, y } = ctx.player;
      ctx.fx('ring', x, y, { s: 120, c: P.shade });
      ctx.fx('ink', x, y, { n: 8, s: 1.3, c: P.shade });
      ctx.fx('sfx', x, y, { str: 'ui_stamp' });
    },
  },
});
