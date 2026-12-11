import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { hasStatus } from './_lib';

/**
 * 매운 연기 (cards.md §5). 불타는 닭에게 받는 피해가 준다(장마다 -6%).
 * 닭의 탄과 장판도 쏜 닭이 그 순간 불타고 있으면 줄어든다. 쏜 닭이 이미 쓰러졌으면 그대로 받는다.
 */
export default defineCard({
  id: 'maeunyeongi',
  name: { ko: '매운 연기' },
  desc: { ko: '불타는 닭은 눈이 매워 살살 친다.' },
  detail: [{ ko: '화상 걸린 닭에게 받는 피해 -6%' }, { ko: '장마다 -6%' }],
  suit: 'fire',
  rank: 'pi',
  icon: { motif: 'dambaetdae', variant: 1, tint: P.wisp },
  hooks: {
    modifyHurt(ctx, damage, attackerId) {
      const e = attackerId >= 0 ? ctx.world.getEnemy(attackerId) : null;
      if (e === null || e.dead || !hasStatus(e, 'burn')) return damage;
      return damage * (1 - 0.06 * ctx.level);
    },
  },
});
