import { defineLore } from '@/sim/registry';

/** 장승의 물음. 관찰. 사건 jangseung 에서 「모른다고 한다」를 고르면 열린다. */
export default defineLore({
  id: 'l.09.jangseung',
  title: { ko: '장승의 물음' },
  lines: [
    { ko: '장승은 시험하려고 묻지 않는다. 몰라서 묻는다.' },
    { ko: '길가에 서 있으면 오가는 것을 다 본다.' },
    { ko: '닭이 알을 낳는 것도, 알에서 닭이 나오는 것도 보았다.' },
    { ko: '맨 처음 것은 못 보았다. 그때는 아직 나무였다.' },
  ],
  when: { counter: 'lore:l.09.jangseung', gte: 1 },
});
