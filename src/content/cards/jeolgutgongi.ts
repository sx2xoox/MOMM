import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 절굿공이 (cards.md §10). 재주 피해 +8% × 장수 */
export default defineCard({
  id: 'jeolgutgongi',
  name: { ko: '절굿공이' },
  desc: { ko: '재주 피해가 는다.' },
  detail: [{ ko: '장마다 재주 피해 +8%' }],
  suit: 'moon',
  rank: 'pi',
  // 방아 찧는 달토끼: 공이가 그림의 한가운데다
  icon: { motif: 'rabbit', variant: 1, tint: P.moon },
  mods: (n) => [{ stat: 'skillPower', pct: 0.08 * n }],
});
