import { defineMetaUpgrade } from '@/sim/registry';

/**
 * 망루. 특전 scout:n (Run.scout). 1: 경의 우두머리 길목에 그 우두머리가 보인다.
 * 2: 사냥 길목의 정예(eliteId)와 사건 길목의 사건(eventId) 이름까지. 칸 3 은 비워 두고 4 에 선다.
 */
const COST = [400, 3000];

export default defineMetaUpgrade({
  id: 'mangnu',
  name: { ko: '망루' },
  desc: { ko: '지도에서 앞일이 보인다.' },
  detail: [{ ko: '1단계: 경의 우두머리가 지도에 보인다' }, { ko: '2단계: 사냥의 정예와 사건 이름도 보인다' }],
  icon: { motif: 'eye' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  perk: 'scout',
  requires: { id: 'daenim', rank: 1 },
  at: [4, 2],
});
