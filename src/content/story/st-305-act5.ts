import { defineStory } from '@/sim/registry';

/** 오경에 처음 들어설 때. 초경 토막에서 건 줄이 여기서 끝난다. 줄의 맨 앞이 첫닭이다. */
export default defineStory({
  id: 'st.305.act5',
  when: 'act:5',
  lines: [
    { ko: '오경. 숲 끝에 나무 한 그루가 서 있다. 뿌리가 붉다.' },
    { ko: '해가 여기서 뜬다고들 한다.' },
    { ko: '닭의 줄은 이 나무 밑에서 끝난다.' },
    { ko: '줄 맨 앞에 앉은 닭을 첫닭이라고 부른다.' },
  ],
});
