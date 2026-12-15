import { defineStory } from '@/sim/registry';

/** 50번째 새벽. 진 판이 50번째로 끝날 때 나온다. */
export default defineStory({
  id: 'st.507.dawn50',
  when: 'dawn:50',
  lines: [
    { ko: '쉰 번째 새벽.' },
    { ko: '해는 쉰 번 떴고 밤은 쉰 번 왔다.' },
    { ko: '둘 다 지친 기색이 없다. 지친 쪽은 이야기꾼뿐이다.' },
  ],
});
