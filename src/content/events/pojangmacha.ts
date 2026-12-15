import { defineEvent } from '@/sim/registry';

/** 주인 없는 포장마차 (story.md §3.3-22). 통닭 골목의 기름 솥. 먹을 것, 불, 돈이 다 있고 솥 안에 임자가 있다. */
export default defineEvent({
  id: 'pojangmacha',
  title: { ko: '주인 없는 포장마차' },
  body: [
    { ko: '포장마차에 주인이 없다. 솥의 불은 그대로다.' },
    { ko: '건져 놓은 것이 한 접시 있다.' },
    { ko: '솥 안에서 무언가 뒤척인다.' },
  ],
  icon: { motif: 'drumstick', variant: 1 },
  acts: [2],
  weight: 1,
  choices: [
    {
      label: { ko: '접시를 비운다' },
      hint: { ko: '배가 찬다. 솥이 수상하다.' },
      // 빈 갈래 [] 는 "아무 일도 없다"
      outcome: [
        { type: 'heal', pct: 0.35 },
        { type: 'chance', p: 0.6, win: [], lose: [{ type: 'fight' }] },
      ],
      after: { ko: '접시를 비웠다. 솥뚜껑이 들썩였다.' },
    },
    {
      label: { ko: '기름을 덜어 간다' },
      hint: { ko: '불 패 한 장. 손을 덴다.' },
      outcome: [
        { type: 'card', rank: 'tti', suit: 'fire' },
        { type: 'hurt', pct: 0.1 },
      ],
      after: { ko: '끓는 기름을 병에 담았다. 손등이 익었다.' },
    },
    {
      label: { ko: '돈통을 연다' },
      hint: { ko: '엽전을 얻는다. 임자가 있다.' },
      outcome: [{ type: 'coins', add: 50 }, { type: 'fight' }],
      after: { ko: '돈통을 열자 솥에서 임자가 일어섰다.' },
    },
  ],
});
