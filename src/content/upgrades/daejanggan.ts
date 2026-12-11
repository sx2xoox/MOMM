import { defineMetaUpgrade } from '@/sim/registry';

/** 대장간. 특전 startWeapon: 시작 연장이 2단계로 선다. 칸 3 은 비워 두고 4 에 선다. */
export default defineMetaUpgrade({
  id: 'daejanggan',
  name: { ko: '대장간' },
  desc: { ko: '연장을 벼려서 나간다.' },
  detail: [{ ko: '시작 연장 1단계 → 2단계' }],
  icon: { motif: 'ember' },
  maxRank: 1,
  cost: () => 4000,
  currency: 'feathers',
  perk: 'startWeapon',
  requires: { id: 'botjim', rank: 1 },
  at: [4, 4],
});
