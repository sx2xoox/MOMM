import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { lead } from '../skills/_lib';

/** 4단계: 다 돈 깡통이 닭을 찾는 둘레 */
const TOSS_REACH = 320;
const TOSS_AIR = 0.45;

/**
 * 달집: 쥐불놀이 비기. 던진 깡통이 떨어진 자리(던질 닭이 없으면 다 돈 자리)에 4초 동안 불이 탄다.
 * p.firetoss 와 같이 쓴다.
 */
export function daljip(ctx: PlayerCtx, x: number, y: number): void {
  ctx.zone({
    x,
    y,
    shape: { kind: 'circle', r: 84 },
    visual: 'fire',
    color: P.wisp,
    duration: 4,
    tick: 0.5,
    damage: 2,
    element: 'fire',
    status: [{ id: 'burn', power: 4, duration: 2 }],
  });
  ctx.fx('ember', x, y, { n: 10, c: P.wisp });
}

/**
 * 쥐불놀이의 깡통. 밤손님 둘레 62 를 돈다(args[0] = 시작 각도). 닭을 몇이든 지나가며 태운다.
 * 4단계부터는 다 돈 깡통을 둘레 320 안의 가장 가까운 닭에게 던진다(p.firetoss). 비기면 던질 닭이 없을 때 그 자리에 달집을 놓는다.
 */
export default defineProjectile({
  id: 'p.firecan',
  look: { shape: 'flame', color: P.wisp, core: P.white, trail: 'ember', glow: 0.6 },
  radius: 9,
  motion: { kind: 'orbit', radius: 62, angVel: 5.4 },
  ghost: true,
  // 도는 깡통은 닳지 않는다
  onHit: () => false,
  onExpire(p, ctx) {
    if (ctx.level < 4) return;
    const e = ctx.nearestEnemy(p.x, p.y, TOSS_REACH);
    if (e === null) {
      if (ctx.awakened) daljip(ctx, p.x, p.y);
      return;
    }
    const at = lead(e, TOSS_AIR);
    ctx.shoot({
      proj: 'p.firetoss',
      x: p.x,
      y: p.y,
      angle: Math.atan2(at.y - p.y, at.x - p.x),
      speed: 0,
      damage: 0,
      tx: at.x,
      ty: at.y,
    });
    ctx.fx('ember', p.x, p.y, { n: 4, c: P.wisp });
  },
});
