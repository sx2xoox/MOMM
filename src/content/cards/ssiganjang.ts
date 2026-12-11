import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 길목에서 1초마다 오르는 상태이상 세기 */
const STEP = 0.02;

/**
 * 씨간장 (cards.md §8). 길목에서 싸운 초마다 상태이상 세기 +2%. 1장 +60%(30초), 2장 +100%(50초)까지.
 * 길목에 들어서면 처음부터 다시 익는다. 이미 걸린 상태이상은 다시 걸릴 때 새 세기를 받는다.
 * 값이 바뀔 때만 보정을 다시 건다.
 */
export default defineCard({
  id: 'ssiganjang',
  name: { ko: '씨간장' },
  desc: { ko: '싸움이 길어질수록 상태이상이 진해진다.' },
  detail: [{ ko: '길목에서 1초마다 상태이상 세기 +2%' }, { ko: '+60%까지. 2장: +100%까지' }],
  suit: 'poison',
  rank: 'kkut',
  icon: { motif: 'moonjar', variant: 0, tint: P.venom },
  hooks: {
    onNodeEnter(ctx) {
      ctx.setMods('age', []);
    },
    onTick(ctx) {
      if (!ctx.every('t', 1)) return;
      const cap = ctx.level >= 2 ? 1 : 0.6;
      const pct = Math.min(cap, STEP * Math.floor(ctx.world.combat.time));
      const m = ctx.mem as { v?: number };
      if (m.v === pct) return;
      m.v = pct;
      ctx.setMods('age', pct > 0 ? [{ stat: 'statusPower', pct }] : []);
    },
  },
});
