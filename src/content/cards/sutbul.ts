import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 숯불. 스탯만 올리는 패의 기본형. */
export default defineCard({
  id: 'sutbul',
  name: { ko: '숯불' },
  desc: { ko: '불 기운으로 주는 피해가 는다.' },
  detail: [{ ko: '불 피해 +12%, 겹칠 때마다 +12%' }],
  suit: 'fire',
  rank: 'tti',
  icon: { motif: 'brazier', tint: P.wisp },
  mods: (stacks) => [{ stat: 'dmgFire', pct: 0.12 * stacks }],
});
