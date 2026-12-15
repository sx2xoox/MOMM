import { defineEvent } from '@/sim/registry';

/**
 * 취한 도깨비 (story.md §3.1-5). 도깨비는 왼다리가 약하다는 옛말.
 * 아는 쪽(왼다리)은 이길 만하고, 오른다리는 어렵지만 이기면 패까지 얹어 준다. 묵을 사 주면 씨름을 잊는다.
 */
export default defineEvent({
  id: 'dokkaebissireum',
  title: { ko: '취한 도깨비' },
  body: [
    { ko: '도깨비가 길을 막고 샅바를 내민다. 술 냄새가 난다.' },
    { ko: '한 판 하고 가라고 한다.' },
    { ko: '닭이 울기 전에 끝내야 한다며 서두른다.' },
  ],
  icon: { motif: 'ssireum', variant: 1 },
  acts: [1, 2, 4, 5],
  weight: 1,
  choices: [
    {
      label: { ko: '왼다리를 건다' },
      hint: { ko: '이길 만하다. 연장이 오른다.' },
      outcome: [{ type: 'chance', p: 0.65, win: [{ type: 'weaponUp' }], lose: [{ type: 'hurt', pct: 0.15 }] }],
      after: { ko: '왼다리가 약하다는 소문이 있다. 소문은 대체로 맞는다.' },
    },
    {
      label: { ko: '오른다리를 건다' },
      hint: { ko: '어렵다. 이기면 패도 얻는다.' },
      outcome: [
        {
          type: 'chance',
          p: 0.3,
          win: [{ type: 'weaponUp' }, { type: 'card', rank: 'kkut' }],
          lose: [{ type: 'hurt', pct: 0.15 }],
        },
      ],
      after: { ko: '오른다리는 기둥 같다. 기둥도 가끔은 넘어간다.' },
    },
    {
      label: { ko: '메밀묵을 사 준다' },
      hint: { ko: '체력이 늘고 조금 쉰다.' },
      cost: 20,
      outcome: [
        { type: 'maxHp', add: 10 },
        { type: 'heal', pct: 0.1 },
      ],
      after: { ko: '도깨비는 묵을 좋아한다. 씨름은 잊었다.' },
    },
  ],
});
