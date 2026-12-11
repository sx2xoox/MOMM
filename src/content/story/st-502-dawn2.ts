import { defineStory } from '@/sim/registry';

/** 2번째 새벽. 진 판이 2번째로 끝날 때 나온다. 닭의 버릇(전조)을 읽으라는 귀띔. */
export default defineStory({
  id: 'st.502.dawn2',
  when: 'dawn:2',
  lines: [
    { ko: '또 밝았다.' },
    { ko: '닭은 어제 울던 자리에서 오늘도 울었다.' },
    { ko: '닭은 버릇을 안 바꾼다. 그 점은 써먹을 만하다.' },
  ],
});
