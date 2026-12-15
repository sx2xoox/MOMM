import { defineLore } from '@/sim/registry';

/** 이야기꾼. 관찰. 모두 500시간을 놀면 열린다. */
export default defineLore({
  id: 'l.59.iyagikkun',
  title: { ko: '이야기꾼' },
  lines: [
    { ko: '이야기꾼은 장터 한구석에서 이 얘기를 판다.' },
    { ko: '밤 하나에 엽전 한 닢이다.' },
    { ko: '닭에게도 팔고 밤손님에게도 판다.' },
    { ko: '양쪽 다 제 편 얘기인 줄 알고 듣는다.' },
  ],
  when: { counter: 'playSeconds', gte: 1800000 },
});
