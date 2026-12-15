import { defineStory } from '@/sim/registry';

/** 흰닭을 처음 쓰러뜨렸을 때. 한 번 운 것으로 여태 대접받는다(계림의 금궤, 사건 geumgwe). 울음이 벼슬이 되는 닭의 세상. */
export default defineStory({
  id: 'st.441.huindak',
  when: 'boss:huindak',
  lines: [
    { ko: '흰닭이 가지에서 내려왔다. 다시 올라가지 않았다.' },
    { ko: '옛날에 한 번 울어 금궤를 알렸다는 닭이다.' },
    { ko: '그 한 번으로 여태 대접을 받았다. 닭으로서는 잘 풀린 편이다.' },
  ],
});
