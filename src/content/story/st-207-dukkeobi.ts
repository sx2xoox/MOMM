import { defineStory } from '@/sim/registry';

/** 두꺼비를 처음 골랐을 때. 나선 까닭: 목청 자존심. 셋째 줄이 속내다. */
export default defineStory({
  id: 'st.207.dukkeobi',
  when: 'char:dukkeobi',
  lines: [
    { ko: '두꺼비는 밤에 운다. 목청에는 자신이 있다.' },
    { ko: '요즘은 제 울음이 닭 울음에 묻힌다.' },
    { ko: '우는 것끼리 가릴 일이 있다며 나섰다.' },
  ],
});
