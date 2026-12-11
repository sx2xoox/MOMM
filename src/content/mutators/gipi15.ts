import { defineMutator } from '@/sim/registry';

/** 깊이 15 · 첫닭 흉내. 셋째 굵은 규칙. 25초 동안 울지 않은 우두머리가 무늬 뒤에 BOSS_CROW 로 운다(첫닭 · 어미 빼고). */
export default defineMutator({
  id: 'gipi15',
  kind: 'depth',
  depth: 15,
  name: { ko: '첫닭 흉내' },
  desc: { ko: '우두머리가 무늬 사이에 운다.' },
  detail: [{ ko: '25초에 한 번 3초를 모아 둘레 380에 피해 16' }, { ko: '끊으면 우두머리가 비틀거린다' }],
  apply(mods) {
    mods.flags.bossCrows = true;
  },
});
