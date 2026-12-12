import { defineEvent } from '@/sim/registry';

/** 닭싸움판 터 (story.md §3.2-20). 서열에 눌려 산 닭이 대장 잡는 법을 판다. */
export default defineEvent({
  id: 'ssaumpan',
  title: { ko: '닭싸움판 터' },
  body: [
    { ko: '닭싸움을 붙이던 자리다. 멍석이 그대로 깔려 있다.' },
    { ko: '늙은 싸움닭 하나가 판돈 통을 깔고 앉았다.' },
    { ko: '이쪽을 보지만 일어날 생각은 없다.' },
  ],
  icon: { motif: 'footprint', variant: 1 },
  acts: [1, 2],
  weight: 1,
  choices: [
    {
      label: { ko: '한 수 가르쳐 달란다' },
      hint: { ko: '대장닭을 더 세게 친다.' },
      cost: 25,
      outcome: [{ type: 'mods', mods: [{ stat: 'dmgVsLeader', pct: 0.12 }], note: { ko: '싸움닭의 한 수. 대장닭·우두머리 피해 +12%' } }],
      after: { ko: '대장의 급소를 일러 주었다. 쌓인 것이 많은 닭이다.' },
    },
    {
      label: { ko: '판돈 통을 뺏는다' },
      hint: { ko: '엽전을 얻는다. 닭이 덤빈다.' },
      outcome: [{ type: 'coins', add: 45 }, { type: 'fight' }],
      after: { ko: '싸움닭이 일어섰다. 은퇴는 오늘까지였다.' },
    },
    {
      label: { ko: '멍석에 앉아 쉰다' },
      hint: { ko: '체력을 조금 되찾는다.' },
      outcome: [{ type: 'heal', pct: 0.2 }],
      after: { ko: '나란히 앉았다. 서로 볼일이 없으니 편하다.' },
    },
  ],
});
