import { defineStory } from '@/sim/registry';

/** 10번째 새벽. 진 판이 10번째로 끝날 때 나온다. */
export default defineStory({
  id: 'st.505.dawn10',
  when: 'dawn:10',
  lines: [
    { ko: '열 번째 새벽이다.' },
    { ko: '장터에서는 이 얘기를 또 그 얘기라고 부른다.' },
    { ko: '이야기꾼은 개의치 않는다. 값은 똑같이 받는다.' },
  ],
});
