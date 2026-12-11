import { P } from '@/render/palette';
import { defineSet } from '@/sim/registry';

/**
 * 팔땡 (cards.md §13). 달 3장이면 선다. 재주 재사용 가속 +10%, 범위 +10%. 팔월은 공산, 달의 달이다.
 * 서는 순간에는 달빛 고리와 불티, 도장 소리로 알린다.
 */
export default defineSet({
  id: 'palttaeng',
  name: { ko: '팔땡' },
  desc: { ko: '재주가 빨리 돌고 범위가 넓어진다.' },
  detail: [{ ko: '재주 재사용 가속 +10%, 범위 +10%' }],
  need: { suit: 'moon', count: 3 },
  mods: [
    { stat: 'skillHaste', add: 0.1 },
    { stat: 'area', pct: 0.1 },
  ],
  hooks: {
    onAcquire(ctx) {
      const { x, y } = ctx.player;
      ctx.fx('ring', x, y, { s: 120, c: P.moon });
      ctx.fx('spark', x, y, { n: 10, s: 1.2, c: P.moon });
      ctx.fx('sfx', x, y, { str: 'ui_stamp' });
    },
  },
});
