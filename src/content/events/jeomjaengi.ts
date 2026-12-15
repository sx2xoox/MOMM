import { defineEvent } from '@/sim/registry';

/**
 * 밤 점쟁이 (story.md §3.1-6). 점괘는 "날이 밝는다" 하나뿐이고 틀린 적이 없다.
 * 다시 뽑기를 살 수 있는 하나뿐인 사건이다. 닭이 왜 우는지 물으면 도감 「겁」이 열린다(닭 쪽 사정의 조각).
 */
export default defineEvent({
  id: 'jeomjaengi',
  title: { ko: '밤 점쟁이' },
  body: [
    { ko: '점쟁이가 자리를 펴고 쌀알을 던진다.' },
    { ko: '점괘는 늘 같다고 한다. 날이 밝는다.' },
    { ko: '틀린 적이 없는 점괘다.' },
  ],
  icon: { motif: 'talisman', variant: 0 },
  acts: [2, 4, 5],
  weight: 1,
  choices: [
    {
      label: { ko: '복채를 내고 듣는다' },
      hint: { ko: '복 패 한 장.' },
      cost: 20,
      outcome: [{ type: 'card', rank: 'pi', suit: 'luck' }],
      after: { ko: '날이 밝는다고 했다. 그 전에 좋은 일이 하나 있다고 했다.' },
    },
    {
      label: { ko: '점괘를 바꿔 달란다' },
      hint: { ko: '다시 뽑기가 2번 는다.' },
      cost: 50,
      outcome: [{ type: 'mods', mods: [{ stat: 'rerolls', add: 2 }], note: { ko: '점괘를 고쳐 받았다. 다시 뽑기 +2' } }],
      after: { ko: '점쟁이가 쌀알을 다시 던졌다. 마음에 들 때까지 던졌다.' },
    },
    {
      label: { ko: '닭이 왜 우는지 묻는다' },
      hint: { ko: '대답은 값을 안 받는다.' },
      outcome: [
        { type: 'lore', id: 'l.20.geop' },
        { type: 'feathers', add: 4 },
      ],
      after: { ko: '점쟁이는 쌀알을 한참 보았다. 겁이 나서 운다고 했다.' },
    },
  ],
});
