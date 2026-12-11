import { defineLore } from '@/sim/registry';

/** 대장 노릇. 관찰. 한 무리의 대장을 4번 잇달아 갈면 열린다. */
export default defineLore({
  id: 'l.22.daejang',
  title: { ko: '대장 노릇' },
  lines: [
    { ko: '대장을 네 번 갈아 치운 무리가 있었다.' },
    { ko: '다섯째는 대장 노릇을 사양했다.' },
    { ko: '사양은 받아들여지지 않았다.' },
  ],
  when: { counter: 'max:usurpChain', gte: 4 },
});
