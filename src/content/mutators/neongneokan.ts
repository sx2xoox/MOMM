import { defineMutator } from '@/sim/registry';

/** 넉넉한 밤. 떨어지는 낟알 ×1.3, 줍는 엽전 ×1.3. 너그러운 변덕이라 깃털을 덜 받는다. */
export default defineMutator({
  id: 'neongneokan',
  kind: 'whim',
  name: { ko: '넉넉한 밤' },
  desc: { ko: '낟알과 엽전이 넉넉하다.' },
  detail: [{ ko: '낟알 +30% · 엽전 +30%' }, { ko: '깃털 -25%' }],
  bounty: -0.25,
  unlock: 'ach.bamjigi',
  apply(mods) {
    mods.xp *= 1.3;
    mods.coins *= 1.3;
  },
});
