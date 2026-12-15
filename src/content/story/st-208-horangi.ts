import { defineStory } from '@/sim/registry';

/** 호랑이를 처음 골랐을 때. 나선 까닭: 담배를 끝까지 못 피운다. 셋째 줄이 속내다. */
export default defineStory({
  id: 'st.208.horangi',
  when: 'char:horangi',
  lines: [
    { ko: '호랑이는 담배 한 대를 피우는 데 밤 하나가 든다.' },
    { ko: '요즘은 반 대에서 날이 샌다.' },
    { ko: '가장 늦게 나섰다. 피우던 것은 마저 피우고 왔다.' },
  ],
});
