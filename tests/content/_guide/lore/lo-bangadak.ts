import { defineLore } from '@/sim/registry';

/** 방아닭을 30마리 잡으면 도감에 열린다. 'kill:<닭 id>' 는 판 진행 층이 적는 카운터다. */
export default defineLore({
  id: 'guide-lo.bangadak',
  title: { ko: '방앗간 소문' },
  lines: [{ ko: '방앗간 주인은 닭을 믿고 마실을 다녔다.' }, { ko: '돌아와 보니 쌀은 다 찧어져 있었다.' }, { ko: '쌀만 찧은 것은 아니었다.' }],
  when: { counter: 'kill:guide-bangadak', gte: 30 },
});
