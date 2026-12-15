import { defineEvent } from '@/sim/registry';

/**
 * 큰 깃털 하나 (story.md §3.6-36). 어미의 깃털이다. 굴에 끌고 가면 깃털 20닢 값이고, 사건이 주는 깃털 가운데 가장 크다.
 */
export default defineEvent({
  id: 'keungit',
  title: { ko: '큰 깃털 하나' },
  body: [{ ko: '뿌리에 깃털 하나가 걸려 있다.' }, { ko: '길이가 밤손님 키의 세 배다.' }, { ko: '아직 따뜻하다.' }],
  icon: { motif: 'feather', variant: 0 },
  acts: [5],
  weight: 1,
  choices: [
    {
      label: { ko: '덮고 쉰다' },
      hint: { ko: '체력을 넉넉히 되찾는다.' },
      outcome: [{ type: 'heal', pct: 0.45 }],
      after: { ko: '이불로 쓰니 넉넉하다. 품에 든 것 같다는 생각을 잠깐 했다.' },
    },
    {
      label: { ko: '끌고 간다' },
      hint: { ko: '깃털이 크게 는다. 굼떠진다.' },
      outcome: [
        { type: 'feathers', add: 20 },
        { type: 'mods', mods: [{ stat: 'moveSpeed', pct: -0.05 }], note: { ko: '큰 깃털을 끈다. 이동 속도 -5%' } },
      ],
      after: { ko: '굴 문에 들어갈지는 가서 생각하기로 한다.' },
    },
    {
      label: { ko: '깃대를 깎아 쓴다' },
      hint: { ko: '연장이 오른다. 손을 벤다.' },
      outcome: [{ type: 'weaponUp' }, { type: 'hurt', pct: 0.1 }],
      after: { ko: '깃대가 대들보만 하다. 깎는 데 한참 걸렸다.' },
    },
  ],
});
