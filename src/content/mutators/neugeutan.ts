import { defineMutator } from '@/sim/registry';

/** 느긋한 밤. 닭의 걸음 ×0.85, 울음 빠르기 ×0.75. 너그러운 변덕이라 깃털을 덜 받는다. */
export default defineMutator({
  id: 'neugeutan',
  kind: 'whim',
  name: { ko: '느긋한 밤' },
  desc: { ko: '닭이 느긋하다.' },
  detail: [{ ko: '닭의 걸음 -15% · 울음 빠르기 -25%' }, { ko: '깃털 -30%' }],
  bounty: -0.3,
  unlock: 'ach.bamjigi',
  apply(mods) {
    mods.enemySpeed *= 0.85;
    mods.crowSpeed *= 0.75;
  },
});
