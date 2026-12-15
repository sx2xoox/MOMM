import { defineStory } from '@/sim/registry';

/** 오골을 처음 쓰러뜨렸을 때. 밤에 일하는 닭, 밤손님의 거울. 칼을 쓰고 울지 않는다. */
export default defineStory({
  id: 'st.442.ogol',
  when: 'boss:ogol',
  lines: [
    { ko: '오골이 칼을 거두고 쓰러졌다. 끝까지 울지 않았다.' },
    { ko: '밤에 일하는 닭이었다. 사정은 밤손님과 같다.' },
    { ko: '삯을 닭 쪽에서 받았다. 다른 점은 그것뿐이다.' },
  ],
});
