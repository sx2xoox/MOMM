import { P } from '@/render/palette';
import { defineBiome } from '@/sim/registry';

/**
 * 초경 — 닭장 마을. 밤의 첫머리다. 두 규칙(서열, 울음)을 가르치는 곳이라 트인 마당에 작은 소품만 둔다.
 * 첫 길목(0)은 암탉이 이끄는 병아리 떼뿐이다: 대장을 쏘면 무리가 흩어지는 것을 누구나 한 번은 본다.
 * 모이통은 "부술 만한 것"을 가르친다. 달빛이 밝아 탄이 잘 보인다.
 *
 * props 의 density 는 싸움터 넓이 백만 제곱 단위당 개수다.
 * spawns 의 첫 울음 가진 닭(울음닭)이 울음 끊기 길목의 닭이라 맨 위에 둔다.
 * nodes 의 끝 99 는 "그 경 끝까지"다: 우두머리 길목(7·8열)의 호위 무리도 이 표에서 짠다.
 */
export default defineBiome({
  id: 'chogyeong',
  act: 1,
  name: { ko: '초경' },
  place: { ko: '닭장 마을' },
  line: { ko: '개도 자는 시간이다. 닭만 안 잔다.' },
  ground: 'yard',
  ambient: { night: P.night, fog: P.indigo, light: P.moon },
  props: [
    { prop: 'ultari', density: 2.2 },
    { prop: 'jipdeomi', density: 1.5 },
    { prop: 'jangdok', density: 1.5 },
    { prop: 'moitong', density: 0.6 },
    { prop: 'sure', density: 0.4 },
    { prop: 'hwaetdae', density: 0.6 },
    { prop: 'geuruteogi', density: 0.5 },
  ],
  spawns: [
    { enemy: 'ureumdak', cost: 3, weight: 2, nodes: [1, 99] },
    { enemy: 'byeongari', cost: 1, weight: 10, role: 'minion' },
    { enemy: 'amtak', cost: 3, weight: 6 },
    { enemy: 'jangdak', cost: 4, weight: 4, nodes: [1, 99] },
    { enemy: 'moijumeoni', cost: 3, weight: 4, nodes: [1, 99], role: 'minion' },
    { enemy: 'tojongdak', cost: 2, weight: 3, nodes: [2, 99], role: 'minion' },
    { enemy: 'ssaumdak', cost: 3, weight: 3, nodes: [3, 99], role: 'minion' },
    { enemy: 'ssiamtak', cost: 7, weight: 2, nodes: [3, 99], role: 'leader' },
  ],
  elites: ['ijang', 'oebari'],
  bosses: ['saebyeokjabi', 'alhalmeom'],
  arena: { w: [1800, 2200], h: [1200, 1400] },
  jangdan: 0,
});
