import { defineLore } from '@/sim/registry';

/** 너구리의 덫. 관찰. 너구리로 8판을 마치면 열린다. */
export default defineLore({
  id: 'l.45.neoguri',
  title: { ko: '너구리의 덫' },
  lines: [
    { ko: '너구리는 덫을 놓고 놓은 자리를 잊는다.' },
    { ko: '그래서 제 덫에 제가 걸린다.' },
    { ko: '덫은 잘 만든다는 뜻이기도 하다.' },
  ],
  when: { counter: 'char:neoguri', gte: 8 },
});
