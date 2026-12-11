import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { PlayerCtx, StatusApply } from '@/sim/types';
import { ar, later, mark, markAt } from '../weapons/_lib';

/** 먹물이 떨어진 자리의 타격 */
const DROP_R = 46;
/** 4단계: 웅덩이 위에 또 뿌리면 둘레로 튀는 작은 먹물 */
const SPLASH = 4;
const SPLASH_MIN = 70;
const SPLASH_MAX = 100;
const SMALL_R = 30;
const SMALL_DROP = 3;
/** 5단계: 마를 때 솟구치는 피해 */
const SURGE = 20;
const CURSE: StatusApply[] = [{ id: 'curse', power: 0.1, duration: 2 }];
/**
 * 튀는 먹방울과 바닥에 남는 자국은 묽은 먹으로 그린다. 그림자 빛(P.shade)으로 칠하면 마른 자국이 바닥에 그대로 남아
 * 살아 있는 웅덩이(장판, 그림자 빛)와 갈리지 않았다(15초 싸움 뒤 둘레가 온통 푸른 얼룩).
 */
const STAIN = P.inkSoft;

/**
 * 지금 단계의 먹물 웅덩이 하나를 깐다(떨어지는 피해는 없다). 먹물통 각성(저주 걸린 닭이 쓰러진 자리)도 이것을 부른다.
 * 1단계 반지름 52 · 3초, 2단계부터 64 · 4초. 작은 먹물은 30 · 2초. 1초에 피해 5 · 둔화, 3단계부터 저주.
 * 5단계: 큰 웅덩이는 끝나는 시각에 그 자리에서 한 번 솟구친다(먹물통의 update 가 due 로 부른다).
 */
export function puddle(ctx: PlayerCtx, x: number, y: number, small = false): void {
  const lv = ctx.level;
  const z = ctx.zone({
    x,
    y,
    shape: { kind: 'circle', r: small ? SMALL_R : lv >= 2 ? 64 : 52 },
    visual: 'ink',
    color: P.shade,
    duration: small ? 2 : lv >= 2 ? 4 : 3,
    tick: 0.5,
    damage: 2.5,
    element: 'shadow',
    slow: 0.3,
    status: lv >= 3 ? CURSE : undefined,
  });
  const s = mark(ctx, 'pud', z);
  if (lv < 5 || small) return;
  later(ctx, s.until - ctx.time, (c) => {
    c.hitCircle(s.x, s.y, s.r, { damage: SURGE, element: 'shadow' });
    c.fx('ink', s.x, s.y, { n: 8, s: 1.2, c: STAIN });
    c.fx('ring', s.x, s.y, { s: s.r, c: P.shade });
  });
}

/**
 * 먹물통의 먹물. 0.45초 동안 던져 올라갔다가 떨어진다. 날아가는 동안은 맞지 않는다.
 * args = [먹물통 단계, 각성이면 1, 작은 먹물이면 1]. 떨어진 자리의 타격은 p.damage 가 아니라 단계별 기본 피해다.
 */
export default defineProjectile({
  id: 'p.inkblob',
  look: { shape: 'ink', color: P.shade, trail: 'ink' },
  radius: 8,
  motion: { kind: 'lob', airtime: 0.45 },
  onExpire(p, ctx) {
    if (p.args[2] === 1) {
      ctx.hitCircle(p.x, p.y, ar(ctx, SMALL_R), { damage: SMALL_DROP, element: 'shadow' });
      ctx.fx('ink', p.x, p.y, { n: 1, s: 0.6, c: STAIN });
      puddle(ctx, p.x, p.y, true);
      return;
    }
    const lv = ctx.level;
    // 새 웅덩이를 깔기 전에 본다: 이미 고인 웅덩이 위에 떨어졌는가
    const wet = lv >= 4 && markAt(ctx, 'pud', p.x, p.y) !== null;
    const base = lv >= 5 ? 9 : 7;
    ctx.hitCircle(p.x, p.y, ar(ctx, DROP_R), { damage: wet ? base * 2 : base, element: 'shadow', knockback: 40 });
    ctx.fx('ink', p.x, p.y, { n: wet ? 6 : 3, s: 1.2, c: STAIN });
    puddle(ctx, p.x, p.y);
    if (!wet) return;
    for (let i = 0; i < SPLASH; i++) {
      const a = ctx.rng.angle();
      const d = ctx.rng.range(SPLASH_MIN, SPLASH_MAX);
      ctx.shoot({
        proj: 'p.inkblob',
        x: p.x,
        y: p.y,
        angle: a,
        speed: 1,
        damage: 0,
        element: 'shadow',
        tx: p.x + Math.cos(a) * d,
        ty: p.y + Math.sin(a) * d,
        size: 0.6,
        args: [lv, p.args[1] ?? 0, 1],
      });
    }
  },
});
