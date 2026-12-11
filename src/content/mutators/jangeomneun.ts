import { defineMutator } from '@/sim/registry';

/** 장 없는 밤. 지도의 장 길목이 쉼터가 되고, 엽전을 주우면 엽전 대신 낟알(값 × 2)이 든다(noShops). */
export default defineMutator({
  id: 'jangeomneun',
  kind: 'whim',
  name: { ko: '장 없는 밤' },
  desc: { ko: '장이 서지 않는다. 엽전은 낟알이 된다.' },
  detail: [{ ko: '장 길목 자리에 쉼터가 선다' }, { ko: '엽전 1을 주우면 낟알 2' }, { ko: '깃털 그대로' }],
  bounty: 0,
  unlock: 'ach.saebyeokeomneun',
  apply(mods) {
    mods.flags.noShops = true;
  },
});
