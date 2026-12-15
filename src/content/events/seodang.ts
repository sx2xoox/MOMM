import { defineEvent } from '@/sim/registry';

/**
 * 닭 서당 (story.md §3.5-31). 닭도 천자문을 뗀다. 배움에는 들킬 값이 붙는다.
 * 회초리를 훔치면 서당의 훈장(hunjang)이 학동을 거느리고 깬다: 사경의 이름난 닭을 집어 부른다(story.md §6-3 이 바란 것).
 */
export default defineEvent({
  id: 'seodang',
  title: { ko: '닭 서당' },
  body: [{ ko: '숲속 서당에서 글 읽는 소리가 난다.' }, { ko: '하늘 천 따 지 다음이 꼬끼오다.' }, { ko: '훈장은 졸고 있다.' }],
  icon: { motif: 'brush', variant: 1 },
  acts: [4],
  weight: 1,
  choices: [
    {
      label: { ko: '담 너머로 배운다' },
      hint: { ko: '재주가 오른다. 들키면 맞는다.' },
      outcome: [{ type: 'skillUp' }, { type: 'chance', p: 0.6, win: [], lose: [{ type: 'hurt', pct: 0.12 }] }],
      after: { ko: '천자문은 금방 뗐다. 닭도 떼는 책이다.' },
    },
    {
      label: { ko: '회초리를 훔친다' },
      hint: { ko: '연장이 오른다. 이름난 닭이 온다.' },
      outcome: [{ type: 'weaponUp' }, { type: 'fight', elite: true, enemy: 'hunjang' }],
      after: { ko: '회초리는 손에 잘 붙는다. 학동들이 책을 덮고 일어섰다.' },
    },
    {
      label: { ko: '맨 뒤에서 같이 존다' },
      hint: { ko: '체력을 되찾는다.' },
      outcome: [{ type: 'heal', pct: 0.3 }],
      after: { ko: '맨 뒷자리에서 졸았다. 서당은 원래 조는 데다.' },
    },
  ],
});
