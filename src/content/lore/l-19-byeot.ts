import { defineLore } from '@/sim/registry';

/** 볏. 관찰. 울음을 50번 끊으면 열린다. */
export default defineLore({
  id: 'l.19.byeot',
  title: { ko: '볏' },
  lines: [
    { ko: '볏이 클수록 목청이 크다.' },
    { ko: '목청이 클수록 먼저 맞는다.' },
    { ko: '닭들은 아직 이 셈을 못 했다.' },
  ],
  when: { counter: 'crowCuts', gte: 50 },
});
