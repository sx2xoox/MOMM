import { defineLore } from '@/sim/registry';

/** 오골계의 값. 관찰. 오골계를 40마리 쓰러뜨리면 열린다. */
export default defineLore({
  id: 'l.29.ogolgye',
  title: { ko: '오골계의 값' },
  lines: [
    { ko: '오골계는 약에 쓴다고 값이 세 곱이다.' },
    { ko: '본인도 그것을 안다.' },
    { ko: '그래서 칼을 찼다.' },
  ],
  when: { counter: 'kill:ogolgye', gte: 40 },
});
