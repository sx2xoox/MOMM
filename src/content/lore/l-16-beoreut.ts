import { defineLore } from '@/sim/registry';

/** 일어나는 버릇. 관찰. 닭발을 150마리 쓰러뜨리면 열린다. */
export default defineLore({
  id: 'l.16.beoreut',
  title: { ko: '일어나는 버릇' },
  lines: [
    { ko: '닭은 첫닭이 울면 일어난다. 평생 그랬다.' },
    { ko: '튀겨진 닭도, 뼈만 남은 닭도 그 버릇은 남았다.' },
    { ko: '자정에 우는 바람에 일어날 일 없던 것들까지 일어났다.' },
    { ko: '닭들도 이건 생각 못 했다고 한다.' },
  ],
  when: { counter: 'kill:dakbal', gte: 150 },
});
