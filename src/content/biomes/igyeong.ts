import { mix, P } from '@/render/palette';
import { defineBiome } from '@/sim/registry';

/**
 * 이경 — 통닭 골목. 간판이 꺼진 뒤의 튀김 골목이다. 한 번 튀겨졌던 닭들이 자정의 울음에 일어났다.
 * 옆으로 긴 골목에 포장마차가 큰 벽 노릇을 해서 길이 갈린다. 기름통은 닭 무리 한가운데서 터뜨리라고 둔 것이다.
 * 등롱과 화로가 비추는 기름빛 밤이라 바탕에 양념빛(glaze)이 배어 있다.
 *
 * 무리: 닭대가리 + 알바(대장부터) / 닭대가리 + 통닭(통닭부터). 닭대가리는 대개 대장이고 가끔 졸개로 섞인다.
 * 앞 경의 장닭 · 모이주머니 · 싸움닭이 조금 섞인다(배율이 올라 있으니 같은 닭이 아니다).
 * nodes 의 끝 99 는 "그 경 끝까지"다(우두머리 길목의 호위 무리도 이 표에서 짠다). 모이주머니만 길목 3 에서 끝난다.
 */
export default defineBiome({
  id: 'igyeong',
  act: 2,
  name: { ko: '이경' },
  place: { ko: '통닭 골목' },
  line: { ko: '간판은 꺼졌고 기름은 아직 끓는다.' },
  ground: 'alley',
  ambient: {
    night: mix(P.night, P.glaze, 0.1),
    fog: mix(P.indigo, P.glaze, 0.3),
    light: mix(P.paperLit, P.persimmon, 0.18),
  },
  props: [
    { prop: 'pojangmacha', density: 0.9 },
    { prop: 'deungrong', density: 1.6 },
    { prop: 'gireumtong', density: 1.4 },
    { prop: 'hwaro', density: 0.6 },
    { prop: 'jangdok', density: 0.8 },
    { prop: 'sure', density: 0.5 },
  ],
  spawns: [
    { enemy: 'hogaekkun', cost: 4, weight: 2, nodes: [1, 99] },
    { enemy: 'dakbal', cost: 1, weight: 10, role: 'minion' },
    { enemy: 'tongdak', cost: 3, weight: 6, role: 'minion' },
    { enemy: 'dakdaegari', cost: 3, weight: 5, role: 'leader' },
    { enemy: 'dakdaegari', cost: 3, weight: 1, nodes: [2, 99], role: 'minion' },
    { enemy: 'alba', cost: 3, weight: 5, nodes: [1, 99], role: 'minion' },
    { enemy: 'yangnyeom', cost: 3, weight: 3, nodes: [2, 99] },
    { enemy: 'buldak', cost: 2, weight: 3, nodes: [2, 99], role: 'minion' },
    { enemy: 'huraideu', cost: 7, weight: 2, nodes: [3, 99] },
    { enemy: 'jangdak', cost: 4, weight: 2, role: 'leader' },
    { enemy: 'moijumeoni', cost: 3, weight: 1, nodes: [0, 3], role: 'minion' },
    { enemy: 'ssaumdak', cost: 3, weight: 1, nodes: [3, 99], role: 'minion' },
  ],
  elites: ['jubangjang', 'jeongigui'],
  bosses: ['banban', 'gamasot'],
  arena: { w: [2200, 2600], h: [1200, 1350] },
  jangdan: 1,
});
