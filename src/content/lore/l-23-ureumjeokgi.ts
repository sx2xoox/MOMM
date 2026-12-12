import { defineLore } from '@/sim/registry';

/** 닭 울음 적는 법. 관찰. 울음을 300번 끊으면 열린다. */
export default defineLore({
  id: 'l.23.ureumjeokgi',
  title: { ko: '닭 울음 적는 법' },
  lines: [
    { ko: '닭 울음은 꼬끼오라고 적는다.' },
    { ko: '닭은 그렇게 울지 않았다고 한다.' },
    { ko: '어떻게 울었느냐고 물으면 다시 운다. 그래서 안 묻는다.' },
  ],
  when: { counter: 'crowCuts', gte: 300 },
});
