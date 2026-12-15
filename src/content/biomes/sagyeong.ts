import { mix, P } from '@/render/palette';
import { defineBiome } from '@/sim/registry';

/**
 * 사경 — 계림. 굴을 나오면 흰 자작나무 숲이다. 족보 있는 닭들이 사는 곳이라 무리마다 위아래가 뚜렷하다.
 * 가장 넓은 싸움터에 가는 자작나무가 많아서 탄은 막히고 걸음은 덜 막힌다.
 * 안개가 옅은 색이라 흰 닭과 흰 깃이 묻힌다. 그래서 사경의 닭은 볏 · 눈 · 갓 같은 짙은 점을 하나씩 달고 있고,
 * 전조는 다른 경과 같은 색으로 뜬다. 검은 오골계는 오히려 어두운 데 숨는다.
 *
 * 무리: 양반닭 + 학동(대장부터, 그런데 호위가 막는다) / 양반닭 + 서자(서자부터) / 아무 대장 + 오골계.
 * 서자는 rank 'heir' 라 졸개로 뽑히면 대장 바로 아래에 서서, 대장이 쓰러지면 물려받아 탄막을 편다.
 * 앞 경의 싸움닭 · 장닭 · 토종닭 · 뼈닭이 조금 섞인다.
 * nodes 의 끝 99 는 "그 경 끝까지"다(우두머리 길목의 호위 무리도 이 표에서 짠다).
 */
export default defineBiome({
  id: 'sagyeong',
  act: 4,
  name: { ko: '사경' },
  place: { ko: '계림' },
  line: { ko: '나무도 희고 닭도 희다. 검은 닭은 더 안 보인다.' },
  ground: 'grove',
  ambient: {
    night: mix(P.night, P.indigoLit, 0.25),
    fog: mix(P.indigoLit, P.white, 0.45),
    light: P.white,
  },
  props: [
    { prop: 'jajak', density: 3.2 },
    { prop: 'ppuri', density: 0.9 },
    { prop: 'geuruteogi', density: 0.8 },
    { prop: 'bawi', density: 0.6 },
    { prop: 'jangseungdol', density: 0.4 },
    { prop: 'sotdae', density: 0.4 },
  ],
  spawns: [
    { enemy: 'hwaechigi', cost: 4, weight: 2, nodes: [1, 99] },
    { enemy: 'hakdong', cost: 1, weight: 10, role: 'minion' },
    { enemy: 'yangbandak', cost: 6, weight: 5, role: 'leader' },
    { enemy: 'ginkkori', cost: 3, weight: 5 },
    { enemy: 'seoja', cost: 4, weight: 3, nodes: [1, 99], role: 'minion', rank: 'heir' },
    { enemy: 'ogolgye', cost: 3, weight: 3, nodes: [1, 99], role: 'minion' },
    { enemy: 'baekbong', cost: 4, weight: 2, nodes: [2, 99] },
    { enemy: 'howi', cost: 7, weight: 2, nodes: [2, 99], role: 'minion' },
    { enemy: 'ssaumdak', cost: 3, weight: 3, role: 'minion' },
    { enemy: 'jangdak', cost: 4, weight: 2 },
    { enemy: 'tojongdak', cost: 2, weight: 2, role: 'minion' },
    { enemy: 'ppyeodak', cost: 3, weight: 1, nodes: [3, 99], role: 'minion' },
  ],
  elites: ['hunjang', 'geumgwejigi'],
  bosses: ['huindak', 'ogol'],
  arena: { w: [2200, 2600], h: [1400, 1700] },
  jangdan: 4,
});
