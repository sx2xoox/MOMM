import { defineLore } from '@/sim/registry';

/** 제시간. 줄기 아홉째. 밤을 처음 지키면 열린다. */
export default defineLore({
  id: 'l.38.jesigan',
  title: { ko: '제시간' },
  lines: [
    { ko: '첫닭이 울지 않은 아침에도 해는 떴다. 제시간에.' },
    { ko: '깨우지 않아도 일어날 때가 되면 일어난다는 뜻이다.' },
    { ko: '누가 일어나는지는 아직 본 밤손님이 없다.' },
  ],
  when: { counter: 'wins', gte: 1 },
});
