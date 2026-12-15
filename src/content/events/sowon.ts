import { defineEvent } from '@/sim/registry';

/**
 * 지는 달 (story.md §3.1-14). 달은 하나를 주고 하나를 가져간다.
 * 닭을 조용히 시켜 달라는 것만은 못 들어준다. 달도 해에 밀리는 처지다(도감 「달의 대답」).
 */
export default defineEvent({
  id: 'sowon',
  title: { ko: '지는 달' },
  body: [{ ko: '달이 서쪽 산에 걸렸다. 곧 넘어간다.' }, { ko: '넘어가기 전에 하나는 들어준다고 한다.' }, { ko: '대신 하나를 가져간다.' }],
  icon: { motif: 'fullmoon', variant: 2 },
  acts: [4, 5],
  weight: 1,
  choices: [
    {
      label: { ko: '오래 버티게 해 달라' },
      hint: { ko: '체력이 는다. 엽전을 가져간다.' },
      outcome: [
        { type: 'maxHp', add: 15 },
        { type: 'coins', add: -25 },
      ],
      after: { ko: '달이 주머니를 조금 가볍게 하고 몸을 조금 무겁게 했다.' },
    },
    {
      label: { ko: '손이 늘게 해 달라' },
      hint: { ko: '재주가 오른다. 체력을 가져간다.' },
      outcome: [{ type: 'skillUp' }, { type: 'hurt', pct: 0.15 }],
      after: { ko: '달이 체력을 조금 덜어 가고 재주를 하나 얹었다.' },
    },
    {
      label: { ko: '닭을 조용히 시켜 달라' },
      hint: { ko: '달이 대답을 한다.' },
      outcome: [
        { type: 'lore', id: 'l.33.dal' },
        { type: 'feathers', add: 5 },
      ],
      after: { ko: '달은 한참 말이 없었다. 깃털 하나를 떨구고 넘어갔다.' },
    },
  ],
});
