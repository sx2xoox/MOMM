import { defineLore } from '@/sim/registry';

/** 소 닭 보듯. 관찰. 닭을 모두 50,000마리 쓰러뜨리면 열린다. */
export default defineLore({
  id: 'l.48.sodak',
  title: { ko: '소 닭 보듯' },
  lines: [
    { ko: '소는 닭을 보아도 본 것 같지 않게 본다.' },
    { ko: '밤손님들은 그 눈을 배우고 싶어 한다.' },
    { ko: '닭이 그렇게 보이지가 않아서 못 배운다.' },
  ],
  when: { counter: 'kills', gte: 50000 },
});
