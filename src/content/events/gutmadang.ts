import { defineEvent } from '@/sim/registry';

/** 하다 만 굿 (story.md §3.1-13). 재주를 올리는 사건. 확실한 값과 큰 노름. 무당은 닭 소리에 속아 돌아갔다. */
export default defineEvent({
  id: 'gutmadang',
  title: { ko: '하다 만 굿' },
  body: [
    { ko: '굿을 하다 만 자리다. 방울과 부채가 놓여 있다.' },
    { ko: '무당은 닭 소리에 날이 샌 줄 알고 돌아갔다.' },
    { ko: '부르다 만 것이 아직 근처에 있다.' },
  ],
  icon: { motif: 'bangul', variant: 1 },
  acts: [3, 4, 5],
  weight: 1,
  choices: [
    {
      label: { ko: '방울을 흔든다' },
      hint: { ko: '재주가 오른다. 몸이 축난다.' },
      outcome: [{ type: 'skillUp' }, { type: 'hurt', pct: 0.12 }],
      after: { ko: '무언가 들렀다 갔다. 재주 하나가 손에 익었다.' },
    },
    {
      label: { ko: '굿을 마저 한다' },
      hint: { ko: '재주가 둘 오르거나 크게 앓는다.' },
      outcome: [{ type: 'chance', p: 0.45, win: [{ type: 'skillUp' }, { type: 'skillUp' }], lose: [{ type: 'hurt', pct: 0.25 }] }],
      after: { ko: '춤은 엉망이었다. 정성은 봐 준다는 말이 있다.' },
    },
    {
      label: { ko: '상에 남은 떡을 먹는다' },
      hint: { ko: '체력을 조금 되찾는다.' },
      outcome: [{ type: 'heal', pct: 0.2 }],
      after: { ko: '떡은 식었다. 그래도 떡이다.' },
    },
  ],
});
