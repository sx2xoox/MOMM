import { defineEvent } from '@/sim/registry';

/**
 * 깨다 만 병아리 (story.md §3.4-27). 줄탁동시. 밖에서 쪼아 줄 어미가 없다.
 * 쪼아 줄 때마다 도감 카운터 lore:l.27.jultak 이 오른다. 셋이 되면 굴에 병아리가 산다(도감 「굴의 병아리」).
 */
export default defineEvent({
  id: 'jultak',
  title: { ko: '깨다 만 병아리' },
  body: [
    { ko: '알에서 부리만 나와 있다. 더는 못 깨고 있다.' },
    { ko: '밖에서 쪼아 줄 어미가 없다.' },
    { ko: '부리가 이쪽을 향한다.' },
  ],
  icon: { motif: 'crackedegg', variant: 1 },
  acts: [3],
  weight: 0.8,
  choices: [
    {
      label: { ko: '밖에서 쪼아 준다' },
      hint: { ko: '병아리가 따라온다.' },
      outcome: [
        { type: 'feathers', add: 10 },
        { type: 'lore', id: 'l.27.jultak' },
      ],
      after: { ko: '병아리가 나왔다. 밤손님을 어미로 안다. 곤란하다.' },
    },
    {
      label: { ko: '껍데기를 덮어 준다' },
      hint: { ko: '곁에서 쉬어 간다.' },
      outcome: [{ type: 'heal', pct: 0.25 }],
      after: { ko: '껍데기를 덮어 주고 옆에 앉았다. 안에서 숨소리가 난다.' },
    },
    {
      label: { ko: '알째로 들고 간다' },
      hint: { ko: '밤참이다. 체력이 는다.' },
      outcome: [{ type: 'maxHp', add: 12 }],
      after: { ko: '밤참으로 삼았다. 밤손님은 원래 그러려고 닭장에 다닌다.' },
    },
  ],
});
