import { defineEvent } from '@/sim/registry';

/**
 * 덤비지 않는 암탉 (story.md §3.1-17). 품는 닭은 싸우지 않는다.
 * 어미의 작은 본이고 이야기의 첫 실마리다(도감 「품는 닭」). 알을 건드려야만 암탉이 일어선다.
 */
export default defineEvent({
  id: 'pumneundak',
  title: { ko: '덤비지 않는 암탉' },
  body: [
    { ko: '암탉 한 마리가 둥지에 앉아 있다.' },
    { ko: '밤손님을 보고도 일어나지 않는다. 덤비지도 않는다.' },
    { ko: '눈만 따라온다.' },
  ],
  icon: { motif: 'nest', variant: 0 },
  acts: [1, 3, 4],
  weight: 0.8,
  choices: [
    {
      label: { ko: '알을 빼 간다' },
      hint: { ko: '엽전이 된다. 암탉이 일어선다.' },
      outcome: [{ type: 'coins', add: 40 }, { type: 'fight' }],
      after: { ko: '암탉이 일어섰다. 일어서니 부를 닭이 많았다.' },
    },
    {
      label: { ko: '곁에 앉았다 간다' },
      hint: { ko: '조금 쉰다. 뭔가 알 것도 같다.' },
      outcome: [
        { type: 'heal', pct: 0.2 },
        { type: 'lore', id: 'l.10.pumneundak' },
      ],
      after: { ko: '한참 앉아 있었다. 암탉은 끝까지 안 일어났다.' },
    },
    {
      label: { ko: '꽁지깃을 하나 뽑는다' },
      hint: { ko: '깃털을 얻는다. 쪼인다.' },
      outcome: [
        { type: 'feathers', add: 8 },
        { type: 'hurt', pct: 0.08 },
      ],
      after: { ko: '암탉은 쪼기만 하고 일어나지 않았다. 알이 식을까 봐서다.' },
    },
  ],
});
