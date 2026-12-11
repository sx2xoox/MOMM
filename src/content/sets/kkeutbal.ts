import { P } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

const BASE = 0.04;
/** 운 1마다 더하는 치명타 확률 */
const PER_LUCK = 0.04;

interface Mem {
  v?: number;
}

/** 지금 운으로 치명타 보정을 다시 건다. 값이 같으면 건드리지 않는다 */
function apply(ctx: PlayerCtx): void {
  const v = BASE + PER_LUCK * Math.max(0, ctx.stat('luck'));
  const m = ctx.mem as Mem;
  if (m.v !== undefined && Math.abs(m.v - v) < 1e-9) return;
  m.v = v;
  ctx.setMods('kb', [{ stat: 'critChance', add: v }]);
}

/**
 * 끗발 (cards.md §13). 복 3장이면 선다. 치명타 확률 +4%, 운 1마다 +4%p 더.
 * 설 때 곧바로 걸고, 그 뒤로는 1초마다 운을 다시 읽어 바뀌었을 때만 고쳐 건다(까치 · 장땡 · 살림 · 밤손님의 운).
 */
export default defineSet({
  id: 'kkeutbal',
  name: { ko: '끗발' },
  desc: { ko: '운이 좋을수록 치명타가 자주 난다.' },
  detail: [{ ko: '치명타 확률 +4%' }, { ko: '운 1마다 +4% 더' }],
  need: { suit: 'luck', count: 3 },
  hooks: {
    onAcquire(ctx) {
      const { x, y } = ctx.player;
      ctx.fx('ring', x, y, { s: 120, c: P.gardenia });
      ctx.fx('spark', x, y, { n: 10, s: 1.2, c: P.gardenia });
      ctx.fx('sfx', x, y, { str: 'ui_stamp' });
      apply(ctx);
    },
    onTick(ctx) {
      if (ctx.every('l', 1)) apply(ctx);
    },
  },
});
