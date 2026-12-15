import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

const STEP = 0.05;
const REST = 1;

/**
 * 휘모리 (cards.md §7). 쉬지 않고 쏘면 손이 점점 빨라진다: 쏘는 동안 1초마다 쏘는 속도 +5%, +40%까지(2장: +70%까지).
 * 8초 · 14초에 가득 찬다. 맞거나 1초 쉬면 처음부터다. 모으기 연장(활)은 누르고 있는 동안이 쏘는 동안이다.
 * 쏜 시간은 mem.t, 쉰 시간은 mem.idle. 보정('ramp')은 0.5초마다 값이 바뀌었을 때만 다시 건다.
 */
export default defineCard({
  id: 'hwimori',
  name: { ko: '휘모리' },
  desc: { ko: '쉬지 않고 쏘면 손이 점점 빨라진다.' },
  detail: [{ ko: '쏘는 동안 1초마다 쏘는 속도 +5%' }, { ko: '+40%까지. 2장: +70%까지' }, { ko: '맞거나 1초 쉬면 처음부터' }],
  suit: 'shock',
  rank: 'kkut',
  icon: { motif: 'thunderdrum', variant: 1, tint: P.violet },
  unlock: 'ach.seoreungogae',
  hooks: {
    onNodeEnter(ctx) {
      ctx.setMods('ramp', []);
    },
    onTick(ctx) {
      const m = ctx.mem as { t?: number; idle?: number; on?: number };
      if (ctx.player.input.fire) {
        m.t = (m.t ?? 0) + ctx.dt;
        m.idle = 0;
      } else {
        m.idle = (m.idle ?? 0) + ctx.dt;
        if (m.idle >= REST) m.t = 0;
      }
      if (!ctx.every('r', 0.5)) return;
      const cap = ctx.level >= 2 ? 0.7 : 0.4;
      const v = Math.min(cap, STEP * Math.floor(m.t ?? 0));
      if (v === (m.on ?? 0)) return;
      m.on = v;
      ctx.setMods('ramp', v > 0 ? [{ stat: 'fireRate', pct: v }] : []);
    },
    onHurt(ctx) {
      const m = ctx.mem as { t?: number; on?: number };
      m.t = 0;
      m.on = 0;
      ctx.setMods('ramp', []);
    },
  },
});
