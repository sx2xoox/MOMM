import { defineMetaUpgrade } from '@/sim/registry';

/** 장독대. 단계마다 최대 체력이 는다. 살림의 기본형: 값, 단계, 보정. */
export default defineMetaUpgrade({
  id: 'guide-jangdokdae',
  name: { ko: '장독대' },
  desc: { ko: '어느 밤손님으로 나가도 체력이 는다.' },
  detail: [{ ko: '단계마다 최대 체력 +5' }, { ko: '값: 깃털 20 · 40 · 60' }],
  icon: { motif: 'moonjar' },
  maxRank: 3,
  cost: (rank) => 20 + 20 * rank,
  currency: 'feathers',
  mods: (rank) => [{ stat: 'maxHp', add: 5 * rank }],
  at: [0, 4],
});
