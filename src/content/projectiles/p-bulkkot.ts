import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { HitSpec, PlayerCtx, StatusApply } from '@/sim/types';
import { ar, hasStatus, later } from '../skills/_lib';

const SMALL: HitSpec = { damage: 7, element: 'fire', knockback: 90, status: [{ id: 'burn', power: 2, duration: 3 }] };
const BIG: HitSpec = { damage: 10, element: 'fire', knockback: 200, status: [{ id: 'burn', power: 3, duration: 3 }] };
const AFTERGLOW: StatusApply[] = [{ id: 'burn', power: 2, duration: 2 }];
const SPARK: StatusApply[] = [{ id: 'burn', power: 2, duration: 2 }];

/** 불티 여섯 갈래를 (x, y) 에서 사방으로 튀긴다. 불꽃놀이 5단계 · 고싸움 3단계 */
export function bulti(ctx: PlayerCtx, x: number, y: number): void {
  for (let k = 0; k < 6; k++) {
    ctx.shoot({
      proj: 'p.bulti',
      x,
      y,
      angle: (k * Math.PI) / 3 + ctx.rng.range(-0.25, 0.25),
      speed: 260,
      range: 200,
      damage: 4,
      element: 'fire',
      pierce: 1,
      status: SPARK,
    });
  }
}

/**
 * 불꽃놀이의 폭죽. 쏘아 올려(0.7초) 닭 위에서 터진다. args[0] = 0 작은 것 · 1 큰 것(4단계).
 * 2단계: 터진 자리에 불이 남는다. 3단계: 범위에 불타는 닭이 있었으면 0.3초 뒤 한 번 더 터진다. 5단계: 큰 것이 불티 여섯으로 갈라진다.
 */
export default defineProjectile({
  id: 'p.bulkkot',
  look: { shape: 'wisp', color: P.wisp, core: P.white, trail: 'spark', glow: 0.7 },
  radius: 7,
  motion: { kind: 'lob', airtime: 0.7 },
  ghost: true,
  onExpire(p, ctx) {
    const big = p.args[0] === 1;
    const lv = ctx.level;
    const x = p.x;
    const y = p.y;
    const r = ar(ctx, big ? 110 : 60);
    // 3단계: 터지기 직전에 범위 안에 불타는 닭이 있었는가 (이번 불로 붙은 것은 치지 않는다)
    let hot = false;
    if (lv >= 3) for (const e of ctx.enemiesIn(x, y, r)) if (!e.dead && hasStatus(e, 'burn')) hot = true;
    ctx.hitCircle(x, y, r, big ? BIG : SMALL);
    ctx.fx('explode', x, y, { s: r, c: P.wisp, n: 0 });
    ctx.fx('spark', x, y, { n: big ? 14 : 8, c: P.wisp, s: big ? 1.6 : 1 });
    if (big) ctx.fx('shake', x, y, { s: 3 });
    if (lv >= 2) {
      ctx.zone({
        x,
        y,
        shape: { kind: 'circle', r: 46 },
        visual: 'fire',
        color: P.wisp,
        duration: 2.5,
        tick: 0.5,
        damage: 0.5,
        element: 'fire',
        status: AFTERGLOW,
      });
    }
    if (hot) {
      // 한 번 더 터지는 불은 큰 것이든 작은 것이든 둘레 60 이다
      later(ctx, 0.3, (c) => {
        const r2 = ar(c, 60);
        c.hitCircle(x, y, r2, { damage: 3, element: 'fire' });
        c.fx('explode', x, y, { s: r2 * 0.8, c: P.wisp, n: 0 });
      });
    }
    if (big && lv >= 5) bulti(ctx, x, y);
  },
});
