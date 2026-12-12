import { defineStory } from '@/sim/registry';

/** 3번째 지킨 밤. 이긴 판이 3번째로 끝날 때 나온다. 누가 먼저 시작했는지 물어볼 길이 없다. 고리를 다르게 말한 것. */
export default defineStory({
  id: 'st.603.win3',
  when: 'win:3',
  lines: [
    { ko: '세 번째다. 새 첫닭도 자정에 운다.' },
    { ko: '왜 우느냐고 물으니 앞의 닭이 그랬다고 한다.' },
    { ko: '앞의 닭도 같은 대답을 했었다.' },
    { ko: '맨 처음 닭에게 물어볼 길은 없다.' },
  ],
});
