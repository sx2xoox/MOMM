import { defineLore } from '@/sim/registry';

/** 다섯 경. 관찰. 이경에 처음 들어서면 열린다. */
export default defineLore({
  id: 'l.13.gyeong',
  title: { ko: '다섯 경' },
  lines: [
    { ko: '밤은 다섯으로 나눈다. 초경부터 오경까지다.' },
    { ko: '오경 끝에 북을 서른세 번 친다.' },
    { ko: '그 북이 울리면 밤손님은 할 일이 없다.' },
  ],
  when: { counter: 'max:act', gte: 2 },
});
