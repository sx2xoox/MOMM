import { defineEvent } from '@/sim/registry';

/**
 * 족보 파는 양반닭 (story.md §3.5-32). 닭의 족보와 패의 족보. 밤손님이 서열 맨 끝에 이름을 올린다.
 * 읽어 보면 줄의 맨 위가 첫닭 자리라는 것을 안다(도감 「첫닭 자리」, 이야기의 줄기).
 */
export default defineEvent({
  id: 'jokbo',
  title: { ko: '족보 파는 양반닭' },
  body: [
    { ko: '양반닭이 좌판에 족보를 펴 놓았다.' },
    { ko: '맨 위에 첫닭이 있고 그 밑으로 줄이 길다.' },
    { ko: '끝자리는 비어 있다. 값을 내면 적어 준다고 한다.' },
  ],
  icon: { motif: 'seal', variant: 0 },
  acts: [4],
  weight: 1,
  choices: [
    {
      label: { ko: '끝자리에 이름을 올린다' },
      hint: { ko: '대장닭을 더 세게 친다.' },
      cost: 35,
      outcome: [
        { type: 'mods', mods: [{ stat: 'dmgVsLeader', pct: 0.15 }], note: { ko: '서열 끝자리. 대장닭·우두머리 피해 +15%' } },
      ],
      after: { ko: '서열 맨 끝에 올랐다. 위가 전부 대장이다.' },
    },
    {
      label: { ko: '족보를 읽어 본다' },
      hint: { ko: '줄의 맨 위를 알게 된다.' },
      outcome: [
        { type: 'lore', id: 'l.32.jokbo' },
        { type: 'feathers', add: 4 },
      ],
      after: { ko: '맨 윗줄은 여러 번 고쳐 쓴 자국으로 까맣다.' },
    },
    {
      label: { ko: '족보를 들고 뛴다' },
      hint: { ko: '열끗 패. 이름난 닭이 온다.' },
      outcome: [
        { type: 'card', rank: 'kkut' },
        { type: 'fight', elite: true },
      ],
      after: { ko: '양반닭이 헛기침을 했다. 숲이 한꺼번에 달려온다.' },
    },
  ],
});
