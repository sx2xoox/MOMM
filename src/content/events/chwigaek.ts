import { defineEvent } from '@/sim/registry';

/** 골목의 취객 (story.md §3.3-24). 취객은 닭을 찾는다. 닭이라고 하면 값을 받고 한 입 물린다. */
export default defineEvent({
  id: 'chwigaek',
  title: { ko: '골목의 취객' },
  body: [{ ko: '취객이 밤손님을 붙잡고 묻는다.' }, { ko: '자네 닭인가.' }, { ko: '대답에 따라 볼일이 달라질 눈치다.' }],
  icon: { motif: 'gourdflask', variant: 2 },
  acts: [2],
  weight: 1,
  choices: [
    {
      label: { ko: '닭이라고 한다' },
      hint: { ko: '선불을 받는다. 한 입 물린다.' },
      outcome: [
        { type: 'coins', add: 40 },
        { type: 'hurt', pct: 0.1 },
      ],
      after: { ko: '선불을 받았다. 맛보기라며 귀를 한 입 물렸다.' },
    },
    {
      label: { ko: '닭이 아니라고 한다' },
      hint: { ko: '사과로 패 한 장을 받는다.' },
      outcome: [{ type: 'card', rank: 'pi' }],
      after: { ko: '취객이 정중히 사과했다. 사과하며 패 한 장을 쥐여 주었다.' },
    },
    {
      label: { ko: '집까지 부축한다' },
      hint: { ko: '베개에서 깃털이 나온다.' },
      outcome: [{ type: 'feathers', add: 8 }],
      after: { ko: '대문 앞에 눕혔다. 취객이 베던 깃털 베개는 들고 나왔다.' },
    },
  ],
});
