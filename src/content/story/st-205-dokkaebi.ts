import { defineStory } from '@/sim/registry';

/** 도깨비를 처음 골랐을 때. 나선 까닭: 씨름 승부가 안 난다. 셋째 줄이 속내다. */
export default defineStory({
  id: 'st.205.dokkaebi',
  when: 'char:dokkaebi',
  lines: [
    { ko: '도깨비는 씨름을 하다가도 닭이 울면 가야 한다.' },
    { ko: '요즘은 첫 판도 못 끝낸다.' },
    { ko: '전적이 전부 비긴 판이다. 그게 분해서 나섰다.' },
  ],
});
