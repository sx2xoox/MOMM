import { defineEvent } from '@/sim/registry';

/**
 * 고개의 떡 할멈 (story.md §3.1-10). 떡 하나 주면 안 잡아먹지. 할멈은 이 고개를 여러 번 넘었다.
 * 밤손님을 가리지 않는 글이라 호랑이로 골라도 그대로 통한다.
 */
export default defineEvent({
  id: 'tteokhalmeom',
  title: { ko: '고개의 떡 할멈' },
  body: [
    { ko: '고개에서 할멈이 떡 광주리를 이고 온다.' },
    { ko: '밤손님을 보더니 묻기도 전에 떡부터 내민다.' },
    { ko: '익숙한 솜씨다.' },
  ],
  icon: { motif: 'ricecake', variant: 2 },
  acts: [1, 4],
  weight: 1,
  choices: [
    {
      label: { ko: '하나만 받는다' },
      hint: { ko: '체력을 조금 되찾는다.' },
      outcome: [{ type: 'heal', pct: 0.2 }],
      after: { ko: '떡 하나를 받았다. 할멈은 고개를 넘어갔다.' },
    },
    {
      label: { ko: '전부 달라고 한다' },
      hint: { ko: '실컷 먹는다. 운이 깎인다.' },
      outcome: [
        { type: 'heal', pct: 0.5 },
        { type: 'mods', mods: [{ stat: 'luck', add: -0.2 }], note: { ko: '할멈의 한마디. 운 -0.2' } },
      ],
      after: { ko: '할멈이 뒤에서 뭐라고 했다. 덕담은 아니었다.' },
    },
    {
      label: { ko: '광주리를 들어 준다' },
      hint: { ko: '삯으로 패와 깃털을 받는다.' },
      outcome: [
        { type: 'card', rank: 'pi' },
        { type: 'feathers', add: 4 },
      ],
      after: { ko: '고갯마루에서 할멈이 삯이라며 패 한 장을 주었다.' },
    },
  ],
});
