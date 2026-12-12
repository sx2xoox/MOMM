import { defineLore } from '@/sim/registry';

/** 백만 마리. 관찰. 닭을 모두 1,000,000마리 쓰러뜨리면 열린다. */
export default defineLore({
  id: 'l.58.baengman',
  title: { ko: '백만 마리' },
  lines: [
    { ko: '백만 마리째다.' },
    { ko: '닭 쪽에서는 세지 않는다고 한다.' },
    { ko: '세는 쪽이 지는 싸움이라는 것을 닭은 안다.' },
  ],
  when: { counter: 'kills', gte: 1000000 },
});
