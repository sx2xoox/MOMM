import { defineLore } from '@/sim/registry';

/** 닭의 눈. 관찰. 닭을 모두 50마리 쓰러뜨리면 열린다. */
export default defineLore({
  id: 'l.03.nun',
  title: { ko: '닭의 눈' },
  lines: [
    { ko: '닭은 눈이 옆에 달렸다.' },
    { ko: '앞을 보려면 고개를 돌려야 한다.' },
    { ko: '그래서 늘 한쪽 눈으로 노려본다. 기분은 두 배로 나쁘다.' },
  ],
  when: { counter: 'kills', gte: 50 },
});
