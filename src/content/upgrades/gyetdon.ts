import { defineMetaUpgrade } from '@/sim/registry';

/**
 * 곗돈. 특전 interest:n: 장 길목에 들어설 때 min(floor(엽전 × 0.1n), 15n) 을 더하고 장 고르기의 gains 에 적는다.
 * 엽전을 모아 들고 장에 가는 판을 만든다(무거운 전대와 맞물린다). 칸 5 는 비워 두고 6 에 선다.
 */
const COST = [2500, 5000, 9000];

export default defineMetaUpgrade({
  id: 'gyetdon',
  name: { ko: '곗돈' },
  desc: { ko: '장에 들 때 가진 엽전에 이자가 붙는다.' },
  detail: [{ ko: '가진 엽전의 10% · 20% · 30%' }, { ko: '한 번에 15 · 30 · 45까지' }],
  icon: { motif: 'knot' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  perk: 'interest',
  requires: { id: 'jupan', rank: 2 },
  at: [6, 3],
});
