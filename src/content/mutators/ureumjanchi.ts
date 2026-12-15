import { defineMutator } from '@/sim/registry';

/**
 * 울음 잔치. 울음이 차는 빠르기 ×1.4, 울음이 끊길 때마다(울던 닭이 쓰러질 때, 우두머리의 울음이 끊길 때)
 * 그 자리에 엽전 3 · 낟알 5 가 떨어진다(crowBounty). 콘텐츠는 주울 것을 떨굴 수 없어 엔진이 떨군다.
 */
export default defineMutator({
  id: 'ureumjanchi',
  kind: 'whim',
  name: { ko: '울음 잔치' },
  desc: { ko: '닭이 자주 운다. 끊으면 값을 쳐 준다.' },
  detail: [{ ko: '울음이 차는 빠르기 +40%' }, { ko: '끊을 때마다 엽전 3 · 낟알 5' }, { ko: '깃털 그대로' }],
  bounty: 0,
  unlock: 'ach.saebyeokdodun',
  apply(mods) {
    mods.crowSpeed *= 1.4;
    mods.flags.crowBounty = true;
  },
});
