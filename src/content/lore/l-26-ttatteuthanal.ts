import { defineLore } from '@/sim/registry';

/** 따뜻한 알. 관찰. 사건 ttatteuthanal 에서 「식은 알 틈에 도로 둔다」를 고르면 열린다. */
export default defineLore({
  id: 'l.26.ttatteuthanal',
  title: { ko: '따뜻한 알' },
  lines: [
    { ko: '식은 알 틈에 따뜻한 알을 도로 둔 밤손님이 있다.' },
    { ko: '왜 그랬느냐고 굴에서 물었다.' },
    { ko: '손이 따뜻해서 그랬다고 했다.' },
    { ko: '대답이 안 된다는 것은 본인도 안다.' },
  ],
  when: { counter: 'lore:l.26.ttatteuthanal', gte: 1 },
});
