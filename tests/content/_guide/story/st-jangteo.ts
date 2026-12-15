import { defineStory } from '@/sim/registry';

/** 이경에 처음 들어설 때. 이야기꾼의 목소리로, 줄마다 40자 안, 다섯 줄까지. */
export default defineStory({
  id: 'guide-st.jangteo',
  when: 'act:2',
  lines: [{ ko: '장이 파한 마당에 닭 발자국만 어지럽다.' }, { ko: '좌판 밑에서 누가 낮게 헛기침을 했다.' }],
});
