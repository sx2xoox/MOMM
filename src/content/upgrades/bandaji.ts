import { defineMetaUpgrade } from '@/sim/registry';

/** 반닫이 · 셈 줄의 끝(황금알). 특전 startKkut: 판을 열면 풀린 열끗 셋 가운데 하나를 고른다(넘길 수 있다). */
export default defineMetaUpgrade({
  id: 'bandaji',
  name: { ko: '반닫이' },
  desc: { ko: '열끗 한 장을 골라 들고 나간다.' },
  detail: [{ ko: '판을 열 때 열끗 셋 가운데 하나를 고른다' }],
  icon: { motif: 'lock' },
  maxRank: 1,
  cost: () => 200,
  currency: 'eggs',
  perk: 'startKkut',
  requires: { id: 'gyetdon', rank: 1 },
  at: [7, 3],
});
