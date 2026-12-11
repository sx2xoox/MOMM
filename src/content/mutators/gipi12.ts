import { defineMutator } from '@/sim/registry';

/** 깊이 12 · 새벽 그을음. 다 운 자리에 닭의 장판(DAWN_LINGER: 우두머리는 둘레 160, 피해 없는 전조 뒤)이 5초 남는다. */
export default defineMutator({
  id: 'gipi12',
  kind: 'depth',
  depth: 12,
  name: { ko: '새벽 그을음' },
  desc: { ko: '다 운 자리에 새벽빛이 눌어붙는다.' },
  detail: [{ ko: '울음이 끝난 자리에 둘레 110 불길이 5초' }, { ko: '초당 피해 12' }],
  apply(mods) {
    mods.flags.dawnLingers = true;
  },
});
