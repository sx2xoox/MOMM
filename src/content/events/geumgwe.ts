import { defineEvent } from '@/sim/registry';

/**
 * 가지에 걸린 금궤 (story.md §3.5-30). 사건으로 광을 얻는 하나뿐인 길이다. 드물게 나오고 값이 세다.
 * 뚜껑을 열다 들키면 궤의 주인이 돌아온다: 사경의 이름난 닭 금궤지기(geumgwejigi)를 집어 부른다(story.md §6-3 이 바란 것).
 */
export default defineEvent({
  id: 'geumgwe',
  title: { ko: '가지에 걸린 금궤' },
  body: [
    { ko: '나뭇가지에 금빛 궤가 걸려 있다.' },
    { ko: '밑에서 흰 닭이 울어 임금감을 알렸다는 그 궤다.' },
    { ko: '지키는 닭이 잠깐 자리를 비웠다.' },
  ],
  icon: { motif: 'lock', variant: 0 },
  acts: [4],
  weight: 0.6,
  choices: [
    {
      label: { ko: '뚜껑을 연다' },
      hint: { ko: '광이 들었거나 이름난 닭이 온다.' },
      outcome: [
        {
          type: 'chance',
          p: 0.35,
          win: [{ type: 'card', rank: 'gwang' }],
          lose: [{ type: 'fight', elite: true, enemy: 'geumgwejigi' }],
        },
      ],
      after: { ko: '뚜껑에 손을 댔다. 숲이 조용해졌다.' },
    },
    {
      label: { ko: '금가루를 긁는다' },
      hint: { ko: '엽전이 된다.' },
      outcome: [{ type: 'coins', add: 55 }],
      after: { ko: '손톱으로 긁었다. 궤가 조금 덜 반짝인다.' },
    },
    {
      label: { ko: '두드려 본다' },
      hint: { ko: '안에서 대답이 온다.' },
      outcome: [
        { type: 'lore', id: 'l.31.geumgwe' },
        { type: 'heal', pct: 0.15 },
      ],
      after: { ko: '두드리니 안에서도 두드렸다. 아직이라고 한다.' },
    },
  ],
});
