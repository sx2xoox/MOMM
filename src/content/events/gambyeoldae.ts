import { defineEvent } from '@/sim/registry';

/**
 * 감별대의 갈림길 (story.md §3.4-28). 병아리 감별대가 굴의 갈림길이 되었다.
 * 수 쪽은 연장, 암 쪽은 체력, 가운데는 패와 싸움. 셋 다 값을 하나씩 치른다(체력 · 엽전 · 싸움).
 */
export default defineEvent({
  id: 'gambyeoldae',
  title: { ko: '감별대의 갈림길' },
  body: [
    { ko: '굴이 둘로 갈린다. 가운데 낡은 감별대가 있다.' },
    { ko: '왼쪽 팻말은 수, 오른쪽 팻말은 암이다.' },
    { ko: '기준은 적혀 있지 않다.' },
  ],
  icon: { motif: 'chick', variant: 1 },
  acts: [3],
  weight: 1,
  choices: [
    {
      label: { ko: '수 쪽으로 간다' },
      hint: { ko: '연장이 오른다. 길이 험하다.' },
      outcome: [{ type: 'weaponUp' }, { type: 'hurt', pct: 0.15 }],
      after: { ko: '수 쪽 길은 싸움닭들이 닦았다. 바닥이 전부 발톱 자국이다.' },
    },
    {
      label: { ko: '암 쪽으로 간다' },
      hint: { ko: '체력이 는다. 알 값을 문다.' },
      outcome: [
        { type: 'maxHp', add: 12 },
        { type: 'coins', add: -20 },
      ],
      after: { ko: '암 쪽 길은 둥지투성이다. 밟은 알은 값을 치렀다.' },
    },
    {
      label: { ko: '감별대를 넘어간다' },
      hint: { ko: '띠 패 한 장. 닭이 덤빈다.' },
      outcome: [{ type: 'card', rank: 'tti' }, { type: 'fight' }],
      after: { ko: '가운데 길에는 어느 쪽으로도 못 간 것들이 모여 있다.' },
    },
  ],
});
