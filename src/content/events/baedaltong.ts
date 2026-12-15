import { defineEvent } from '@/sim/registry';

/** 길에 놓인 배달통 (story.md §3.3-23). 누가 굴로 통닭을 시켰다. 열면 반은 밥이고 반은 싸움이다. 쿠폰은 굴에 남는다. */
export default defineEvent({
  id: 'baedaltong',
  title: { ko: '길에 놓인 배달통' },
  body: [
    { ko: '길 한가운데 배달통이 놓여 있다.' },
    { ko: '받는 곳에 굴이라고 적혀 있다.' },
    { ko: '누가 시켰는지는 서로 묻지 않기로 한다.' },
  ],
  icon: { motif: 'bundle', variant: 0 },
  acts: [2],
  weight: 1,
  choices: [
    {
      label: { ko: '열어 본다' },
      hint: { ko: '따뜻한 것이거나 성난 것이다.' },
      outcome: [{ type: 'chance', p: 0.55, win: [{ type: 'heal', pct: 0.35 }], lose: [{ type: 'fight' }] }],
      after: { ko: '뚜껑을 열었다. 아직 따뜻하다. 그게 문제일 때도 있다.' },
    },
    {
      label: { ko: '쿠폰만 챙긴다' },
      hint: { ko: '굴에서 깃털로 쳐 준다.' },
      outcome: [{ type: 'feathers', add: 9 }],
      after: { ko: '쿠폰이 아홉 장이다. 열 장이면 한 마리라고 적혀 있다.' },
    },
    {
      label: { ko: '무만 꺼내 먹는다' },
      hint: { ko: '체력을 조금 되찾는다.' },
      outcome: [{ type: 'heal', pct: 0.15 }],
      after: { ko: '무는 시원했다. 나머지는 도로 덮어 두었다.' },
    },
  ],
});
