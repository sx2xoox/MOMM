import { defineLore } from '@/sim/registry';

/** 품는 닭. 줄기 첫째. 사건 pumneundak 에서 「곁에 앉았다 간다」를 고르면 열린다. */
export default defineLore({
  id: 'l.10.pumneundak',
  title: { ko: '품는 닭' },
  lines: [
    { ko: '알을 품는 닭은 싸우지 않는다. 일어나면 알이 식는다.' },
    { ko: '하루에 한 번만 일어난다.' },
    { ko: '먹고, 알을 굴리고, 도로 앉는다.' },
    { ko: '그 잠깐 동안은 둥지가 훤하다.' },
  ],
  when: { counter: 'lore:l.10.pumneundak', gte: 1 },
});
