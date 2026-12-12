import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { ar, lv } from './_lib';

const RANGE = 150;

/**
 * 섶 지고 불로 (cards.md §5). 손해 패: 받는 피해가 15% 늘고(장마다 +15%), 맞을 때마다 둘레 150 이 터진다(불 피해 45, 장마다 +45).
 * 맞은 뒤 무적 0.6초가 있어 1초에 한두 번이 한계다. 체력이 많은 밤손님일수록 값이 난다.
 */
export default defineCard({
  id: 'seopjigo',
  name: { ko: '섶 지고 불로' },
  desc: { ko: '맞으면 둘레가 터진다. 대신 더 아프게 맞는다.' },
  detail: [{ ko: '맞을 때 둘레 150에 불 피해 45' }, { ko: '받는 피해 +15%' }, { ko: '장마다 피해 +45, 받는 피해 +15%' }],
  suit: 'fire',
  rank: 'tti',
  icon: { motif: 'torch', variant: 2, tint: P.wisp },
  unlock: 'ach.heotgeoreum',
  hooks: {
    modifyHurt(ctx, damage) {
      return damage * (1 + 0.15 * ctx.level);
    },
    onHurt(ctx) {
      const pl = ctx.player;
      const r = ar(ctx, RANGE);
      ctx.hitCircle(pl.x, pl.y, r, {
        damage: lv(ctx, 45) * ctx.level,
        element: 'fire',
        knockback: 260,
        status: [{ id: 'burn', power: lv(ctx, 8), duration: 4 }],
      });
      ctx.fx('explode', pl.x, pl.y, { s: r, c: P.wisp });
    },
  },
});
