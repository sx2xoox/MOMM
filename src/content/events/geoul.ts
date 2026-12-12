import { defineEvent } from '@/sim/registry';

/**
 * 얼굴 없는 거울 (story.md §3.4-29). 달걀귀신의 거울이다. 그려 넣는 얼굴대로 판의 성격이 바뀐다.
 * 셋 다 값이 없고 셋 다 다르다. 최대 체력을 깎는 결과가 없어서 성난 얼굴은 mods 로 적었다(story.md §6-5).
 */
export default defineEvent({
  id: 'geoul',
  title: { ko: '얼굴 없는 거울' },
  body: [{ ko: '굴 벽에 거울이 걸려 있다.' }, { ko: '비친 얼굴에 눈도 코도 입도 없다.' }, { ko: '곁에 붓과 먹이 놓여 있다.' }],
  icon: { motif: 'mirror', variant: 1 },
  acts: [3],
  weight: 1,
  choices: [
    {
      label: { ko: '웃는 얼굴을 그린다' },
      hint: { ko: '운이 붙는다.' },
      outcome: [{ type: 'mods', mods: [{ stat: 'luck', add: 0.3 }], note: { ko: '웃는 얼굴. 운 +0.3' } }],
      after: { ko: '거울 속 얼굴이 웃는다. 그린 것보다 조금 더 웃는다.' },
    },
    {
      label: { ko: '성난 얼굴을 그린다' },
      hint: { ko: '피해가 는다. 체력이 준다.' },
      outcome: [
        {
          type: 'mods',
          mods: [
            { stat: 'damage', pct: 0.1 },
            { stat: 'maxHp', add: -10 },
          ],
          note: { ko: '성난 얼굴. 모든 피해 +10%, 최대 체력 -10' },
        },
      ],
      after: { ko: '거울 속 얼굴이 노려본다. 그린 것보다 조금 더 성났다.' },
    },
    {
      label: { ko: '거울을 돌려놓는다' },
      hint: { ko: '그림자 패 한 장.' },
      outcome: [{ type: 'card', rank: 'tti', suit: 'shadow' }],
      after: { ko: '거울 뒤에 패 한 장이 붙어 있다. 누가 숨겨 둔 것이다.' },
    },
  ],
});
