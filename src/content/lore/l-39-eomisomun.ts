import { defineLore } from '@/sim/registry';

/** 어미라는 것. 줄기 열째. 첫닭을 3번 쓰러뜨리면 열린다. */
export default defineLore({
  id: 'l.39.eomisomun',
  title: { ko: '어미라는 것' },
  lines: [
    { ko: '부상 뿌리 밑에 큰 것이 앉아 있다고 한다.' },
    { ko: '닭들은 어미라고 부른다. 누구의 어미인지는 말이 갈린다.' },
    { ko: '닭 전부의 어미라는 닭도 있고 해의 어미라는 닭도 있다.' },
    { ko: '본 닭은 없다. 첫닭도 날개 끝만 보았다.' },
  ],
  when: { counter: 'boss:cheotdak', gte: 3 },
});
