import { defineEvent } from '@/sim/registry';

/**
 * 거위 통행세 (story.md §3.1-8). 닭 아닌 가금은 이 거위 둘뿐이다(다른 사건에 오리나 칠면조를 내지 않는다).
 * 세를 내면 쉬어 가고, 돈통을 들고 뛰면 닭이 온다(그 경의 여느 무리). 닭은 아니라는데 사이는 좋다.
 */
export default defineEvent({
  id: 'geowi',
  title: { ko: '거위 통행세' },
  body: [{ ko: '거위 둘이 길목을 막고 통행세를 받는다.' }, { ko: '닭은 아니라고 한다. 묻기도 전에 그 말부터 한다.' }],
  icon: { motif: 'gate', variant: 0 },
  acts: [1, 4],
  weight: 1,
  choices: [
    {
      label: { ko: '통행세를 낸다' },
      hint: { ko: '편한 길에서 쉰다.' },
      cost: 25,
      outcome: [{ type: 'heal', pct: 0.3 }],
      after: { ko: '거위가 샛길을 일러 주었다. 물도 한 바가지 준다.' },
    },
    {
      label: { ko: '돈통을 들고 뛴다' },
      hint: { ko: '엽전을 얻는다. 닭이 온다.' },
      outcome: [{ type: 'coins', add: 40 }, { type: 'fight' }],
      after: { ko: '거위가 울었다. 닭이 왔다. 닭은 아니라더니 사이는 좋다.' },
    },
    {
      label: { ko: '값을 깎는다' },
      hint: { ko: '공짜로 지나거나 물린다.' },
      outcome: [{ type: 'chance', p: 0.5, win: [{ type: 'heal', pct: 0.3 }], lose: [{ type: 'hurt', pct: 0.1 }] }],
      after: { ko: '거위는 흥정을 오래 하지 않는다.' },
    },
  ],
});
