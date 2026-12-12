import { defineEvent } from '@/sim/registry';

/** 닭 쫓던 개 (story.md §3.2-21). 닭 쫓던 개 지붕 쳐다보듯. 개를 올려 주면 속담이 끝나고 싸움이 시작된다. */
export default defineEvent({
  id: 'gae',
  title: { ko: '닭 쫓던 개' },
  body: [{ ko: '개가 지붕을 쳐다보고 있다.' }, { ko: '닭은 지붕 위에서 내려다보고 있다.' }, { ko: '둘 다 오래 그러고 있었던 얼굴이다.' }],
  icon: { motif: 'trail', variant: 1 },
  acts: [1],
  weight: 1,
  choices: [
    {
      label: { ko: '개를 지붕에 올려 준다' },
      hint: { ko: '띠 패 한 장. 닭이 내려온다.' },
      outcome: [{ type: 'card', rank: 'tti' }, { type: 'fight' }],
      after: { ko: '개가 묻어 둔 패를 파 주고 지붕에 올랐다. 닭이 내려온다.' },
    },
    {
      label: { ko: '같이 쳐다본다' },
      hint: { ko: '체력을 조금 되찾는다.' },
      outcome: [{ type: 'heal', pct: 0.2 }],
      after: { ko: '한참 쳐다보았다. 목은 아프고 마음은 편하다.' },
    },
    {
      label: { ko: '닭에게 돌을 던진다' },
      hint: { ko: '깃털이 떨어지거나 돌이 온다.' },
      outcome: [{ type: 'chance', p: 0.5, win: [{ type: 'feathers', add: 10 }], lose: [{ type: 'hurt', pct: 0.08 }] }],
      after: { ko: '돌을 던졌다. 개가 이쪽을 한번 쳐다보았다.' },
    },
  ],
});
