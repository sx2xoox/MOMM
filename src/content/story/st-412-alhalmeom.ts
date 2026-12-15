import { defineStory } from '@/sim/registry';

/** 알할멈을 처음 쓰러뜨렸을 때. 어미의 작은 본: 식은 알을 그래도 품는다. 끝줄은 도감 「아직」에서 한 번 더 나온다. */
export default defineStory({
  id: 'st.412.alhalmeom',
  when: 'boss:alhalmeom',
  lines: [
    { ko: '알할멈이 주저앉았다. 치마폭에서 알이 굴러 나왔다.' },
    { ko: '전부 식은 알이다. 할멈은 그래도 품고 있었다.' },
    { ko: '품는 쪽은 그런 것을 따지지 않는다.' },
  ],
});
