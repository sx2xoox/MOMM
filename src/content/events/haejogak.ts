import { P } from '@/render/palette';
import { defineEvent } from '@/sim/registry';

/**
 * 떨어진 해 조각 (story.md §3.6-35). 해가 알이라는 것을 손에 쥐여 준다.
 * 쥐면 뜨겁고, 팔면 엽전이고, 맞춰 보면 이야기다(도감 「해 껍데기」).
 * 숯덩이 도안의 제 색은 도깨비불(찬 색)이라, 거짓 새벽의 빛으로 물들여 해 쪽 것으로 읽히게 했다.
 */
export default defineEvent({
  id: 'haejogak',
  title: { ko: '떨어진 해 조각' },
  body: [
    { ko: '뿌리 사이에 빛나는 조각이 박혀 있다.' },
    { ko: '뜨겁고 얇다. 알껍데기 같다.' },
    { ko: '위를 보아도 떨어져 나온 자리는 안 보인다.' },
  ],
  icon: { motif: 'ember', variant: 0, tint: P.dawn },
  acts: [5],
  weight: 1,
  choices: [
    {
      label: { ko: '쥐고 간다' },
      hint: { ko: '치명타가 는다. 손을 덴다.' },
      outcome: [
        { type: 'mods', mods: [{ stat: 'critChance', add: 0.06 }], note: { ko: '해 껍데기를 쥐었다. 치명타 확률 +6%' } },
        { type: 'hurt', pct: 0.12 },
      ],
      after: { ko: '손바닥이 익는다. 놓고 싶은데 손이 안 놓는다.' },
    },
    {
      label: { ko: '식혀서 챙긴다' },
      hint: { ko: '엽전으로 쳐 준다.' },
      outcome: [{ type: 'coins', add: 60 }],
      after: { ko: '식으니 엽전 빛이 난다. 엽전으로 쳐 주는 데가 있다.' },
    },
    {
      label: { ko: '제자리를 찾아 본다' },
      hint: { ko: '어디서 떨어졌는지 안다.' },
      outcome: [
        { type: 'lore', id: 'l.36.haekkeopdegi' },
        { type: 'feathers', add: 6 },
      ],
      after: { ko: '맞는 자리는 없었다. 이만한 알이 근처에 있다는 뜻이다.' },
    },
  ],
});
