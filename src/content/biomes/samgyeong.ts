import { mix, P } from '@/render/palette';
import { defineBiome } from '@/sim/registry';

/**
 * 삼경 — 알무덤. 골목 밑의 굴, 깨지 못한 알이 모인 곳이다. 알들은 깨지는 못하고 일어나기만 했다.
 * 가장 어두운 경이다. 위아래로 깊은 굴에 석순이 촘촘해서 혼불과 굴러오는 알을 막아 준다. 둥지는 밟고 지나갈 수 있다.
 * 빛은 달빛과 흰 알빛을 반씩 섞었다.
 *
 * 무리: 알지기 · 장닭 + 뼈닭(대장부터) / 아무 대장 + 후계란(알부터). 후계란은 rank 'heir' 라 졸개로 뽑히면
 * 대장 바로 아래(서열 1)에 서서, 대장이 쓰러지면 깨어나 관을 쓴다.
 * 앞 경의 장닭 · 닭대가리 · 모이주머니 · 통닭이 조금 섞인다.
 * nodes 의 끝 99 는 "그 경 끝까지"다(우두머리 길목의 호위 무리도 이 표에서 짠다).
 */
export default defineBiome({
  id: 'samgyeong',
  act: 3,
  name: { ko: '삼경' },
  place: { ko: '알무덤' },
  line: { ko: '식은 알이 쌓여 있다. 가끔 움직인다.' },
  ground: 'hatchery',
  ambient: {
    night: P.nightDeep,
    fog: mix(P.nightDeep, P.ash, 0.22),
    light: mix(P.moon, P.henWhite, 0.5),
    // 다섯 경 가운데 가장 어둡다(enemies.md §10): 빛 밖이 다른 경보다 한 치 더 가라앉는다
    depth: 0.54,
  },
  props: [
    { prop: 'seoksun', density: 2.4 },
    { prop: 'aldeomi', density: 1.5 },
    { prop: 'dungji', density: 1.2 },
    { prop: 'bawi', density: 0.9 },
  ],
  spawns: [
    { enemy: 'mineolgul', cost: 4, weight: 2, nodes: [1, 99] },
    { enemy: 'naldalgyal', cost: 1, weight: 10, role: 'minion' },
    { enemy: 'ppyeodak', cost: 3, weight: 6 },
    { enemy: 'goreunal', cost: 2, weight: 3, nodes: [1, 99], role: 'minion' },
    { enemy: 'ttangdak', cost: 3, weight: 3, nodes: [1, 99] },
    { enemy: 'hugyeran', cost: 4, weight: 2, nodes: [2, 99], role: 'minion', rank: 'heir' },
    { enemy: 'aljigi', cost: 7, weight: 2, nodes: [2, 99], role: 'leader' },
    { enemy: 'bansuk', cost: 6, weight: 2, nodes: [3, 99], role: 'minion' },
    { enemy: 'jangdak', cost: 4, weight: 3, role: 'leader' },
    { enemy: 'dakdaegari', cost: 3, weight: 2, role: 'leader' },
    { enemy: 'moijumeoni', cost: 3, weight: 2, role: 'minion' },
    { enemy: 'tongdak', cost: 3, weight: 1, nodes: [2, 99], role: 'minion' },
  ],
  elites: ['gambyeolsa', 'ssangnan'],
  bosses: ['dalgyalgwisin', 'mujeongran'],
  arena: { w: [1900, 2300], h: [1400, 1700] },
  jangdan: 3,
});
