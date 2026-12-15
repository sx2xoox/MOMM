import { defineLore } from '@/sim/registry';

/** 민원. 줄기 둘째. 사건 hwakseonggi 에서 「원고를 읽는다」를 고르면 열린다. */
export default defineLore({
  id: 'l.11.minwon',
  title: { ko: '민원' },
  lines: [
    { ko: '마을 닭들이 이름을 줄줄이 적어 올린 글이다.' },
    { ko: '밤이 길어 손님이 든다. 새벽을 당겨 주십사.' },
    { ko: '글은 서열을 따라 위로, 동쪽으로 올라갔다.' },
    { ko: '답이 내려왔다. 자정부터 울라.' },
  ],
  when: { counter: 'lore:l.11.minwon', gte: 1 },
});
