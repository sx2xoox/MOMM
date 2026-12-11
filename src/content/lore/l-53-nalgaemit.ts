import { defineLore } from '@/sim/registry';

/** 날개 밑. 줄기 열두째. 어미를 3번 도로 앉히면 열린다. */
export default defineLore({
  id: 'l.53.nalgaemit',
  title: { ko: '날개 밑' },
  lines: [
    { ko: '밤은 어미가 알을 품는 시간이다.' },
    { ko: '밤에 사는 것들은 그 날개 밑에서 사는 셈이다.' },
    { ko: '밤손님은 닭을 잡으러 다니면서 닭의 품에서 잔다.' },
    { ko: '굴에서 이 얘기를 하면 다들 딴 데를 본다.' },
  ],
  when: { counter: 'boss:eomi', gte: 3 },
});
