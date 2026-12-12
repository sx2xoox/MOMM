import { distToSegment2 } from '@/core/math';
import { P } from '@/render/palette';
import { defineWeapon } from '@/sim/registry';
import type { Enemy, PlayerCtx, StatusApply } from '@/sim/types';
import { due, later, shotMul } from './_lib';

/** 줄의 길이(사거리 스탯이 곱해진다) · 폭 */
const LEN = 560;
const WIDTH = 14;
/** 3단계: 여섯 번째 줄은 굵다 */
const THICK_WIDTH = 40;
const THICK_MUL = 2.5;
/** 2단계: 0.18초 뒤 같은 자리에서 한 번 더 떤다(피해 40%) */
const ECHO_AT = 0.18;
const ECHO_MUL = 0.4;
const STUN: StatusApply = { id: 'stun', power: 1, duration: 0.4 };
const SHOCK: StatusApply = { id: 'shock', power: 0.3, stacks: 3, duration: 4 };
/** 각성: 대장닭 · 우두머리에게 내리꽂는 벼락, 그 둘레 170 의 셋에게 번지는 벼락 */
const BOLT = 30;
const SPREAD = 170;
const SPREAD_N = 3;
const SPREAD_DAMAGE = 15;
const BOLT_STUN: StatusApply[] = [{ id: 'stun', power: 1, duration: 0.5 }];

/** 줄 위에 걸린 대장닭 · 우두머리 가운데 밤손님에게 가장 가까운 것. hitLine 과 같은 식으로 본다 */
function headOnString(ctx: PlayerCtx, x: number, y: number, a: number, len: number, width: number): Enemy | null {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const ex = x + c * len;
  const ey = y + s * len;
  const pl = ctx.player;
  let best: Enemy | null = null;
  let bd = Infinity;
  for (const e of ctx.enemiesIn(x + c * len * 0.5, y + s * len * 0.5, len / 2 + width / 2)) {
    if (e.dead || !(e.leader || e.boss !== null)) continue;
    const rr = width / 2 + e.radius;
    if (distToSegment2(e.x, e.y, x, y, ex, ey) > rr * rr) continue;
    const d = Math.hypot(e.x - pl.x, e.y - pl.y);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

/** 각성: 위에서 벼락을 내리꽂고, 둘레의 가까운 닭 셋에게 번진다 */
function bolt(ctx: PlayerCtx, t: Enemy, damage: number, ms: number): void {
  const x = t.x;
  const y = t.y;
  if (!t.dead) ctx.hit(t, { damage, element: 'shock', status: BOLT_STUN });
  ctx.fx('beam', x, y, { a: -Math.PI / 2, s: 320, c: P.violet, n: 14 });
  const others = ctx
    .enemiesIn(x, y, SPREAD)
    .filter((o) => o !== t && !o.dead)
    .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))
    .slice(0, SPREAD_N);
  for (const o of others) {
    const dx = o.x - x;
    const dy = o.y - y;
    ctx.fx('chain', x, y, { a: Math.atan2(dy, dx), s: Math.hypot(dx, dy), c: P.violet });
    ctx.hit(o, { damage: SPREAD_DAMAGE * ms, element: 'shock', noProc: true });
  }
}

/**
 * 거문고. 탄이 없다. 누르는 틱에 곧은 줄(벼락) 위의 닭이 다 맞는다. 날아가는 시간이 없고 벽과 소품을 지나간다.
 * 2단계 튕긴 줄이 한 번 더 떤다(밤손님이 움직여도 줄은 튕긴 자리에) · 3단계 여섯 번째 줄은 굵다 ·
 * 4단계 줄이 지나간 자리에 벼락이 남는다 · 5단계 감전.
 * 각성(벼락 맞을 놈): 대장닭이나 우두머리가 줄에 걸리면 위에서 벼락이 내리꽂혀 둘레로 번진다.
 * 다발 스탯은 피해로 받는다(덤 발 하나에 +15%). 혼자 있는 닭에게 1초에 22.0 → 30.8 → 38.5 → 46.5 → 53.5.
 */
export default defineWeapon({
  id: 'geomungo',
  name: { ko: '거문고' },
  desc: { ko: '줄을 튕기면 곧은 벼락이 지나간다.' },
  detail: [{ ko: '줄에 닿은 닭 모두에게 피해 22' }, { ko: '1초에 한 번 · 길이 560' }],
  element: 'shock',
  icon: { motif: 'geomungo' },
  held: 'geomungo',
  rate: 1,
  levels: [
    { desc: { ko: '튕긴 줄이 한 번 더 떤다.' } },
    { desc: { ko: '여섯 번째 줄은 굵다.' } },
    { desc: { ko: '줄이 지나간 자리에 벼락이 잠깐 남는다.' } },
    { desc: { ko: '줄에 걸린 닭이 감전된다.' } },
  ],
  awaken: {
    requires: 'byeorangnom',
    name: { ko: '벼락 거문고' },
    desc: { ko: '대장닭이 줄에 걸리면 벼락이 내리꽂힌다.' },
  },
  unlock: 'ach.teolkkeut',
  update(ctx) {
    due(ctx);
  },
  fire(ctx, ev) {
    const lv = ctx.level;
    const ms = shotMul(ctx);
    const thick = lv >= 3 && ev.shot % 6 === 0;
    const len = LEN * ctx.stat('range');
    const width = thick ? THICK_WIDTH : WIDTH;
    const damage = (lv >= 5 ? 26 : 22) * ms * (thick ? THICK_MUL : 1);
    const status: StatusApply[] = [];
    if (thick) status.push(STUN);
    if (lv >= 5) status.push(SHOCK);
    const { x, y, angle } = ev;
    // 줄 판정은 쏜 이의 자리에서 총구를 지나 끝까지 간다: 총구 안쪽에 바싹 붙은 닭도 줄에 걸린다(그림은 총구에서)
    const pl = ctx.player;
    const sx = pl.x;
    const sy = pl.y;
    const reach = len + Math.hypot(x - sx, y - sy);
    // 각성: 줄 위의 대장닭을 줄이 치기 전에 본다(줄에 쓰러져도 벼락은 그 자리에 떨어진다)
    const head = ctx.awakened ? headOnString(ctx, sx, sy, angle, reach, width) : null;
    ctx.hitLine(sx, sy, angle, reach, width, { damage, element: 'shock', knockback: 30, status: status.length > 0 ? status : undefined });
    ctx.fx('beam', x, y, { a: angle, s: len, c: P.violet, n: thick ? 24 : 9 });
    if (lv >= 2) {
      later(ctx, ECHO_AT, (c) => {
        c.hitLine(sx, sy, angle, reach, width, { damage: damage * ECHO_MUL, element: 'shock' });
        c.fx('beam', x, y, { a: angle, s: len, c: P.violet, n: thick ? 12 : 4 });
      });
    }
    if (lv >= 4) {
      // 엔진이 길이에 범위 스탯을 곱하니 미리 나눠, 남는 벼락이 튕긴 줄과 꼭 맞게 한다(폭은 범위를 따라 굵어진다)
      ctx.zone({
        x,
        y,
        angle,
        shape: { kind: 'line', len: len / ctx.stat('area'), width: 18 },
        visual: 'shock',
        color: P.violet,
        duration: 1.2,
        tick: 0.3,
        // 남는 벼락은 줄마다 겹친다: 줄을 건너는 닭이 한두 번 맞는 값으로 잡았다
        damage: 2 * ms,
        element: 'shock',
      });
    }
    if (head !== null) bolt(ctx, head, BOLT * ms * (thick ? THICK_MUL : 1), ms);
  },
});
