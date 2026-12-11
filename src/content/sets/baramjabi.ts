import { P } from '@/render/palette';
import { defineSet } from '@/sim/registry';

/** 움직이는 동안 쏘는 속도 */
const RATE = 0.12;

interface Mem {
  on?: boolean;
}

/**
 * 바람잡이 (cards.md §13). 바람 3장이면 선다. 걷거나 회피하는 동안 쏘는 속도 +12%.
 * 보정은 움직임이 바뀔 때만 다시 건다. setMods 는 길목을 넘어 남으니, 길목의 첫 틱(mem 이 빈 때)에는 지금 상태로 다시 맞춘다.
 */
export default defineSet({
  id: 'baramjabi',
  name: { ko: '바람잡이' },
  desc: { ko: '움직이는 동안 연장을 더 빨리 쏜다.' },
  detail: [{ ko: '움직이는 동안 쏘는 속도 +12%' }],
  need: { suit: 'wind', count: 3 },
  hooks: {
    onAcquire(ctx) {
      const { x, y } = ctx.player;
      ctx.fx('ring', x, y, { s: 120, c: P.jade });
      ctx.fx('leaf', x, y, { n: 8, c: P.jade });
      ctx.fx('sfx', x, y, { str: 'ui_stamp' });
    },
    onTick(ctx) {
      const pl = ctx.player;
      const m = ctx.mem as Mem;
      const moving = Math.hypot(pl.input.mx, pl.input.my) > 0.1 || pl.dashT > 0;
      if (m.on === moving) return;
      m.on = moving;
      ctx.setMods('mv', moving ? [{ stat: 'fireRate', pct: RATE }] : []);
    },
  },
});
