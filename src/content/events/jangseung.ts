import { defineEvent } from '@/sim/registry';

/**
 * 장승의 물음 (story.md §3.1-1). 이 게임의 물음을 길에서 직접 묻는다. 맞는 답은 없고, 모른다는 답만 탈이 없다.
 * 닭이 먼저냐 알이 먼저냐를 글자 그대로 묻는 곳은 여기 하나뿐이다(story.md §1.10).
 */
export default defineEvent({
  id: 'jangseung',
  title: { ko: '장승의 물음' },
  body: [
    { ko: '길가에 장승이 서 있다. 지나가려니 묻는다.' },
    { ko: '닭이 먼저냐, 알이 먼저냐.' },
    { ko: '답은 장승도 모른다. 채점은 그날 기분으로 한다.' },
  ],
  icon: { motif: 'jangseung', variant: 0 },
  weight: 1.2,
  choices: [
    {
      label: { ko: '닭이 먼저다' },
      hint: { ko: '재주가 오르거나 꿀밤을 맞는다.' },
      outcome: [{ type: 'chance', p: 0.5, win: [{ type: 'skillUp' }], lose: [{ type: 'hurt', pct: 0.12 }] }],
      after: { ko: '장승이 되묻는다. 그러면 그 닭은 어디서 났느냐.' },
    },
    {
      label: { ko: '알이 먼저다' },
      hint: { ko: '연장이 오르거나 꿀밤을 맞는다.' },
      outcome: [{ type: 'chance', p: 0.5, win: [{ type: 'weaponUp' }], lose: [{ type: 'hurt', pct: 0.12 }] }],
      after: { ko: '장승이 되묻는다. 그러면 그 알은 누가 낳았느냐.' },
    },
    {
      label: { ko: '모른다고 한다' },
      hint: { ko: '장승과 잠깐 서 있는다.' },
      outcome: [
        { type: 'heal', pct: 0.15 },
        { type: 'lore', id: 'l.09.jangseung' },
      ],
      after: { ko: '장승도 모른다고 했다. 둘이 한참 서 있었다.' },
    },
  ],
});
