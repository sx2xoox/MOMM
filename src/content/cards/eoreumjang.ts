import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 얼음장 (cards.md §6). 서리 피해 배율만 올린다. */
export default defineCard({
  id: 'eoreumjang',
  name: { ko: '얼음장' },
  desc: { ko: '서리 피해가 는다.' },
  detail: [{ ko: '장마다 서리 피해 +10%' }],
  suit: 'frost',
  rank: 'pi',
  icon: { motif: 'thinice', variant: 0, tint: P.ice },
  mods: (n) => [{ stat: 'dmgFrost', pct: 0.1 * n }],
});
