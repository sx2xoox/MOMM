import { defineEvent } from '@/sim/registry';

/**
 * 뿌리 밑의 틈 (story.md §3.6-34). 어미의 기척. 거짓 새벽이 어디서 새는지 보여 준다.
 * 들여다보면 도감 「뒤척임」이 열린다. 빛을 덜어 가면 틈 안의 것이 뒤척이고 닭이 깬다.
 */
export default defineEvent({
  id: 'ppuriteum',
  title: { ko: '뿌리 밑의 틈' },
  body: [{ ko: '뿌리 밑 틈으로 누런 빛이 샌다.' }, { ko: '따뜻한 바람이 들고 난다. 숨소리 같다.' }],
  icon: { motif: 'sunegg', variant: 0 },
  acts: [5],
  weight: 1,
  choices: [
    {
      label: { ko: '몸을 녹인다' },
      hint: { ko: '체력을 되찾는다.' },
      outcome: [{ type: 'heal', pct: 0.35 }],
      after: { ko: '따뜻하다. 밤손님이 싫어할 빛인데 이건 싫지가 않다.' },
    },
    {
      label: { ko: '들여다본다' },
      hint: { ko: '눈이 부시다. 본 것은 남는다.' },
      outcome: [
        { type: 'hurt', pct: 0.1 },
        { type: 'lore', id: 'l.35.dwicheogim' },
        { type: 'feathers', add: 6 },
      ],
      after: { ko: '큰 깃털이 보였다. 오르락내리락한다. 숨을 쉰다.' },
    },
    {
      label: { ko: '빛을 덜어 간다' },
      hint: { ko: '피해가 는다. 닭이 덤빈다.' },
      outcome: [
        { type: 'mods', mods: [{ stat: 'damage', pct: 0.1 }], note: { ko: '덜어 온 빛. 모든 피해 +10%' } },
        { type: 'fight' },
      ],
      after: { ko: '등잔에 빛을 옮겨 담았다. 틈 안에서 무언가 뒤척였다.' },
    },
  ],
});
