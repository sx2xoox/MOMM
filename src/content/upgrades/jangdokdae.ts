import { P, mix } from '@/render/palette';
import { defineMetaUpgrade } from '@/sim/registry';

/** 장독대 · 몸 줄의 뿌리. 값은 round5(20 × 1.62^r) 를 표로 적었다(meta.md §3). 2시간이면 1~3단계를 든다. */
const COST = [20, 30, 50, 85, 140, 225, 360, 585, 950, 1535];

export default defineMetaUpgrade({
  id: 'jangdokdae',
  name: { ko: '장독대' },
  desc: { ko: '어느 밤손님으로 나가도 체력이 는다.' },
  detail: [{ ko: '단계마다 최대 체력 +3. 10단계까지' }],
  // 장독은 흰 달항아리가 아니라 검붉은 옹기다 (흰 바탕이면 푸른 유리 그릇으로 읽힌다)
  icon: { motif: 'moonjar', tint: mix(P.henBrown, P.ashDark, 0.5) },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'maxHp', add: 3 * n }],
  at: [0, 0],
});
