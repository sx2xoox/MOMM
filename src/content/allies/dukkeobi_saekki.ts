import { P } from '@/render/palette';
import { defineAlly } from '@/sim/registry';
import type { Ally, PlayerCtx } from '@/sim/types';
import { alive, ar, lv } from '../weapons/_lib';

/** 닭을 찾는 거리 */
const SEEK = 420;
/** 한 번 뛰는 시간 · 쉬는 시간 · 뛰는 빠르기 */
const HOP = 0.3;
const REST = 0.2;
const SPEED = 250;
/** 닭 몸에 이만큼 닿으면 터진다 */
const TOUCH = 12;
const BURST_R = 70;

/** 둘레 70 을 독으로 터뜨리고 사라진다 */
function burst(ally: Ally, ctx: PlayerCtx): void {
  const r = ar(ctx, BURST_R);
  ctx.hitCircle(ally.x, ally.y, r, {
    damage: lv(ctx, 14),
    element: 'poison',
    status: [{ id: 'poison', power: lv(ctx, 0.8), stacks: 5, duration: 5 }],
  });
  ctx.fx('ring', ally.x, ally.y, { s: r, c: P.venom });
  ctx.fx('ink', ally.x, ally.y, { s: 0.6, c: P.venom });
  ally.anim = 'attack';
  ally.animT = 0;
  ally.life = 0;
}

/**
 * 새끼 두꺼비(두꺼비의 고유 재주). 420 안의 가장 가까운 닭에게 0.3초 뛰고 0.2초 쉰다.
 * 닭에 닿거나 수명이 다하기 직전에 둘레 70 을 독으로 터뜨린다. 체력이 없어 맞지 않는다.
 * data: t(이번 뜀이나 쉼의 남은 초) · j(1 이면 뛰는 중) · k(쫓는 닭의 id, 없으면 -1).
 */
export default defineAlly({
  id: 'dukkeobi_saekki',
  name: { ko: '새끼 두꺼비' },
  rig: 'dukkeobi_saekki',
  radius: 9,
  life: 6,
  brain(ally, ctx) {
    const d = ally.data;
    let t = alive(ctx, d.k ?? -1);
    if ((t !== null && Math.hypot(t.x - ally.x, t.y - ally.y) <= t.radius + TOUCH) || ally.life < 0.05) {
      burst(ally, ctx);
      return;
    }
    d.t = (d.t ?? 0) - ctx.dt;
    if (d.j === 1 && t === null) {
      // 뛰던 닭이 쓰러졌다: 쉬지 않고 다음 닭을 고른다
      d.j = 0;
      d.t = 0;
    }
    if (d.t <= 0) {
      if (d.j === 1) {
        d.j = 0;
        d.t = REST;
      } else {
        t = ctx.nearestEnemy(ally.x, ally.y, SEEK);
        d.k = t !== null ? t.id : -1;
        d.j = t !== null ? 1 : 0;
        d.t = t !== null ? HOP : REST;
      }
    }
    if (d.j !== 1 || t === null) return;
    const dx = t.x - ally.x;
    const dy = t.y - ally.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.5) return;
    const step = Math.min(dist, SPEED * ctx.dt);
    ally.x += (dx / dist) * step;
    ally.y += (dy / dist) * step;
  },
});
