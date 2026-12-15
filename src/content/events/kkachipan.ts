import { defineEvent } from '@/sim/registry';

/**
 * 까치 노름판 (story.md §3.1-7). 엽전을 걸거나 패를 건다. 구경만 해도 개평(패 「개평」, 다시 뽑기)은 떨어진다.
 * 패를 거는 말은 쥔 패가 없으면 닫힌다(needs 'card', story.md §6-2 가 바라던 것).
 */
export default defineEvent({
  id: 'kkachipan',
  title: { ko: '까치 노름판' },
  body: [
    { ko: '까치 여럿이 둘러앉아 패를 돌린다.' },
    { ko: '판돈은 반짝이는 것이면 다 받는다.' },
    { ko: '자리가 하나 비어 있다.' },
  ],
  icon: { motif: 'magpie', variant: 1 },
  acts: [2, 4],
  weight: 1,
  choices: [
    {
      label: { ko: '엽전을 건다' },
      hint: { ko: '따면 네 곱이다.' },
      cost: 25,
      outcome: [{ type: 'chance', p: 0.45, win: [{ type: 'coins', add: 100 }], lose: [] }],
      after: { ko: '패를 깠다. 까치들이 한꺼번에 울었다.' },
    },
    {
      label: { ko: '패 한 장을 건다' },
      hint: { ko: '따면 열끗. 건 패는 못 찾는다.' },
      needs: 'card',
      outcome: [{ type: 'loseCard' }, { type: 'chance', p: 0.5, win: [{ type: 'card', rank: 'kkut' }], lose: [] }],
      after: { ko: '까치는 반짝이는 패를 좋아한다. 돌려줄 때는 덜 좋아한다.' },
    },
    {
      label: { ko: '구경만 한다' },
      hint: { ko: '개평을 얻는다.' },
      outcome: [{ type: 'card', id: 'gaepyeong' }],
      after: { ko: '구경만 하다 개평을 얻었다. 까치도 체면은 차린다.' },
    },
  ],
});
