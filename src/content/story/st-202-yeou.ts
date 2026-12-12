import { defineStory } from '@/sim/registry';

/** 여우를 처음 골랐을 때. 나선 까닭: 장 구경을 못 한다. 셋째 줄이 속내다. */
export default defineStory({
  id: 'st.202.yeou',
  when: 'char:yeou',
  lines: [
    { ko: '여우는 사람으로 둔갑해 장 구경 가는 재미로 산다.' },
    { ko: '닭이 울면 둔갑이 풀린다. 요즘은 자정에 꼬리가 나온다.' },
    { ko: '엿을 사 먹다 들킨 것이 이번 달만 세 번이다.' },
  ],
});
