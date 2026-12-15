import { defineStory } from '@/sim/registry';

/** 새벽잡이를 처음 쓰러뜨렸을 때. 첫닭의 작은 본: 받아 우는 닭이 제가 새벽을 부른다고 믿었다. 줄(서열)의 첫 귀띔. */
export default defineStory({
  id: 'st.411.saebyeokjabi',
  when: 'boss:saebyeokjabi',
  lines: [
    { ko: '새벽잡이가 쓰러졌다. 마당이 조용해졌다.' },
    { ko: '그런데 동쪽에서 다른 닭이 운다. 더 멀리서.' },
    { ko: '새벽잡이는 받아 우는 닭이었다. 메기는 닭은 따로 있다.' },
  ],
});
