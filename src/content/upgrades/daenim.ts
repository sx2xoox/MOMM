import { P } from '@/render/palette';
import { defineMetaUpgrade } from '@/sim/registry';

/**
 * 대님. 회피 재충전 배율 -4% 씩(작을수록 빠르다). 깊이 11 의 +20% 와 같은 pct 로 더해진다.
 * 도안의 발자국은 본디 붉은 닭 발자국이라, 밤손님의 걸음으로 읽히게 바람의 옥빛을 입힌다.
 */
const COST = [300, 700, 1600, 3600];

export default defineMetaUpgrade({
  id: 'daenim',
  name: { ko: '대님' },
  desc: { ko: '회피가 빨리 찬다.' },
  detail: [{ ko: '단계마다 회피 재충전 -2%. 4단계까지' }],
  icon: { motif: 'footprint', tint: P.jade },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'dashCooldown', pct: -0.02 * n }],
  requires: { id: 'galkwi', rank: 2 },
  at: [2, 2],
});
