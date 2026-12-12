import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { ar, later, mark, markAt } from '@/content/weapons/_lib';

/**
 * 먹물통의 웅덩이 하나를 (x, y) 에 깐다. 지금 단계를 따른다. small 이면 튄 먹물의 작은 웅덩이(반지름 30 · 2초).
 * 연장의 각성(부적 먹물)도 이것을 부른다. 웅덩이는 mem.pud 에 적는다(4단계 "웅덩이 위에 또 뿌리면").
 */
export function puddle(ctx: PlayerCtx, x: number, y: number, small: boolean): void {
  const L = ctx.level;
  const z = ctx.zone({
    x,
    y,
    shape: { kind: 'circle', r: small ? 30 : L >= 2 ? 64 : 52 },
    visual: 'ink',
    color: P.shade,
    duration: small ? 2 : L >= 2 ? 4 : 3,
    tick: 0.5,
    damage: 2.5,
    element: 'shadow',
    slow: 0.3,
    status: L >= 3 ? [{ id: 'curse', power: 0.1, duration: 2 }] : undefined,
  });
  const s = mark(ctx, 'pud', z);
  if (L < 5 || small) return;
  // 5단계: 웅덩이가 마르는 때 한 번 솟구친다. 연장 update 의 due(ctx) 가 때맞춰 부른다
  later(ctx, s.until - ctx.time, (c) => {
    c.hitCircle(s.x, s.y, s.r, { damage: 20, element: 'shadow' });
    c.fx('ink', s.x, s.y, { n: 8, c: P.shade });
  });
}

/**
 * 먹물 덩이. 던져서 0.45초 뒤에 떨어진다. args = [단계, 각성 1/0, 작은 먹물 1/0].
 * onExpire 의 ctx 는 쏜 연장의 것이라 mem · level 을 연장과 함께 쓴다.
 */
export default defineProjectile({
  id: 'verify-p.inkblob',
  look: { shape: 'ink', scale: 1.2, color: P.shade },
  radius: 8,
  motion: { kind: 'lob', airtime: 0.45 },
  onExpire(p, ctx) {
    if ((p.args[2] ?? 0) === 1) {
      ctx.hitCircle(p.x, p.y, ar(ctx, 30), { damage: 3, element: 'shadow' });
      puddle(ctx, p.x, p.y, true);
      return;
    }
    const L = ctx.level;
    // 4단계: 산 웅덩이 위에 떨어지면 두 배로 치고 작은 먹물 넷이 튄다
    const wet = L >= 4 && markAt(ctx, 'pud', p.x, p.y) !== null;
    const dmg = (L >= 5 ? 9 : 7) * (wet ? 2 : 1);
    ctx.hitCircle(p.x, p.y, ar(ctx, 46), { damage: dmg, element: 'shadow', knockback: 40 });
    puddle(ctx, p.x, p.y, false);
    if (!wet) return;
    for (let i = 0; i < 4; i++) {
      const a = ctx.rng.angle();
      const d = ctx.rng.range(70, 100);
      const tx = p.x + Math.cos(a) * d;
      const ty = p.y + Math.sin(a) * d;
      ctx.shoot({ proj: 'verify-p.inkblob', x: p.x, y: p.y, angle: a, speed: 1, damage: 0, element: 'shadow', tx, ty, size: 0.6, args: [L, p.args[1] ?? 0, 1] });
    }
  },
});
