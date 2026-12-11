import { defineLore } from '@/sim/registry';

/** 해 껍데기. 줄기 여덟째. 사건 haejogak 에서 「제자리를 찾아 본다」를 고르면 열린다. */
export default defineLore({
  id: 'l.36.haekkeopdegi',
  title: { ko: '해 껍데기' },
  lines: [
    { ko: '부상 뿌리에는 가끔 빛나는 부스러기가 떨어져 있다.' },
    { ko: '뜨겁고 얇다. 알껍데기와 결이 같다.' },
    { ko: '해에서 떨어졌다고들 한다.' },
    { ko: '그 얘기를 꺼내면 닭들이 조용해진다.' },
  ],
  when: { counter: 'lore:l.36.haekkeopdegi', gte: 1 },
});
