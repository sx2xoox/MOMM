import { defineEvent } from '@/sim/registry';

/**
 * 잠든 보부상 (story.md §3.1-2). 값을 치르면 확실하고, 훔치면 반반이고, 착한 일은 굴에 남는다(깃털).
 * 자정의 울음에 깼다가 도로 누운 사람이다. 사람은 자거나 무언가를 팔 뿐 싸움에 끼지 않는다.
 */
export default defineEvent({
  id: 'bobusang',
  title: { ko: '잠든 보부상' },
  body: [
    { ko: '보부상이 짐에 기대어 잔다.' },
    { ko: '닭 소리에 일어났다가 도로 어두워져 다시 누운 얼굴이다.' },
    { ko: '짐은 풀려 있고 코는 요란하다.' },
  ],
  icon: { motif: 'bundle', variant: 1 },
  acts: [1, 2, 4],
  weight: 1,
  choices: [
    {
      label: { ko: '값을 두고 하나 집는다' },
      hint: { ko: '열끗 패 한 장.' },
      cost: 60,
      outcome: [{ type: 'card', rank: 'kkut' }],
      after: { ko: '엽전을 머리맡에 두었다. 보부상은 자면서도 세어 본다.' },
    },
    {
      label: { ko: '짐을 뒤진다' },
      hint: { ko: '얻거나, 작대기로 맞는다.' },
      outcome: [
        {
          type: 'chance',
          p: 0.55,
          win: [
            { type: 'card', rank: 'tti' },
            { type: 'coins', add: 20 },
          ],
          lose: [
            { type: 'hurt', pct: 0.15 },
            { type: 'coins', add: -15 },
          ],
        },
      ],
      after: { ko: '코 고는 소리가 잠깐 멎었다.' },
    },
    {
      label: { ko: '짐을 여며 주고 간다' },
      hint: { ko: '깃털 몇 닢이 생긴다.' },
      outcome: [{ type: 'feathers', add: 6 }],
      after: { ko: '여미다 보니 깃털이 삐져나와 있다. 그건 주운 것으로 친다.' },
    },
  ],
});
