import { defineEvent } from '@/sim/registry';

/** 헛간. 값을 치르는 말, 운에 맡기는 말, 싸움이 나는 말, 그냥 가는 말. */
export default defineEvent({
  id: 'follow-heotgan',
  title: { ko: '빈 헛간' },
  body: [{ ko: '문이 반쯤 열린 헛간에 둥지가 보인다.' }, { ko: '짚더미 뒤에서 무언가 부스럭거린다.' }],
  icon: { motif: 'coop', variant: 1 },
  acts: [1],
  choices: [
    {
      label: { ko: '엽전을 두고 알을 산다' },
      hint: { ko: '최대 체력이 는다' },
      cost: 12,
      outcome: [{ type: 'maxHp', add: 10 }],
      after: { ko: '따뜻한 알을 품에 넣었다.' },
    },
    {
      label: { ko: '둥지를 뒤진다' },
      hint: { ko: '반쯤은 엽전이 나온다' },
      outcome: [{ type: 'chance', p: 0.5, win: [{ type: 'coins', add: 20 }], lose: [{ type: 'hurt', pct: 0.15 }] }],
      after: { ko: '둥지가 엉망이 되었다.' },
    },
    {
      label: { ko: '짚더미를 걷어찬다' },
      hint: { ko: '싸움이 난다' },
      outcome: [{ type: 'fight' }],
      after: { ko: '닭들이 뛰쳐나왔다.' },
    },
    { label: { ko: '그냥 지나간다' }, outcome: [] },
  ],
});
