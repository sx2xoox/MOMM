import { defineMutator } from '@/sim/registry';

/**
 * 묶인 발목. 회피 횟수를 -9 로 눌러 어느 밤손님 · 패를 들어도 0 이 되게 한다(0 이면 회피 단추가 듣지 않고 칸도 숨는다).
 * 대신 걸음 +10%, 피해를 흘릴 확률 +10%.
 */
export default defineMutator({
  id: 'mukkinbalmok',
  kind: 'whim',
  name: { ko: '묶인 발목' },
  desc: { ko: '회피를 못 한다. 대신 덜 맞는다.' },
  detail: [{ ko: '회피 횟수 0 · 걸음 +10%' }, { ko: '피해를 흘릴 확률 +10%' }, { ko: '깃털 +25%' }],
  bounty: 0.25,
  unlock: 'ach.gipi1',
  apply(mods) {
    mods.playerMods.push({ stat: 'dashCharges', add: -9 }, { stat: 'moveSpeed', pct: 0.1 }, { stat: 'evade', add: 0.1 });
  },
});
