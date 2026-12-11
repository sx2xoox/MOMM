import { defineLore } from '@/sim/registry';

/** 달의 대답. 관찰. 사건 sowon 에서 「닭을 조용히 시켜 달라」를 고르면 열린다. */
export default defineLore({
  id: 'l.33.dal',
  title: { ko: '달의 대답' },
  lines: [
    { ko: '닭을 조용히 시켜 달라고 달에게 빈 밤손님이 있었다.' },
    { ko: '달은 못 한다고 했다. 닭은 해 쪽 식구다.' },
    { ko: '달도 해가 나오면 자리를 비켜야 하는 처지다.' },
  ],
  when: { counter: 'lore:l.33.dal', gte: 1 },
});
