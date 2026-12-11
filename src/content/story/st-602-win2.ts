import { defineStory } from '@/sim/registry';

/** 2번째 지킨 밤. 이긴 판이 2번째로 끝날 때 나온다. 첫닭은 자리다. 서열 규칙의 가장 큰 판. */
export default defineStory({
  id: 'st.602.win2',
  when: 'win:2',
  lines: [
    { ko: '두 번째로 밤을 지켰다.' },
    { ko: '굴에 오니 소문이 먼저 와 있다.' },
    { ko: '둘째 가지의 닭이 첫닭 자리로 옮겨 앉았다고 한다.' },
    { ko: '첫닭은 쓰러져도 첫닭 자리는 안 쓰러진다.' },
  ],
});
