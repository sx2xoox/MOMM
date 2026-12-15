import { defineEvent } from '@/sim/registry';

/**
 * 이장네 확성기 (story.md §3.2-19). 닭이 자정에 우는 까닭(민원)을 처음 보여 주는 자리(도감 「민원」).
 * 방송을 하면 이장네의 주인이 온다: 초경의 이름난 닭 이장(ijang)을 집어 부른다(story.md §6-3 · §7 이 바란 것).
 */
export default defineEvent({
  id: 'hwakseonggi',
  title: { ko: '이장네 확성기' },
  body: [{ ko: '이장네 지붕에 확성기가 달려 있다.' }, { ko: '자정 방송이 나오는 곳이다.' }, { ko: '마루에 원고가 펼쳐져 있다.' }],
  icon: { motif: 'scroll', variant: 1 },
  acts: [1],
  weight: 0.8,
  choices: [
    {
      label: { ko: '원고를 읽는다' },
      hint: { ko: '닭 쪽 사정을 알게 된다.' },
      outcome: [
        { type: 'lore', id: 'l.11.minwon' },
        { type: 'feathers', add: 4 },
      ],
      after: { ko: '원고는 민원이었다. 밤이 길어 손님이 든다고 적혀 있다.' },
    },
    {
      label: { ko: '방송을 한다' },
      hint: { ko: '열끗 패. 이름난 닭이 온다.' },
      outcome: [
        { type: 'card', rank: 'kkut' },
        { type: 'fight', elite: true, enemy: 'ijang' },
      ],
      after: { ko: '아아, 하고 말했다. 마을의 닭이 전부 이쪽을 보았다.' },
    },
    {
      label: { ko: '줄을 끊는다' },
      hint: { ko: '조용한 데서 쉰다.' },
      outcome: [{ type: 'heal', pct: 0.25 }],
      after: { ko: '줄을 끊었다. 조용해서 잠깐 눈을 붙였다.' },
    },
  ],
});
