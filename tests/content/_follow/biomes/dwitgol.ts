import { P } from '@/render/palette';
import { defineBiome } from '@/sim/registry';

/** 뒷골. 시험 세상의 무대. 이 폴더의 닭과 우두머리만 나온다. */
export default defineBiome({
  id: 'follow-dwitgol',
  act: 1,
  name: { ko: '뒷골' },
  place: { ko: '닭장 뒤 텃밭' },
  ground: 'yard',
  ambient: { night: P.night, fog: P.indigo, light: P.dawn },
  props: [],
  spawns: [
    { enemy: 'follow-ssiamtak', cost: 3, weight: 2 },
    { enemy: 'follow-mokcheongdak', cost: 3, weight: 1 },
    { enemy: 'follow-sotttukkeongdak', cost: 7, weight: 1, nodes: [2, 8] },
    { enemy: 'follow-byeongari', cost: 1, weight: 3, role: 'minion' },
  ],
  elites: [],
  bosses: ['follow-hwaejanggun'],
  arena: { w: [1400, 1600], h: [1000, 1100] },
  jangdan: 0,
});
