import { defineLore } from '@/sim/registry';

/** 두꺼비의 목청. 관찰. 두꺼비로 8판을 마치면 열린다. */
export default defineLore({
  id: 'l.46.dukkeobi',
  title: { ko: '두꺼비의 목청' },
  lines: [
    { ko: '두꺼비는 비가 오기 전에 운다.' },
    { ko: '닭은 날이 밝기 전에 운다.' },
    { ko: '서로 제가 먼저 알았다고 우긴다.' },
  ],
  when: { counter: 'char:dukkeobi', gte: 8 },
});
