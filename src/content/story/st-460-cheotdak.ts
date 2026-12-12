import { defineStory } from '@/sim/registry';

/** 첫닭을 처음 쓰러뜨렸을 때. 「처음 지킨 밤」(win:1)이 바로 뒤따르므로 여기서는 첫닭이 어떤 닭인지만 말한다. */
export default defineStory({
  id: 'st.460.cheotdak',
  when: 'boss:cheotdak',
  lines: [
    { ko: '첫닭이 가지에서 떨어졌다. 생각보다 작은 닭이다.' },
    { ko: '나무에 가장 가까이 앉아 빛을 가장 먼저 본다. 그래서 첫닭이다.' },
    { ko: '하루만 안 울어 보면 알 일을 여태 못 해 보았다.' },
    { ko: '그 하루가 무서웠다고 한다. 오늘이 그 하루다.' },
  ],
});
