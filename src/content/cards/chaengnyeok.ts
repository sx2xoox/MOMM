import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 책력 (cards.md §10). 재주 재사용 가속. 재사용 = 기본 ÷ (1 + 가속)이라 5장이면 ÷ 1.3 이다 */
export default defineCard({
  id: 'chaengnyeok',
  name: { ko: '책력' },
  desc: { ko: '재주가 빨리 돌아온다.' },
  detail: [{ ko: '장마다 재주 재사용 가속 +6%' }],
  suit: 'moon',
  rank: 'pi',
  icon: { motif: 'scroll', variant: 0, tint: P.moon },
  mods: (n) => [{ stat: 'skillHaste', add: 0.06 * n }],
});
