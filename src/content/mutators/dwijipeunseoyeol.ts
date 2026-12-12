import { defineMutator } from '@/sim/registry';

/**
 * 뒤집힌 서열. 무리를 짤 때 급이 낮은 닭이 앞에, 같은 급이면 최대 체력이 낮은 닭이 앞에 선다(lowestLeads).
 * 물려받기는 서열을 그대로 따르니, 대장이 쓰러질수록 큰 닭이 체력 ×1.5 와 수식어를 얹고 선다.
 */
export default defineMutator({
  id: 'dwijipeunseoyeol',
  kind: 'whim',
  name: { ko: '뒤집힌 서열' },
  desc: { ko: '무리에서 가장 약한 닭이 대장이다.' },
  detail: [{ ko: '물려받을수록 더 큰 닭이 대장이 된다' }, { ko: '깃털 +5%' }],
  bounty: 0.05,
  unlock: 'ach.gipi10',
  apply(mods) {
    mods.flags.lowestLeads = true;
  },
});
