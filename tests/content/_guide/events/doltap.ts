import { defineEvent } from '@/sim/registry';

/** 돌탑. 값을 치르는 말, 운에 맡기는 말, 그냥 가는 말. 사건의 기본형. */
export default defineEvent({
  id: 'guide-doltap',
  title: { ko: '길가의 돌탑' },
  body: [{ ko: '누가 쌓았는지 모를 돌탑이 서 있다.' }, { ko: '돌을 하나 얹고 빌면 들어준다고들 한다.' }],
  icon: { motif: 'mountain' },
  acts: [1, 2],
  choices: [
    {
      label: { ko: '엽전을 얹고 빈다' },
      hint: { ko: '반쯤은 들어준다' },
      cost: 10,
      outcome: [{ type: 'chance', p: 0.5, win: [{ type: 'card', suit: 'luck' }], lose: [{ type: 'heal', pct: 0.1 }] }],
      after: { ko: '돌탑이 조금 높아졌다.' },
    },
    {
      label: { ko: '돌을 하나 빼 간다' },
      hint: { ko: '체력을 조금 잃는다' },
      outcome: [
        { type: 'coins', add: 15 },
        { type: 'hurt', pct: 0.1 },
      ],
      after: { ko: '돌탑이 기우뚱했다.' },
    },
    { label: { ko: '그냥 지나간다' }, outcome: [] },
  ],
});
