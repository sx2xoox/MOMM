import { defineStory } from '@/sim/registry';

/** 삵을 처음 골랐을 때. 나선 까닭: 묵은 앙갚음. 셋째 줄이 속내다. */
export default defineStory({
  id: 'st.204.sak',
  when: 'char:sak',
  lines: [
    { ko: '삵은 작년에 장닭에게 코를 쪼였다.' },
    { ko: '그 얘기를 아직도 한다. 굴에서는 다들 외웠다.' },
    { ko: '밤이 어쩌고는 핑계다. 그 장닭을 찾으러 간다.' },
  ],
});
