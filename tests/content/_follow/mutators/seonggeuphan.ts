import { defineMutator } from '@/sim/registry';

/** 성급한 새벽. 켜면 닭의 울음이 빨리 차고 깃털을 더 받는다. */
export default defineMutator({
  id: 'follow-seonggeuphan',
  kind: 'whim',
  name: { ko: '성급한 새벽' },
  desc: { ko: '닭이 더 빨리 운다. 깃털을 더 받는다.' },
  detail: [{ ko: '울음이 차는 빠르기 +40%' }, { ko: '깃털 +20%' }],
  bounty: 0.2,
  apply(mods) {
    mods.crowSpeed *= 1.4;
  },
});
