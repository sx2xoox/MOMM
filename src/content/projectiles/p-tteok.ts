import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { PlayerCtx, StatusApply } from '@/sim/types';
import { ar, hasStatus } from '../weapons/_lib';

/** 떨어진 둘레 · 기본 피해. 튄 떡은 반지름 60 · 피해 40% */
const SMASH_R = 80;
const BOUNCE_R = 60;
const DAMAGE = 30;
const BOUNCE_MUL = 0.4;
/** 2단계: 떨어진 자리에서 이 안의 닭은 한가운데를 맞은 것이다 */
const CORE = 30;
const CORE_MUL = 1.3;
const STUN: StatusApply[] = [{ id: 'stun', power: 1, duration: 0.7 }];
/** 5단계: 잇달아 맞힐 때마다 피해 +6% · 반지름 +3%, 다섯 번까지 */
const COMBO_MAX = 5;
/** 각성: 기절한 닭을 찧으면 퍼지는 달빛 */
const MOON_R = 200;
const MOON_DAMAGE = 40;

interface Mem {
  combo?: number;
}

/** 지금 잇단 수(5단계부터). 떡의 피해와 반지름이 이것을 따라 커진다 */
export function combo(ctx: PlayerCtx): number {
  return ctx.level >= 5 ? ((ctx.mem as Mem).combo ?? 0) : 0;
}

/** 그 떡이 찧는 둘레(범위 스탯 포함). 떨어질 자리의 그림자도 이 크기로 보인다 */
export function smashR(ctx: PlayerCtx, bounced: boolean): number {
  return ar(ctx, (bounced ? BOUNCE_R : SMASH_R) * (1 + 0.03 * combo(ctx)));
}

/**
 * 떡메의 떡. 0.6초 동안 던져 올라갔다가 떨어지며 둘레를 찧는다. 날아가는 동안은 맞지 않는다.
 * args = [떡메 단계, 각성이면 1, 튄 떡이면 1]. 단계 · 각성 · 잇단 수는 쏜 연장의 손잡이(ctx)에서 읽는다.
 * 2단계 한가운데는 ×1.3 과 기절 · 3단계 눌어붙어 발을 잡는다 · 4단계 한 번 튀어 다시 찧는다 · 5단계 잇달아 맞히면 커진다.
 * 튄 떡은 한가운데 덤은 받지만 기절시키지 않고, 눌어붙지도 또 튀지도 않는다.
 * 각성: 찧기 앞에 둘레에 기절한 닭이 있었으면 찧은 뒤 달빛이 크게 퍼진다(한 번 찧을 때 한 번).
 */
export default defineProjectile({
  id: 'p.tteok',
  look: { shape: 'ricecake', scale: 1.5, color: P.white, core: P.moon, trail: 'none', spin: 4 },
  radius: 10,
  motion: { kind: 'lob', airtime: 0.6 },
  onExpire(p, ctx) {
    const lv = ctx.level;
    const bounced = p.args[2] === 1;
    const k = combo(ctx);
    const r = smashR(ctx, bounced);
    const base = DAMAGE * (bounced ? BOUNCE_MUL : 1) * (1 + 0.06 * k);
    const core = ar(ctx, CORE);
    // 맞히는 동안 다른 enemiesIn 이 같은 그릇을 쓰지 않게 옮겨 둔다
    const near = ctx.enemiesIn(p.x, p.y, r).slice();
    // 찧기 앞에 본다: 이 떡이 거는 기절은 세지 않는다
    const moon = ctx.awakened && near.some((e) => !e.dead && hasStatus(e, 'stun'));
    let hits = 0;
    for (const e of near) {
      if (e.dead) continue;
      const centre = lv >= 2 && Math.hypot(e.x - p.x, e.y - p.y) <= core;
      ctx.hit(e, {
        damage: centre ? base * CORE_MUL : base,
        element: 'moon',
        knockback: 180,
        dirX: e.x - p.x,
        dirY: e.y - p.y,
        status: centre && !bounced ? STUN : undefined,
      });
      hits++;
    }
    ctx.fx('shake', p.x, p.y, { s: bounced ? 0.15 : 0.3 });
    ctx.fx('dust', p.x, p.y, { s: r / 60 });
    if (!bounced) {
      const m = ctx.mem as Mem;
      if (lv >= 5) m.combo = hits > 0 ? Math.min(COMBO_MAX, (m.combo ?? 0) + 1) : 0;
      if (lv >= 3) {
        // 눌어붙은 떡: 피해 없이 발만 잡는다. 엔진이 범위 스탯을 곱하니 기본 반지름을 넘긴다
        ctx.zone({
          x: p.x,
          y: p.y,
          shape: { kind: 'circle', r: SMASH_R * (1 + 0.03 * k) },
          visual: 'web',
          color: P.white,
          duration: 2.5,
          tick: 0.5,
          damage: 0,
          slow: 0.6,
        });
      }
      if (lv >= 4) {
        ctx.shoot({
          proj: 'p.tteok',
          x: p.x,
          y: p.y,
          angle: p.angle,
          speed: 1,
          damage: 0,
          element: 'moon',
          tx: p.x,
          ty: p.y,
          args: [lv, ctx.awakened ? 1 : 0, 1],
        });
        ctx.fx('ring', p.x, p.y, { s: smashR(ctx, true), c: P.moon });
      }
    }
    if (moon) {
      const R = ar(ctx, MOON_R);
      ctx.hitCircle(p.x, p.y, R, { damage: MOON_DAMAGE, element: 'moon', knockback: 120 });
      ctx.fx('ring', p.x, p.y, { s: R, c: P.moon });
      ctx.fx('flash', p.x, p.y, { s: 0.2, c: P.moon });
    }
  },
});
