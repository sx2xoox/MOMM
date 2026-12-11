import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

/** 거짓 새벽 한 번에 장마다 받는 엽전 */
const PAY = 6;
/** 길목마다 받는 횟수 */
const LIMIT = 4;

interface Mem {
  /** 지난번에 본 거짓 새벽 장판 id */
  seen?: number[];
  /** 이번 길목에 받은 횟수 */
  paid?: number;
  /** 지난번에 본 싸움터의 새벽 게이지 */
  dawn?: number;
}

function pay(ctx: PlayerCtx, m: Mem, x: number, y: number): void {
  const paid = m.paid ?? 0;
  if (paid >= LIMIT) return;
  m.paid = paid + 1;
  ctx.addCoins(PAY * ctx.level);
  ctx.fx('spark', x, y, { n: 8, c: P.gardenia });
}

/**
 * 우는 아이 젖 준다 (cards.md §12). 닭이 끝까지 울어 거짓 새벽이 터질 때마다 엽전 6닢(장마다 +6), 길목마다 4번까지.
 * 0.1초마다 두 가지를 본다.
 * - 닭의 편(team 1)에 새로 깔린 새벽 장판(visual 'dawn'). 우는 닭과 우두머리의 울음이 다 울리면 하나씩 깔린다(0.5초 간다).
 * - 울음 끊기 길목의 싸움터 새벽. 엔진은 게이지가 1 에 닿는 틱에 곧바로 0 으로 되돌리니, 차 있던 게이지가 줄어든 것을 그 순간으로 본다.
 *   길목을 넘겨 게이지를 비운 것(cleared)은 빼고, 우두머리 싸움의 게이지(우두머리 울음을 따라 오르내린다)는 장판으로만 센다.
 * 새벽 빛은 그대로 아프다. 피하는 것은 무적과 흘리기의 몫이다.
 */
export default defineCard({
  id: 'uneunai',
  name: { ko: '우는 아이 젖 준다' },
  desc: { ko: '거짓 새벽이 터질 때마다 엽전이 생긴다.' },
  detail: [{ ko: '닭이 끝까지 울면 엽전 +6' }, { ko: '새벽 빛은 그대로 아프다' }, { ko: '길목마다 4번까지. 장마다 +6' }],
  suit: 'luck',
  rank: 'tti',
  icon: { motif: 'beak', variant: 1, tint: P.gardenia },
  unlock: 'ach.uneunai',
  hooks: {
    onTick(ctx) {
      if (!ctx.every('d', 0.1)) return;
      const m = ctx.mem as Mem;
      const c = ctx.world.combat;
      const was = m.dawn ?? 0;
      m.dawn = c.dawn;
      if (c.objective === 'silence' && !c.cleared && was > 0 && c.dawn < was) pay(ctx, m, ctx.player.x, ctx.player.y);
      const seen = m.seen ?? [];
      const now: number[] = [];
      for (const z of ctx.world.zones) {
        if (z.dead || z.team !== 1 || z.visual !== 'dawn') continue;
        now.push(z.id);
        if (seen.indexOf(z.id) < 0) pay(ctx, m, z.x, z.y);
      }
      m.seen = now;
    },
  },
});
