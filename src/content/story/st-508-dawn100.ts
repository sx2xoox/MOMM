import { defineStory } from '@/sim/registry';

/** 100번째 새벽. 진 판이 100번째로 끝날 때 나온다. 마지막 새벽 토막. 이 뒤로는 결과 화면의 한 줄만 나온다. */
export default defineStory({
  id: 'st.508.dawn100',
  when: 'dawn:100',
  lines: [
    { ko: '백 번 밝았다.' },
    { ko: '백 번 밝았다는 것은 백 번 어두워졌다는 말이다.' },
    { ko: '닭이 이긴 날에도 밤은 왔다.' },
    { ko: '이야기꾼은 이제 세는 일을 그만둔다.' },
  ],
});
