import { defineLore } from '@/sim/registry';

/** 부엉이의 목. 관찰. 부엉이로 8판을 마치면 열린다. */
export default defineLore({
  id: 'l.42.bueongi',
  title: { ko: '부엉이의 목' },
  lines: [
    { ko: '부엉이는 고개가 등 뒤까지 돌아간다.' },
    { ko: '뒤에서 하는 말을 다 듣고 다 본다.' },
    { ko: '그래서 굴에서 부엉이 흉은 아무도 안 본다.' },
  ],
  when: { counter: 'char:bueongi', gte: 8 },
});
