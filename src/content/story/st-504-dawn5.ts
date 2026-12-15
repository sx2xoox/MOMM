import { defineStory } from '@/sim/registry';

/** 5번째 새벽. 진 판이 5번째로 끝날 때 나온다. 밤눈과 살림을 가리킨다. */
export default defineStory({
  id: 'st.504.dawn5',
  when: 'dawn:5',
  lines: [
    { ko: '다섯 번 밝았다.' },
    { ko: '진 것치고는 굴에 깃털이 제법 쌓였다.' },
    { ko: '밤눈도 조금 밝아졌다. 어둠은 볼수록 보인다.' },
  ],
});
