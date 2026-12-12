import { defineStory } from '@/sim/registry';

/** 초경에 처음 들어설 때. 서열을 한 줄로 일러 주고, 줄의 끝(오경 토막)을 미리 걸어 둔다. */
export default defineStory({
  id: 'st.301.act1',
  when: 'act:1',
  lines: [
    { ko: '초경. 닭은 어디서나 줄을 선다. 맨 앞이 대장이다.' },
    { ko: '그 줄이 동쪽 끝까지 이어진다는 말이 있다.' },
  ],
});
