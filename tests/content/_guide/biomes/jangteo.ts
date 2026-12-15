import { P } from '@/render/palette';
import { defineBiome } from '@/sim/registry';

/**
 * 장터. 파장한 장마당. 이경에 하나 더 둔 무대다: 같은 경의 무대가 여럿이면 판마다 하나를 고른다.
 * props 의 density 는 싸움터 넓이 백만 제곱 단위당 개수다. elites 가 비면 이 경에는 사냥 길목이 없다.
 */
export default defineBiome({
  id: 'guide-jangteo',
  act: 2,
  name: { ko: '장터' },
  place: { ko: '파장한 장마당' },
  ground: 'alley',
  ambient: { night: P.night, fog: P.indigo, light: P.dawn },
  props: [{ prop: 'guide-jangjakdeomi', density: 3 }],
  spawns: [{ enemy: 'guide-bangadak', cost: 3, weight: 1 }],
  elites: [],
  bosses: ['guide-kkokkodaegam'],
  arena: { w: [1400, 1700], h: [1000, 1200] },
  jangdan: 1,
});
