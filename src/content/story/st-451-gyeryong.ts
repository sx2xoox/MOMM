import { defineStory } from '@/sim/registry';

/** 계룡을 처음 쓰러뜨렸을 때. 어느 쪽이 먼저냐는 물음에 시달려 사나워진 것. 똬리를 감고 싸웠으므로 똬리를 푼다. */
export default defineStory({
  id: 'st.451.gyeryong',
  when: 'boss:gyeryong',
  lines: [
    { ko: '계룡이 똬리를 풀고 늘어졌다.' },
    { ko: '용이 되다 만 닭인지 닭이 되다 만 용인지는 본인도 모른다.' },
    { ko: '어느 쪽이 먼저냐고 묻는 이가 많았다. 그래서 사나워졌다.' },
  ],
});
