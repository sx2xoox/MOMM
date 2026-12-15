import { defineStory } from '@/sim/registry';

/** 반반을 처음 쓰러뜨렸을 때. 어느 쪽이 먼저냐는 물음의 우스운 판. 튀긴 쪽과 바른 쪽이 나란히 눕는다. */
export default defineStory({
  id: 'st.421.banban',
  when: 'boss:banban',
  lines: [
    { ko: '반반이 갈라졌다. 후라이드는 왼쪽, 양념은 오른쪽으로 누웠다.' },
    { ko: '평생 어느 쪽이 먼저냐로 다퉜다고 한다.' },
    { ko: '한 마리였다는 얘기는 서로 꺼내지 않았다.' },
  ],
});
