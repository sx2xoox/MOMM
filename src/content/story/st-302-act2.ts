import { defineStory } from '@/sim/registry';

/** 이경에 처음 들어설 때. 자정의 울음이 일어날 일 없던 것까지 깨웠다는 것을 처음 말한다. */
export default defineStory({
  id: 'st.302.act2',
  when: 'act:2',
  lines: [
    { ko: '이경. 골목에 기름 냄새가 배어 있다.' },
    { ko: '여기 닭들은 한 번 튀겨졌던 닭들이다.' },
    { ko: '닭은 닭이 울면 일어난다. 튀겨진 뒤에도 그 버릇은 남았다.' },
  ],
});
