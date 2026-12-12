import { defineLore } from '@/sim/registry';

/** 금궤 속. 관찰. 사건 geumgwe 에서 「두드려 본다」를 고르면 열린다. */
export default defineLore({
  id: 'l.31.geumgwe',
  title: { ko: '금궤 속' },
  lines: [
    { ko: '계림의 금궤를 두드리면 안에서도 두드린다.' },
    { ko: '아직이라고 한다.' },
    { ko: '흰 닭이 운 지가 언제인데 아직이냐고 물으면 말이 없다.' },
    { ko: '안 나오는 데에도 까닭이 있다. 밖이 시끄럽다.' },
  ],
  when: { counter: 'lore:l.31.geumgwe', gte: 1 },
});
