import { P } from '@/render/palette';
import { defineAlly } from '@/sim/registry';
import type { Ally, Enemy, HitSpec, PlayerCtx } from '@/sim/types';
import { alive, ar, biggest, gate, later } from '../skills/_lib';

/** 차전놀이가 ctx.mem 에 적는 것: 마지막으로 들이받은 닭(그 닭이 2초 안에 쓰러지면 이긴 것) */
export interface DriveMem {
  win?: {
    id: number;
    /** 대장닭이었나(1) */
    leader: number;
    flock: number;
    /** 그 닭의 마지막 자리(재주의 update 가 따라 적는다) */
    x: number;
    y: number;
    until: number;
    /** 이긴 뒤 다시 나온 동채가 들이받은 것인가(1) */
    w: number;
  };
}

/** 표적을 고르는 거리 · 동채의 수명 */
export const REACH = 520;
export const LIFE = 5;
const SPEED = 340;
const CLEAR_EVERY = 0.2;
const CLEAR_R = 34;
/** 표적의 몸 + 이만큼 안에 닿으면 들이받는다 */
const RAM_REACH = 30;
/** 5단계: 이긴 뒤 다시 나온 동채의 들이받기 배율 */
const AGAIN_MUL = 0.7;

/** 표적: (x, y) 둘레 520 안의 가장 가까운 대장닭, 없으면 가장 큰 닭 */
export function quarry(ctx: PlayerCtx, x: number, y: number): Enemy | null {
  return ctx.nearestEnemy(x, y, REACH, (e) => e.leader) ?? biggest(ctx, x, y, REACH);
}

/** 길 트기: 동채 둘레의 닭(표적 빼고)을 가는 방향의 옆(닭이 있는 쪽)으로 밀어낸다. 닭마다 0.6초에 한 번 */
function clearWay(ally: Ally, ctx: PlayerCtx, t: Enemy, hx: number, hy: number): void {
  const lv = ctx.level;
  const px = -hy;
  const py = hx;
  for (const e of ctx.enemiesIn(ally.x, ally.y, ar(ctx, CLEAR_R)).slice()) {
    if (e.dead || e === t || !gate(ctx, 'way', e.id, 0.6)) continue;
    const s = (e.x - ally.x) * px + (e.y - ally.y) * py >= 0 ? 1 : -1;
    const spec: HitSpec = { damage: lv >= 3 ? 9 : 6, element: 'moon', knockback: 260, dirX: px * s, dirY: py * s };
    // 3단계: 밀려난 닭이 넘어진다
    if (lv >= 3) spec.status = [{ id: 'stun', power: 1, duration: 0.5 }];
    ctx.hit(e, spec);
  }
}

/** 들이받는다. 기절 1초(4단계 1.6초), 4단계는 0.5초 뒤 그 자리에 내리꽂는다 */
function ram(ally: Ally, ctx: PlayerCtx, t: Enemy, hx: number, hy: number): void {
  const lv = ctx.level;
  const w = ally.data.w ?? 0;
  ctx.hit(t, {
    damage: 48 * (w === 1 ? AGAIN_MUL : 1),
    element: 'moon',
    knockback: 300,
    dirX: hx,
    dirY: hy,
    status: [{ id: 'stun', power: 1, duration: lv >= 4 ? 1.6 : 1 }],
  });
  ctx.fx('ring', t.x, t.y, { s: t.radius + RAM_REACH, c: P.moon });
  ctx.fx('dust', t.x, t.y, { s: 1.2, a: Math.atan2(hy, hx) });
  ctx.fx('shake', t.x, t.y, { s: 0.35 });
  ctx.fx('sfx', t.x, t.y, { str: 'jing' });
  (ctx.mem as DriveMem).win = { id: t.id, leader: t.leader ? 1 : 0, flock: t.flockId, x: t.x, y: t.y, until: ctx.time + 2, w };
  ally.data.done = 1;
  ally.anim = 'attack';
  ally.animT = 0;
  ally.life = 0.3;
  if (lv < 4) return;
  const id = t.id;
  const x0 = t.x;
  const y0 = t.y;
  later(ctx, 0.5, (c) => {
    const e = alive(c, id);
    const x = e !== null ? e.x : x0;
    const y = e !== null ? e.y : y0;
    const r = ar(c, 80);
    c.hitCircle(x, y, r, { damage: 16, element: 'moon', knockback: 160 });
    c.fx('ring', x, y, { s: r, c: P.moon });
    c.fx('dust', x, y, { s: r / 40 });
  });
}

/**
 * 동채(차전놀이). 표적(data.t)에게 곧장 달려가(초당 340, 소품을 돌아가지 않는다) 들이받는다.
 * 가는 길의 닭은 0.2초마다 옆으로 밀어낸다. 표적이 쓰러졌으면 같은 차례로 다시 고르고, 없으면 사라진다.
 * data: t(표적 id) · g(길 트기까지) · w(0 보통 · 1 이긴 뒤 다시 나온 것) · done(들이받았다).
 */
export default defineAlly({
  id: 'dongchae',
  name: { ko: '동채' },
  rig: 'dongchae',
  radius: 22,
  life: LIFE,
  brain(ally, ctx) {
    const d = ally.data;
    if ((d.done ?? 0) === 1) return;
    let t = alive(ctx, d.t ?? -1);
    if (t === null) {
      const pl = ctx.player;
      t = quarry(ctx, pl.x, pl.y);
      if (t === null) {
        ally.life = 0;
        return;
      }
      d.t = t.id;
    }
    let dx = t.x - ally.x;
    let dy = t.y - ally.y;
    const dist = Math.hypot(dx, dy);
    const hx = dist > 1e-6 ? dx / dist : 1;
    const hy = dist > 1e-6 ? dy / dist : 0;
    const reach = t.radius + RAM_REACH;
    if (dist > reach) {
      const step = Math.min(dist - reach * 0.5, SPEED * ctx.dt);
      ally.x += hx * step;
      ally.y += hy * step;
      dx = t.x - ally.x;
      dy = t.y - ally.y;
    }
    d.g = (d.g ?? 0) - ctx.dt;
    if (d.g <= 0) {
      d.g = CLEAR_EVERY;
      clearWay(ally, ctx, t, hx, hy);
    }
    if (Math.hypot(dx, dy) <= reach) ram(ally, ctx, t, hx, hy);
  },
});
