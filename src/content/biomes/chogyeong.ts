import { P } from '@/render/palette';
import { defineBiome } from '@/sim/registry';

/**
 * 초경 — 닭장 마을. 두 규칙(서열, 울음)을 가르치는 곳이다.
 * 첫 길목은 암탉 하나와 병아리 떼뿐이라, 암탉을 쏘면 병아리가 흩어지는 것을 누구나 한 번은 본다.
 * props 의 density 는 싸움터 넓이 백만 제곱 단위당 개수다.
 */
export default defineBiome({
  id: 'chogyeong',
  act: 1,
  name: { ko: '초경' },
  place: { ko: '닭장 마을' },
  ground: 'yard',
  ambient: { night: P.night, fog: P.indigo, light: P.dawn },
  props: [
    { prop: 'jangdok', density: 3 },
    { prop: 'jipdeomi', density: 2.4 },
    { prop: 'ultari', density: 2.6 },
  ],
  spawns: [
    { enemy: 'byeongari', cost: 1, weight: 10, role: 'minion' },
    { enemy: 'amtak', cost: 3, weight: 6 },
    { enemy: 'moijumeoni', cost: 3, weight: 4, nodes: [1, 99] },
    { enemy: 'jangdak', cost: 4, weight: 3, nodes: [2, 99] },
    { enemy: 'ureumdak', cost: 3, weight: 2, nodes: [2, 99], role: 'minion' },
  ],
  elites: ['ijang'],
  bosses: ['saebyeokjabi'],
  arena: { w: [1500, 1900], h: [1050, 1300] },
  jangdan: 0,
});
