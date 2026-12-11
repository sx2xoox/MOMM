import { defineEvent } from '@/sim/registry';

/**
 * 따뜻한 알 (story.md §3.4-26). 밤손님이 잠깐 품는 쪽이 되어 본다. 먹어도 된다. 밤손님은 원래 그러려고 왔다.
 * 도로 두면 도감 「따뜻한 알」이 열린다.
 */
export default defineEvent({
  id: 'ttatteuthanal',
  title: { ko: '따뜻한 알' },
  body: [
    { ko: '식은 알 무더기 가운데 하나가 따뜻하다.' },
    { ko: '품던 닭은 보이지 않는다.' },
    { ko: '손을 대니 안에서 한 번 두드린다.' },
  ],
  icon: { motif: 'egg', variant: 0 },
  acts: [3],
  weight: 1,
  choices: [
    {
      label: { ko: '품에 넣고 간다' },
      hint: { ko: '체력이 천천히 돈다. 굼떠진다.' },
      outcome: [
        {
          type: 'mods',
          mods: [
            { stat: 'regen', add: 0.3 },
            { stat: 'moveSpeed', pct: -0.03 },
          ],
          note: { ko: '품은 알. 1초에 체력 +0.3, 이동 속도 -3%' },
        },
      ],
      after: { ko: '품속이 따뜻하다. 깨질까 봐 덜 뛰게 된다.' },
    },
    {
      label: { ko: '깨서 먹는다' },
      hint: { ko: '체력을 넉넉히 되찾는다.' },
      outcome: [{ type: 'heal', pct: 0.45 }],
      after: { ko: '따뜻한 것은 맛이 좋다. 두드리던 소리는 그쳤다.' },
    },
    {
      label: { ko: '식은 알 틈에 도로 둔다' },
      hint: { ko: '굴에 가져갈 얘기가 생긴다.' },
      outcome: [
        { type: 'lore', id: 'l.26.ttatteuthanal' },
        { type: 'feathers', add: 6 },
      ],
      after: { ko: '도로 두었다. 왜 그랬는지는 밤손님도 모른다.' },
    },
  ],
});
