import { defineMutator } from '@/sim/registry';

/** 알곡만. 잔챙이(tier 'fodder')는 낟알을 떨구지 않고 다른 급은 ×1.3(noFodderXp). 큰 닭과 대장을 쫓아야 단계가 오른다. */
export default defineMutator({
  id: 'algokman',
  kind: 'whim',
  name: { ko: '알곡만' },
  desc: { ko: '잔챙이는 낟알을 떨구지 않는다.' },
  detail: [{ ko: '잔챙이의 낟알 0 · 다른 닭의 낟알 +30%' }, { ko: '깃털 +15%' }],
  bounty: 0.15,
  unlock: 'ach.byeondeok',
  apply(mods) {
    mods.flags.noFodderXp = true;
  },
});
