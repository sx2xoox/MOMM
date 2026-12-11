import { defineEvent } from '@/sim/registry';

/** 볕 든 쥐구멍 (story.md §3.1-15). 쥐구멍에도 볕 들 날 있다. 거짓 새벽이 쥐에게도 폐를 끼친다. */
export default defineEvent({
  id: 'jwigumeong',
  title: { ko: '볕 든 쥐구멍' },
  body: [{ ko: '쥐구멍에 볕이 들었다. 자정에 든 볕이다.' }, { ko: '쥐들이 이삿짐을 싼다.' }, { ko: '볕 들 날을 기다린 적은 없다고 한다.' }],
  icon: { motif: 'den', variant: 0 },
  acts: [1, 2, 3],
  weight: 1,
  choices: [
    {
      label: { ko: '짐을 날라 준다' },
      hint: { ko: '쥐가 삯을 치른다.' },
      outcome: [{ type: 'coins', add: 30 }],
      after: { ko: '쥐가 삯을 치렀다. 볕 안 드는 데로 간다고 했다.' },
    },
    {
      label: { ko: '쥐를 잡는다' },
      hint: { ko: '배가 찬다. 엽전이 달아난다.' },
      outcome: [
        { type: 'heal', pct: 0.3 },
        { type: 'coins', add: -15 },
      ],
      after: { ko: '한 마리를 잡았다. 나머지가 엽전을 물고 달아났다.' },
    },
    {
      label: { ko: '빈 구멍을 뒤진다' },
      hint: { ko: '패가 남았거나 덫이 남았다.' },
      outcome: [{ type: 'chance', p: 0.6, win: [{ type: 'card', rank: 'tti' }], lose: [{ type: 'hurt', pct: 0.1 }] }],
      after: { ko: '구멍은 생각보다 깊었다.' },
    },
  ],
});
