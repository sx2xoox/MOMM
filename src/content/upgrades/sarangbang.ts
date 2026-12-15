import { defineMetaUpgrade } from '@/sim/registry';

/** 사랑방 · 손 줄의 끝(황금알). 재주 칸 4 → 5 (skillSlots +1). 한 우물(재주 칸 -3)과 겹치면 2 칸이 된다. */
export default defineMetaUpgrade({
  id: 'sarangbang',
  name: { ko: '사랑방' },
  desc: { ko: '재주 하나를 더 들인다.' },
  detail: [{ ko: '재주 칸 4 → 5' }],
  icon: { motif: 'lantern' },
  maxRank: 1,
  cost: () => 150,
  currency: 'eggs',
  mods: (n) => [{ stat: 'skillSlots', add: n }],
  requires: { id: 'geulbang', rank: 1 },
  at: [7, 1],
});
