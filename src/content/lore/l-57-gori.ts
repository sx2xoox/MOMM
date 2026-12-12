import { defineLore } from '@/sim/registry';

/** 고리. 맺음 둘째. 모두 100시간을 놀면 열린다. */
export default defineLore({
  id: 'l.57.gori',
  title: { ko: '고리' },
  lines: [
    { ko: '손님이 드니 닭이 운다. 닭이 우니 밤이 짧다.' },
    { ko: '밤이 짧으니 손님이 서둘러 든다.' },
    { ko: '누가 먼저 시작했는지는 가릴 수가 없다.' },
    { ko: '닭과 알 얘기와 같다. 그래서 이 얘기에도 끝이 없다.' },
  ],
  when: { counter: 'playSeconds', gte: 360000 },
});
