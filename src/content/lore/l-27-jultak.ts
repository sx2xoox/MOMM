import { defineLore } from '@/sim/registry';

/** 줄탁. 관찰. 사건 jultak 에서 「밖에서 쪼아 준다」를 고르면 열린다. */
export default defineLore({
  id: 'l.27.jultak',
  title: { ko: '줄탁' },
  lines: [
    { ko: '병아리가 안에서 쪼고 어미가 밖에서 쪼아야 알이 깬다.' },
    { ko: '한쪽만 쪼아서는 안 깬다.' },
    { ko: '그날은 밤손님이 밖에서 쪼았다.' },
    { ko: '병아리는 누가 쪼았는지 가리지 않았다.' },
  ],
  when: { counter: 'lore:l.27.jultak', gte: 1 },
});
