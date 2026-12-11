import { defineMetaUpgrade } from '@/sim/registry';

/**
 * 삼신상 · 몸 줄의 끝(황금알). 되살아나기 +1 씩. 일으키는 몫은 엔진이 정한다(REVIVE_SHARE 0.5, 2초 안 맞음).
 * 칸 6 은 비워 두고 7 에 선다. 이음줄은 빈칸 위로 지난다.
 */
const COST = [150, 300];

export default defineMetaUpgrade({
  id: 'samsinsang',
  name: { ko: '삼신상' },
  desc: { ko: '쓰러져도 한 번 더 일어난다.' },
  detail: [{ ko: '단계마다 되살아나기 +1. 2단계까지' }, { ko: '체력 50%로 일어나 2초 동안 안 맞는다' }],
  icon: { motif: 'incense' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'eggs',
  mods: (n) => [{ stat: 'revives', add: n }],
  requires: { id: 'yaktanggi', rank: 1 },
  at: [7, 0],
});
