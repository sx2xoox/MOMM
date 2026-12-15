import { defineStory } from '@/sim/registry';

/** 가마솥을 처음 쓰러뜨렸을 때. 자정의 울음이 깨우지 말았어야 할 것까지 깨웠다. */
export default defineStory({
  id: 'st.422.gamasot',
  when: 'boss:gamasot',
  lines: [
    { ko: '가마솥이 엎어졌다. 국물이 골목을 적셨다.' },
    { ko: '뚝배기 속은 따뜻했을 것이다. 나오기 싫었을 만하다.' },
    { ko: '자정의 울음만 아니었으면 지금도 자고 있었다.' },
  ],
});
