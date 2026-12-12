import { defineMutator } from '@/sim/registry';

/**
 * 엎어 둔 패. 단계 올림 · 보상의 패가 피 → 띠, 띠 → 열끗으로 한 급 올라 뒷면(기운 색과 급)으로 깔린다(blindCards).
 * 열끗 · 광은 그대로이고, 장의 패는 엎지 않는다. 피가 고르기에서 사라지는 값을 치르니 너그러운 쪽에 둔다.
 */
export default defineMutator({
  id: 'eopeunpae',
  kind: 'whim',
  name: { ko: '엎어 둔 패' },
  desc: { ko: '패를 엎어 놓고 고른다. 대신 급이 높다.' },
  detail: [{ ko: '기운 색만 보이고 이름은 가린다. 장은 그대로' }, { ko: '피는 띠로, 띠는 열끗으로 오른다. 열끗 · 광은 그대로' }, { ko: '깃털 -10%' }],
  bounty: -0.1,
  unlock: 'ach.bamjigi',
  apply(mods) {
    mods.flags.blindCards = true;
  },
});
