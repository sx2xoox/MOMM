import { defineStory } from '@/sim/registry';

/** 너구리를 처음 골랐을 때. 나선 까닭: 본전 생각. 셋째 줄이 속내다. */
export default defineStory({
  id: 'st.206.neoguri',
  when: 'char:neoguri',
  lines: [
    { ko: '너구리는 닭장 뒤에 덫을 여섯 개 놓았다.' },
    { ko: '닭이 일찍 우는 바람에 거두러 갈 틈이 없다.' },
    { ko: '덫값이 아깝다고 했다. 까닭은 그게 전부다.' },
  ],
});
