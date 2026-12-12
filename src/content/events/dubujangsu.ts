import { defineEvent } from '@/sim/registry';

/** 자정의 두부 장수 (story.md §3.1-16). 자정의 울음은 사람도 속였다. 두부 장수가 새벽인 줄 알고 나왔다. */
export default defineEvent({
  id: 'dubujangsu',
  title: { ko: '자정의 두부 장수' },
  body: [
    { ko: '두부 장수가 종을 치며 골목을 돈다.' },
    { ko: '닭이 울기에 새벽인 줄 알고 나왔다고 한다.' },
    { ko: '아직 자정이다. 두부는 따끈하다.' },
  ],
  icon: { motif: 'bell', variant: 1 },
  acts: [1, 2],
  weight: 1,
  choices: [
    {
      label: { ko: '두부를 산다' },
      hint: { ko: '체력을 되찾는다.' },
      cost: 15,
      outcome: [{ type: 'heal', pct: 0.3 }],
      after: { ko: '따끈한 두부다. 새벽에 먹을 것을 자정에 먹었다.' },
    },
    {
      label: { ko: '아직 밤이라고 일러 준다' },
      hint: { ko: '고맙다며 패를 준다.' },
      outcome: [{ type: 'card', rank: 'pi' }],
      after: { ko: '두부 장수는 하늘을 보더니 욕을 했다. 닭에게 한 욕이다.' },
    },
    {
      label: { ko: '두부 판을 들고 뛴다' },
      hint: { ko: '실컷 먹는다. 종소리에 닭이 깬다.' },
      outcome: [{ type: 'heal', pct: 0.5 }, { type: 'fight' }],
      after: { ko: '두부 장수가 종을 마구 쳤다. 닭이 그 소리에 깼다.' },
    },
  ],
});
