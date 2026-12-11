import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { PlayerCtx, StatusApply } from '@/sim/types';
import { later, mark } from '../weapons/_lib';

/** 뭉치는 날아가며 14 에서 26 으로 부푼다 */
const SWELL = 26 / 14;
const POISON: StatusApply[] = [{ id: 'poison', power: 0.6, stacks: 1, duration: 4 }];

/**
 * 담뱃대의 연기 구름 하나를 깐다. 뭉치가 멈춘 자리, 연기 범이 지나간 자리(small)에 쓴다.
 * 1단계 반지름 70 · 4초, 2단계부터 88 에 초당 6 씩 번진다. 범이 흘리는 구름은 54 · 2초.
 * 0.5초마다 피해 3(3단계부터 4) · 중독 한 겹, 3단계부터 둔화.
 * 5단계: 구름이 걷히는 시각에 안의 닭마다 쌓인 중독 겹 수만큼 한 번에 문다(담뱃대의 update 가 due 로 부른다).
 */
export function cloud(ctx: PlayerCtx, x: number, y: number, small = false): void {
  const lv = ctx.level;
  const z = ctx.zone({
    x,
    y,
    shape: { kind: 'circle', r: small ? 54 : lv >= 2 ? 88 : 70 },
    visual: 'poison',
    color: P.venom,
    duration: small ? 2 : 4,
    tick: 0.5,
    damage: lv >= 3 ? 4 : 3,
    element: 'poison',
    grow: !small && lv >= 2 ? 6 : undefined,
    slow: lv >= 3 ? 0.3 : undefined,
    status: POISON,
  });
  if (lv < 5) return;
  const s = mark(ctx, 'cl', z);
  later(ctx, s.until - ctx.time, (c) => {
    // 번진 구름은 처음보다 넓다: 걷히는 때의 반지름으로 본다
    const r = z.shape.kind === 'circle' ? z.shape.r : s.r;
    const inside = c.enemiesIn(z.x, z.y, r).slice();
    for (const e of inside) {
      const st = e.statuses.poison;
      if (e.dead || st === undefined || st.t <= 0 || st.stacks <= 0) continue;
      c.hit(e, { damage: st.stacks, element: 'poison', noProc: true });
    }
    c.fx('ring', z.x, z.y, { s: r, c: P.venom });
  });
}

/**
 * 담뱃대의 연기 뭉치. 느려지며 160쯤 나아가다 멈추고, 그 자리에 구름을 남긴다. 닿은 닭을 모두 지나간다.
 * args = [담뱃대 단계, 처음 반지름]. 날아가는 동안 14 에서 26 으로 부푼다.
 */
export default defineProjectile({
  id: 'p.puff',
  look: { shape: 'smoke', color: P.venom, trail: 'smoke' },
  radius: 14,
  motion: { kind: 'drag', drag: 2.2 },
  update(p) {
    if (!((p.args[1] ?? 0) > 0)) p.args[1] = p.radius;
    // age + life 는 처음 수명 그대로다(틱마다 하나는 늘고 하나는 준다)
    const k = Math.min(1, p.age / Math.max(1e-3, p.age + p.life));
    p.radius = p.args[1] * (1 + (SWELL - 1) * k);
  },
  onHit: () => false,
  onExpire(p, ctx) {
    cloud(ctx, p.x, p.y);
  },
});
