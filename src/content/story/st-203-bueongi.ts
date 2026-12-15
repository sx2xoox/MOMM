import { defineStory } from '@/sim/registry';

/** 부엉이를 처음 골랐을 때. 나선 까닭: 시끄러워서 밥을 못 먹는다. 셋째 줄이 속내다. */
export default defineStory({
  id: 'st.203.bueongi',
  when: 'char:bueongi',
  lines: [
    { ko: '부엉이는 귀로 사냥한다.' },
    { ko: '닭이 울면 쥐 발소리가 묻힌다. 사흘을 굶었다.' },
    { ko: '닭에게 유감은 없다고 한다. 조용하기만 하면 된다고 한다.' },
  ],
});
