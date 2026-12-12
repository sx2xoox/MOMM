import { defineLore } from '@/sim/registry';

/** 첫닭 자리. 줄기 다섯째. 사건 jokbo 에서 「족보를 읽어 본다」를 고르면 열린다. */
export default defineLore({
  id: 'l.32.jokbo',
  title: { ko: '첫닭 자리' },
  lines: [
    { ko: '첫닭은 자리 이름이다.' },
    { ko: '나무에 가장 가까운 가지에 앉은 닭을 그렇게 부른다.' },
    { ko: '그 닭이 쓰러지면 다음 가지의 닭이 옮겨 앉는다.' },
    { ko: '족보에서 그 줄만 종이가 닳아 있다.' },
  ],
  when: { counter: 'lore:l.32.jokbo', gte: 1 },
});
