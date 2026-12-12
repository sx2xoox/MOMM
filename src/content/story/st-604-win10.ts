import { defineStory } from '@/sim/registry';

/** 10번째 지킨 밤. 이긴 판이 10번째로 끝날 때 나온다. 맺음. 고리를 받아들인다. */
export default defineStory({
  id: 'st.604.win10',
  when: 'win:10',
  lines: [
    { ko: '열 번을 지켰다.' },
    { ko: '닭은 열한 번째 밤에도 운다. 밤손님도 열한 번째 밤에 나선다.' },
    { ko: '서로 없으면 할 일이 없는 사이가 되었다.' },
    { ko: '그런 사이를 뭐라고 부르는지는 이야기꾼도 모른다.' },
  ],
});
