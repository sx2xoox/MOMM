import { defineMutator } from '@/sim/registry';

/** 무거운 전대. 줍는 엽전 ×2, 가진 엽전 20마다 판의 보정 'purse' 로 걸음 -1%(-30% 까지, heavyPurse). */
export default defineMutator({
  id: 'mugeounjeondae',
  kind: 'whim',
  name: { ko: '무거운 전대' },
  desc: { ko: '엽전이 갑절로 붙는다. 그만큼 무겁다.' },
  detail: [{ ko: '엽전 ×2' }, { ko: '가진 엽전 20마다 걸음 -1%. -30%까지' }, { ko: '깃털 그대로' }],
  bounty: 0,
  unlock: 'ach.gipi10',
  apply(mods) {
    mods.coins *= 2;
    mods.flags.heavyPurse = true;
  },
});
