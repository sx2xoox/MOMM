import { defineStory } from '@/sim/registry';

/** 족제비를 처음 골랐을 때. 나선 까닭: 일할 시간이 모자란다. 셋째 줄이 속내다. */
export default defineStory({
  id: 'st.201.jokjebi',
  when: 'char:jokjebi',
  lines: [
    { ko: '족제비는 닭장 세 곳을 돌며 알을 거둔다.' },
    { ko: '밤이 짧아져 요즘은 두 곳밖에 못 돈다.' },
    { ko: '나선 까닭은 그것이다. 밤 걱정은 가는 길에 생각해 냈다.' },
  ],
});
