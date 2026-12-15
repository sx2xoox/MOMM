import { defineStory } from '@/sim/registry';

/** 첫 판을 시작할 때 한 번. 뒤이어 그 밤손님의 토막과 초경 토막이 나온다(셋을 합쳐 9줄). 닭이 자정에 운다, 밤이 반 토막 났다. */
export default defineStory({
  id: 'st.100.intro',
  when: 'intro',
  lines: [
    { ko: '밤에 닭이 울었다. 좋은 징조는 아니다.' },
    { ko: '닭이 울면 날이 밝는다. 적어도 닭은 그렇게 믿는다.' },
    { ko: '요즘은 자정에도 운다. 밤이 반 토막이 났다.' },
    { ko: '밤에 사는 것 하나가 굴을 나섰다. 조용히 시키러 간다.' },
  ],
});
