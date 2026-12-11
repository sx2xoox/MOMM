import { defineMutator } from '@/sim/registry';

/** 깊이 10 · 우두머리 호위. 둘째 굵은 규칙. 연출가가 15초에 첫 무리, 그 뒤 30초마다 하나를 보낸다(어미 싸움 빼고). */
export default defineMutator({
  id: 'gipi10',
  kind: 'depth',
  depth: 10,
  name: { ko: '우두머리 호위' },
  desc: { ko: '우두머리 곁으로 무리가 모여든다.' },
  detail: [{ ko: '싸움 15초부터 30초마다 무리 하나' }, { ko: '대장닭을 세운 그 경의 무리다' }, { ko: '우두머리가 쓰러지면 흩어진다' }],
  apply(mods) {
    mods.flags.bossEscort = true;
  },
});
