import { defineStory } from '@/sim/registry';

/** 3번째 새벽. 진 판이 3번째로 끝날 때 나온다. */
export default defineStory({
  id: 'st.503.dawn3',
  when: 'dawn:3',
  lines: [
    { ko: '세 번째 새벽이다.' },
    { ko: '이쯤 되면 닭 쪽에서도 얼굴을 안다.' },
    { ko: '인사는 하지 않는다.' },
  ],
});
