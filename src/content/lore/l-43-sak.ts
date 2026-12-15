import { defineLore } from '@/sim/registry';

/** 삵의 코. 관찰. 삵으로 8판을 마치면 열린다. */
export default defineLore({
  id: 'l.43.sak',
  title: { ko: '삵의 코' },
  lines: [
    { ko: '삵은 장닭에게 쪼인 코를 아직도 만진다.' },
    { ko: '흉터는 없다.' },
    { ko: '없다고 말해 주면 싸움이 난다.' },
  ],
  when: { counter: 'char:sak', gte: 8 },
});
