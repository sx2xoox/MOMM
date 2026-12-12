import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';
import { ar, bonus } from '../weapons/_lib';

/** 5단계: 첫 타격 자리가 터지는 반지름 · 피해 */
const BLAST_R = 70;
const BLAST: StatusApply[] = [{ id: 'burn', power: 5, duration: 3 }];
/** 각성: 불타는 닭을 맞히면 남은 화상을 한꺼번에 터뜨리는 반지름 */
const POP_R = 90;
/** 각성: 터지는 불은 남은 화상의 이만큼(남은 초 × 세기 × 배) */
const POP_MUL = 2.5;

/**
 * 화승총의 탄. 곧고 아주 빠르다. 도깨비불의 푸른빛으로 그린다.
 * args = [단계, 각성(1/0), 첫 타격에 터졌는가(1/0)].
 * onHit: 대장닭 덤(2단계) · 각성의 화상 터뜨리기 · 쓰러뜨리면 덤 발 예약(4단계, 연장의 update 가 쏜다) · 첫 타격 자리 터짐(5단계).
 */
export default defineProjectile({
  id: 'p.slug',
  look: { shape: 'bead', scale: 1.2, color: P.wisp, core: P.white, trail: 'smoke', glow: 0.6 },
  radius: 7,
  motion: { kind: 'linear' },
  onHit(p, target, ctx) {
    const lv = p.args[0] ?? 1;
    // 터뜨릴 불은 이 탄이 무엇을 붙이기 전에 본다(각성한 탄은 화상을 싣지 않는다)
    const b = p.args[1] === 1 ? target.statuses.burn : undefined;
    const lit = b !== undefined && b.t > 0 ? b : null;
    if (lv >= 2 && target.leader && target.boss === null) bonus(ctx, target, p.damage * 0.6, 'fire');
    if (p.args[1] === 1) {
      if (lit !== null) {
        const r = ar(ctx, POP_R);
        ctx.hitCircle(target.x, target.y, r, { damage: lit.power * lit.t * POP_MUL, element: 'fire', raw: true, noProc: true });
        ctx.fx('explode', target.x, target.y, { s: r, c: P.wisp, n: 0 });
      }
      ctx.applyStatus(target, { id: 'burn', power: lit !== null ? 10 : 5, duration: 3 });
    }
    if (lv >= 4 && target.dead) (ctx.mem as { free?: number }).free = ctx.time + 0.35;
    if (lv >= 5 && p.args[2] !== 1) {
      p.args[2] = 1;
      const r = ar(ctx, BLAST_R);
      ctx.hitCircle(target.x, target.y, r, { damage: 20, element: 'fire', knockback: 160, status: BLAST, noProc: true });
      ctx.fx('explode', target.x, target.y, { s: r, c: P.wisp, n: 0 });
    }
  },
});
