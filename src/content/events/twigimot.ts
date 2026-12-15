import { defineEvent } from '@/sim/registry';

/**
 * 튀김옷 가게 (story.md §3.3-25). 닭들이 갑옷인 줄 알고 튀김옷을 입는다. 밤손님도 입을 수 있다.
 * 입는 말은 패 「핫바지」와 같은 셈이다(받는 피해 -1.5). 솥을 걷어차면 불 패 둘과 줄 선 닭들이 함께 온다.
 */
export default defineEvent({
  id: 'twigimot',
  title: { ko: '튀김옷 가게' },
  body: [{ ko: '닭들이 줄을 서서 튀김옷을 입고 나온다.' }, { ko: '갑옷인 줄 안다.' }, { ko: '줄 끝에 한 자리가 비어 있다.' }],
  icon: { motif: 'potlid', variant: 1 },
  acts: [2],
  weight: 1,
  choices: [
    {
      label: { ko: '줄을 서서 입는다' },
      hint: { ko: '덜 아프게 맞는다. 굼떠진다.' },
      outcome: [
        {
          type: 'mods',
          mods: [
            { stat: 'armor', add: 1.5 },
            { stat: 'moveSpeed', pct: -0.04 },
          ],
          note: { ko: '튀김옷. 받는 피해 -1.5, 이동 속도 -4%' },
        },
      ],
      after: { ko: '바삭하고 따뜻하다. 닭들이 이쪽을 다시 본다.' },
    },
    {
      label: { ko: '부스러기를 줍는다' },
      hint: { ko: '체력을 조금 되찾는다.' },
      outcome: [{ type: 'heal', pct: 0.2 }],
      after: { ko: '고소하다. 무슨 부스러기인지는 생각하지 않기로 한다.' },
    },
    {
      label: { ko: '기름 솥을 걷어찬다' },
      hint: { ko: '불 패 두 장. 줄이 덤빈다.' },
      outcome: [
        { type: 'card', rank: 'pi', suit: 'fire' },
        { type: 'card', rank: 'pi', suit: 'fire' },
        { type: 'fight' },
      ],
      after: { ko: '기름이 골목에 번졌다. 불도 번졌다. 줄도 번졌다.' },
    },
  ],
});
