import { defineMutator } from '@/sim/registry';

/**
 * 한 우물. 재주 칸이 4 → 1 이고(사랑방이 있으면 2), 재주의 cast 가 0.3초 뒤 한 번 더 나간다(skillEcho).
 * 메아리는 재사용을 다시 돌리지 않는다. cast 없이 늘 도는 재주를 쥐면 엔진이 대신 재주 피해 +60% 를 단다.
 */
export default defineMutator({
  id: 'hanumul',
  kind: 'whim',
  name: { ko: '한 우물' },
  desc: { ko: '재주 칸이 하나뿐이다. 그 재주는 두 번 나간다.' },
  detail: [{ ko: '재주 칸 -3. 쓰면 0.3초 뒤 한 번 더 쓴다' }, { ko: '늘 도는 재주는 대신 재주 피해 +60%' }, { ko: '깃털 +15%' }],
  bounty: 0.15,
  unlock: 'ach.bamjigi',
  apply(mods) {
    mods.playerMods.push({ stat: 'skillSlots', add: -3 });
    mods.flags.skillEcho = true;
  },
});
