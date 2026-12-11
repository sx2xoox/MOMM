import { defineStory } from '@/sim/registry';

/** 25번째 새벽. 진 판이 25번째로 끝날 때 나온다. */
export default defineStory({
  id: 'st.506.dawn25',
  when: 'dawn:25',
  lines: [
    { ko: '스물다섯 번 밝았다.' },
    { ko: '닭이 운 횟수와 밤손님이 나선 횟수가 같다.' },
    { ko: '어느 쪽이 더 질긴지는 아직 안 가려졌다.' },
  ],
});
