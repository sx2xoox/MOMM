import { defineEvent } from '@/sim/registry';

/**
 * 산신령의 연못 (story.md §3.1-9). 금도끼 은도끼. 정직하면 제 연장이 오르고, 금 것은 끝내 안 준다.
 * 옛이야기대로 바른 답에 값 없이 상을 주는 두 곳 가운데 하나다(다른 하나는 geoul).
 */
export default defineEvent({
  id: 'geumdokki',
  title: { ko: '산신령의 연못' },
  body: [
    { ko: '연못가에서 미끄러져 연장을 빠뜨렸다.' },
    { ko: '물에서 노인이 나와 금으로 된 연장을 내민다.' },
    { ko: '이것이 네 것이냐.' },
  ],
  icon: { motif: 'wave', variant: 0 },
  acts: [1, 3, 4],
  weight: 1,
  choices: [
    {
      label: { ko: '제 것이 아니다' },
      hint: { ko: '제 연장이 한 단계 오른다.' },
      outcome: [{ type: 'weaponUp' }],
      after: { ko: '노인이 제 연장을 닦아서 돌려주었다. 금 것은 도로 가져갔다.' },
    },
    {
      label: { ko: '제 것이다' },
      hint: { ko: '큰돈을 얻거나 혼이 난다.' },
      outcome: [{ type: 'chance', p: 0.4, win: [{ type: 'coins', add: 140 }], lose: [{ type: 'hurt', pct: 0.2 }] }],
      after: { ko: '노인은 이 수법을 오래 보았다. 가끔은 귀찮아서 그냥 준다.' },
    },
    {
      label: { ko: '은으로 된 것은 없나' },
      hint: { ko: '띠 패 한 장.' },
      outcome: [{ type: 'card', rank: 'tti' }],
      after: { ko: '노인이 한참 웃었다. 은 것은 없고 패는 있다고 했다.' },
    },
  ],
});
