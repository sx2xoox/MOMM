import { defineMutator } from '@/sim/registry';

/** 깊이 11 · 무거운 발. 밤손님 전원의 회피 재충전 배율(dashCooldown, 클수록 더디다)에 +40%. */
export default defineMutator({
  id: 'gipi11',
  kind: 'depth',
  depth: 11,
  name: { ko: '무거운 발' },
  desc: { ko: '회피가 더디게 찬다.' },
  detail: [{ ko: '회피 재충전 시간 +40%' }],
  apply(mods) {
    mods.playerMods.push({ stat: 'dashCooldown', pct: 0.4 });
  },
});
