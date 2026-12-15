import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 서 있다고 치는 시간(초). 그 사이는 보정이 없다 */
const STILL = 0.4;
const MOVING = [0.25, 0.4];
const STANDING = -0.25;

/**
 * 역마살 (cards.md §11). 움직이는 동안(걷거나 회피 중) 피해 +25%(2장 +40%), 0.4초 넘게 서 있으면 −25%.
 * 보정은 상태가 바뀔 때만 다시 건다. 서서 모아 쏘는 연장에는 독이라 각성 열쇠로 쓰지 않는다.
 */
export default defineCard({
  id: 'yeongmasal',
  name: { ko: '역마살' },
  desc: { ko: '움직이면 세고 멈추면 약하다.' },
  detail: [{ ko: '움직이는 동안 피해 +25%' }, { ko: '0.4초 넘게 서 있으면 피해 -25%' }, { ko: '2장: +40%' }],
  suit: 'wind',
  rank: 'kkut',
  icon: { motif: 'trail', variant: 0, tint: P.jade },
  unlock: 'ach.yeokma',
  hooks: {
    onTick(ctx) {
      const pl = ctx.player;
      const m = ctx.mem as { still?: number; v?: number };
      const moving = Math.hypot(pl.input.mx, pl.input.my) > 0.1 || pl.dashT > 0;
      m.still = moving ? 0 : (m.still ?? 0) + ctx.dt;
      const v = moving ? (MOVING[Math.min(ctx.level, MOVING.length) - 1] ?? 0) : m.still > STILL ? STANDING : 0;
      if (m.v === v) return;
      m.v = v;
      ctx.setMods('ym', v === 0 ? [] : [{ stat: 'damage', pct: v }]);
    },
  },
});
