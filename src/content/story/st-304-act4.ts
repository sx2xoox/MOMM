import { defineStory } from '@/sim/registry';

/** 사경에 처음 들어설 때. 족보는 닭의 서열을 적은 것이다. 사건 jokbo 와 이어진다. */
export default defineStory({
  id: 'st.304.act4',
  when: 'act:4',
  lines: [
    { ko: '사경. 굴을 나오니 흰 숲이다.' },
    { ko: '안개가 깃털 같다. 깃털일 수도 있다.' },
    { ko: '이 숲의 닭들은 족보가 있다. 족보가 길수록 말이 길다.' },
  ],
});
