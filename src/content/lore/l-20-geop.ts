import { defineLore } from '@/sim/registry';

/** 겁. 줄기 셋째. 사건 jeomjaengi 에서 「닭이 왜 우는지 묻는다」를 고르면 열린다. */
export default defineLore({
  id: 'l.20.geop',
  title: { ko: '겁' },
  lines: [
    { ko: '닭은 겁이 나서 운다고 점쟁이가 말했다.' },
    { ko: '밤이 무섭고, 밤에 드는 것이 무섭다.' },
    { ko: '울면 날이 밝고, 날이 밝으면 손님이 간다.' },
    { ko: '그러니 닭을 울린 것은 손님이다. 이 말에는 복채를 안 받았다.' },
  ],
  when: { counter: 'lore:l.20.geop', gte: 1 },
});
