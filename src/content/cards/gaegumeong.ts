import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 개구멍 (cards.md §9). 회피가 다시 차는 시간 −6% 씩(−6 … −30%). */
export default defineCard({
  id: 'gaegumeong',
  name: { ko: '개구멍' },
  desc: { ko: '회피가 빨리 돌아온다.' },
  detail: [{ ko: '장마다 회피 재사용 -6%' }],
  suit: 'shadow',
  rank: 'pi',
  icon: { motif: 'den', tint: P.shade },
  mods: (n) => [{ stat: 'dashCooldown', pct: -0.06 * n }],
});
