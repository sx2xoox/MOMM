import { defineEvent } from '@/sim/registry';

/**
 * 울 차례를 기다리는 줄 (story.md §3.6-33). 닭의 줄(서열)이 세상 끝까지 이어진 것을 눈으로 본다.
 * 줄을 서면 닭도 건드리지 않는다. 세어 보면 울음이 메기고 받는 소리라는 것을 안다(도감 「메기고 받기」).
 */
export default defineEvent({
  id: 'uljul',
  title: { ko: '울 차례를 기다리는 줄' },
  body: [
    { ko: '닭들이 뿌리를 따라 줄을 서 있다.' },
    { ko: '울 차례를 기다리는 줄이다.' },
    { ko: '맨 뒤의 닭이 돌아보더니 자리를 조금 내준다.' },
  ],
  icon: { motif: 'rooster', variant: 0 },
  acts: [5],
  weight: 1,
  choices: [
    {
      label: { ko: '맨 뒤에 선다' },
      hint: { ko: '차례를 기다리며 쉰다.' },
      outcome: [{ type: 'heal', pct: 0.3 }],
      after: { ko: '줄은 줄이다. 닭들은 줄 선 것을 쫓아내지 않는다.' },
    },
    {
      label: { ko: '새치기한다' },
      hint: { ko: '열끗 패. 이름난 닭이 온다.' },
      outcome: [
        { type: 'card', rank: 'kkut' },
        { type: 'fight', elite: true },
      ],
      after: { ko: '새치기는 닭도 못 참는다.' },
    },
    {
      label: { ko: '줄을 따라 세어 본다' },
      hint: { ko: '줄이 어디로 가는지 안다.' },
      outcome: [
        { type: 'lore', id: 'l.34.megigo' },
        { type: 'feathers', add: 5 },
      ],
      after: { ko: '세다가 그만두었다. 줄은 나무 밑에서 서쪽 끝까지 간다.' },
    },
  ],
});
