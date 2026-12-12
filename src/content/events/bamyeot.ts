import { defineEvent } from '@/sim/registry';

/**
 * 밤 엿장수 (story.md §3.1-12). 패 한 장을 내놓고 더 나은 패를 받는 길이다. 어느 패가 나갈지는 엿장수 맘대로다.
 * 바꾸는 말은 쥔 패가 없으면 닫힌다(needs 'card'). 엿을 사면 줍는 범위가 판 끝까지 넓어진다.
 */
export default defineEvent({
  id: 'bamyeot',
  title: { ko: '밤 엿장수' },
  body: [
    { ko: '엿장수가 가위를 친다. 한밤에도 친다.' },
    { ko: '헌 것을 주면 엿을 준다고 한다.' },
    { ko: '무엇이 헌 것인지는 엿장수가 정한다.' },
  ],
  icon: { motif: 'taffy', variant: 1 },
  acts: [1, 2],
  weight: 1,
  choices: [
    {
      label: { ko: '엿을 산다' },
      hint: { ko: '낟알을 멀리서 줍는다.' },
      cost: 20,
      outcome: [{ type: 'mods', mods: [{ stat: 'pickupRadius', pct: 0.4 }], note: { ko: '엿이 붙었다. 줍는 범위 +40%' } }],
      after: { ko: '엿이 손에 붙었다. 낟알도 따라 붙는다.' },
    },
    {
      label: { ko: '패와 바꾼다' },
      hint: { ko: '한 장 내고 한 장 받는다.' },
      needs: 'card',
      outcome: [{ type: 'loseCard' }, { type: 'chance', p: 0.35, win: [{ type: 'card', rank: 'kkut' }], lose: [{ type: 'card', rank: 'tti' }] }],
      after: { ko: '엿장수 맘대로다. 가위가 두 번 울었다.' },
    },
    {
      label: { ko: '가위 장단만 듣는다' },
      hint: { ko: '걸음이 조금 빨라진다.' },
      outcome: [{ type: 'mods', mods: [{ stat: 'moveSpeed', pct: 0.04 }], note: { ko: '가위 장단. 이동 속도 +4%' } }],
      after: { ko: '장단이 발에 붙었다. 값은 받지 않았다.' },
    },
  ],
});
