import { defineEvent } from '@/sim/registry';

/**
 * 달 빠진 우물 (story.md §3.1-3). 달이 빠졌으니 건져 본다.
 * 탈 없는 물 한 모금, 달 띠 패를 건 두레박, 엽전으로 사는 운 가운데 하나.
 */
export default defineEvent({
  id: 'umul',
  title: { ko: '달 빠진 우물' },
  body: [{ ko: '우물에 달이 빠져 있다.' }, { ko: '두레박은 멀쩡하고 줄은 좀 삭았다.' }],
  icon: { motif: 'well', variant: 1 },
  acts: [1, 2],
  weight: 1,
  choices: [
    {
      label: { ko: '물을 마신다' },
      hint: { ko: '체력을 되찾는다.' },
      outcome: [{ type: 'heal', pct: 0.25 }],
      after: { ko: '물맛이 달다. 달이 빠진 물이라 그런지도 모른다.' },
    },
    {
      label: { ko: '달을 건져 본다' },
      hint: { ko: '달 패를 건지거나 줄이 끊긴다.' },
      outcome: [{ type: 'chance', p: 0.5, win: [{ type: 'card', rank: 'tti', suit: 'moon' }], lose: [{ type: 'hurt', pct: 0.1 }] }],
      after: { ko: '두레박을 내렸다. 줄이 우는 소리를 냈다.' },
    },
    {
      label: { ko: '엽전을 던지고 빈다' },
      hint: { ko: '운이 조금 붙는다.' },
      cost: 15,
      outcome: [{ type: 'mods', mods: [{ stat: 'luck', add: 0.2 }], note: { ko: '우물에 빌었다. 운 +0.2' } }],
      after: { ko: '퐁당 소리가 났다. 달이 잠깐 일그러졌다.' },
    },
  ],
});
