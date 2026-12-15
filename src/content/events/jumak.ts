import { defineEvent } from '@/sim/registry';

/**
 * 불 켜진 주막 (story.md §3.1-11). 외상은 판이 끝날 때까지 따라온다(엽전 -12%).
 * 지금의 체력과 뒤의 엽전을 맞바꾸는 자리다. 주모는 자고 솥만 혼자 끓는다.
 */
export default defineEvent({
  id: 'jumak',
  title: { ko: '불 켜진 주막' },
  body: [{ ko: '주막에 불이 켜져 있다.' }, { ko: '주모는 자고 국밥 솥은 혼자 끓는다.' }, { ko: '값은 벽에 적혀 있다.' }],
  icon: { motif: 'lantern', variant: 0 },
  acts: [2, 4],
  weight: 1,
  choices: [
    {
      label: { ko: '먹고 값을 둔다' },
      hint: { ko: '체력을 넉넉히 되찾는다.' },
      cost: 20,
      outcome: [{ type: 'heal', pct: 0.45 }],
      after: { ko: '국밥은 뜨거웠다. 엽전은 솥뚜껑 위에 두었다.' },
    },
    {
      label: { ko: '먹고 그냥 간다' },
      hint: { ko: '배는 찬다. 엽전이 덜 모인다.' },
      outcome: [
        { type: 'heal', pct: 0.45 },
        { type: 'mods', mods: [{ stat: 'coinGain', pct: -0.12 }], note: { ko: '외상값이 따라온다. 엽전 -12%' } },
      ],
      after: { ko: '외상 장부에 발자국을 찍고 나왔다.' },
    },
    {
      label: { ko: '장작만 넣어 주고 간다' },
      hint: { ko: '누룽지를 얻어먹는다.' },
      outcome: [
        { type: 'heal', pct: 0.2 },
        { type: 'feathers', add: 3 },
      ],
      after: { ko: '장작을 넣고 누룽지를 긁어 먹었다. 셈은 맞는다.' },
    },
  ],
});
