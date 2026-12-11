import { defineEvent } from '@/sim/registry';

/**
 * 서낭당의 젯밥 (story.md §3.1-4). 남의 젯밥을 먹으면 배가 차고 운이 깎인다. 엽전을 얹으면 몸이 는다.
 * 서낭당은 셈이 밝다. 누구에게 올린 밥인지는 끝까지 말하지 않는다.
 */
export default defineEvent({
  id: 'seonangdang',
  title: { ko: '서낭당의 젯밥' },
  body: [
    { ko: '돌무더기 앞에 쌀밥 한 그릇이 놓여 있다.' },
    { ko: '김이 난다. 누가 방금 두고 갔다.' },
    { ko: '누구에게 올린 밥인지는 적혀 있지 않다.' },
  ],
  icon: { motif: 'incense', variant: 0 },
  acts: [1, 3, 4],
  weight: 1,
  choices: [
    {
      label: { ko: '밥을 먹는다' },
      hint: { ko: '배가 찬다. 운이 깎인다.' },
      outcome: [
        { type: 'heal', pct: 0.4 },
        { type: 'mods', mods: [{ stat: 'luck', add: -0.2 }], note: { ko: '남의 젯밥을 먹었다. 운 -0.2' } },
      ],
      after: { ko: '밥은 맛있었다. 돌무더기에서 돌 하나가 굴러떨어졌다.' },
    },
    {
      label: { ko: '엽전을 얹고 절한다' },
      hint: { ko: '체력이 는다.' },
      cost: 25,
      outcome: [{ type: 'maxHp', add: 12 }],
      after: { ko: '절을 했다. 누구에게 한 절인지는 모른다. 몸은 가볍다.' },
    },
    {
      label: { ko: '돌 하나를 얹는다' },
      hint: { ko: '조금 쉰다. 깃털을 줍는다.' },
      outcome: [
        { type: 'heal', pct: 0.1 },
        { type: 'feathers', add: 4 },
      ],
      after: { ko: '돌을 얹었다. 돌 틈에 낀 깃털은 삯으로 쳤다.' },
    },
  ],
});
