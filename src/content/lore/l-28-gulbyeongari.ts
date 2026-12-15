import { defineLore } from '@/sim/registry';

/** 굴의 병아리. 관찰. 사건 jultak 에서 「밖에서 쪼아 준다」를 세 번 고르면 열린다. 「줄탁」과 같은 카운터를 본다. */
export default defineLore({
  id: 'l.28.gulbyeongari',
  title: { ko: '굴의 병아리' },
  lines: [
    { ko: '굴에 병아리가 셋 산다.' },
    { ko: '누가 데려왔는지는 서로 묻지 않는다.' },
    { ko: '닭장에 다녀온 밤손님 뒤를 줄지어 따라 걷는다.' },
    { ko: '크면 어쩔 것이냐는 말은 아직 아무도 안 꺼냈다.' },
  ],
  when: { counter: 'lore:l.27.jultak', gte: 3 },
});
