import { defineStory } from '@/sim/registry';

/** 달걀귀신을 처음 쓰러뜨렸을 때. 대답 없는 알을 전부 제 새끼라고 부른다. 품는 마음의 다른 꼴. */
export default defineStory({
  id: 'st.431.dalgyalgwisin',
  when: 'boss:dalgyalgwisin',
  lines: [
    { ko: '달걀귀신이 흩어졌다. 얼굴은 끝내 없었다.' },
    { ko: '깨지 못한 알들을 전부 제 새끼라고 불렀다.' },
    { ko: '알들은 대답한 적이 없다. 귀신은 서운해하지 않았다.' },
  ],
});
