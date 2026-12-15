import { defineLore } from '@/sim/registry';

/** 천 시간. 맺음 셋째. 모두 1000시간을 놀면 열린다. */
export default defineLore({
  id: 'l.60.cheonsigan',
  title: { ko: '천 시간' },
  lines: [
    { ko: '천 시간을 들었다. 이야기꾼은 할 얘기를 다 했다.' },
    { ko: '닭은 내일도 울고 밤손님은 내일도 간다.' },
    { ko: '어미는 그 사이에 잠깐 잔다.' },
    { ko: '그 잠깐을 밤이라고 한다.' },
  ],
  when: { counter: 'playSeconds', gte: 3600000 },
});
