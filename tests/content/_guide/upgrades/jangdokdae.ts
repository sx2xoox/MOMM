import { defineMetaUpgrade } from '@/sim/registry';

/** 장독대 · 몸 줄의 뿌리. 값은 round5(20 × 1.62^r) 를 표로 적었다(meta.md §3). 2시간이면 1~3단계를 든다. */
const COST = [20, 30, 50, 85, 140, 225, 360, 585, 950, 1535];

export default defineMetaUpgrade({
  id: 'guide-jangdokdae',
  name: { ko: '장독대' },
  desc: { ko: '어느 밤손님으로 나가도 체력이 는다.' },
  detail: [{ ko: '단계마다 최대 체력 +5. 10단계까지' }],
  icon: { motif: 'moonjar' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'maxHp', add: 5 * n }],
  at: [0, 0],
});
