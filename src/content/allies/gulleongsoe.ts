import { turnToward } from '@/core/math';
import { P } from '@/render/palette';
import { defineAlly } from '@/sim/registry';
import type { Ally, Enemy, PlayerCtx, StatusApply } from '@/sim/types';
import { alive, ar, gate } from '../skills/_lib';

/** 굴렁쇠 재주가 ctx.mem 에 적는 것(재주의 update 가 적고, 굴렁쇠 두뇌가 읽는다) */
export interface HoopMem {
  /** 달리는 방향(단위 벡터). 밤손님의 속도를 초당 10 의 빠르기로 따라간다 */
  dx?: number;
  dy?: number;
  /** 걷고 있은 초 · 멈춰 있은 초 */
  mv?: number;
  st?: number;
  /** 3단계: 굴렁쇠가 최근에 맞힌 닭(맞힌 차례대로) */
  recent?: Array<{ id: number; t: number }>;
}

/** 꼴: 0 쉼 · 1 구름 · 2 놓임 · 3 누움 */
export const REST = 0;
export const ROLL = 1;
export const LOOSE = 2;
export const DOWN = 3;

const FOLLOW = 520;
const SIDE = 18;
const AHEAD = 64;
const HIT_EVERY = 0.25;
const LOOSE_EVERY = 0.2;
/** 4단계: 이만큼 굴리면 벼락이 감긴다 */
const WIND_AT = 2.5;
/** 감긴 굴렁쇠의 피해 · 둘레 배율 */
const WOUND_MUL = 1.25;
const WOUND_R = 1.15;
const SHOCK: StatusApply[] = [{ id: 'shock', power: 0.25, duration: 3, stacks: 2 }];
/** 3단계: 지난 이 초 안에, 이 거리 안에서 맞힌 다른 닭과 벼락으로 잇는다 */
const LINK_TIME = 1.5;
const LINK_RANGE = 220;
/** 벼락 피해(둘 다). 치기마다 건너뛰니 치기보다 작다 */
const LINK_DMG = 2;
/** 비기: 대장닭을 찾는 거리 · 꺾는 빠르기 · 닿는 거리 · 맴도는 빠르기와 시간 */
const SEEK = 420;
const TURN = 6;
const CATCH = 40;
const ORBIT_SPIN = 7;
const ORBIT_TIME = 2.5;

/** (gx, gy) 쪽으로 초당 speed 까지 다가간다 */
function follow(a: Ally, gx: number, gy: number, speed: number, dt: number): void {
  const dx = gx - a.x;
  const dy = gy - a.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.5) return;
  const step = Math.min(d, speed * dt);
  a.x += (dx / d) * step;
  a.y += (dy / d) * step;
}

/** 닭을 칠 때의 꼴: 감긴 굴렁쇠는 번개 꼴을 그대로 두고, 아니면 잠깐 불티를 튀긴다 */
function pulse(a: Ally, wound: boolean): void {
  if (wound) return;
  a.anim = 'attack';
  a.animT = 0;
}

/** 감긴 꼴 · 쉬는 꼴을 맞춘다 (치는 순간의 불티는 0.2초 동안 둔다) */
function pose(a: Ally, wound: boolean): void {
  if (wound) {
    if (a.anim !== 'windup') {
      a.anim = 'windup';
      a.animT = 0;
    }
    return;
  }
  if (a.anim === 'attack' && a.animT < 0.2) return;
  if (a.anim !== 'idle') {
    a.anim = 'idle';
    a.animT = 0;
  }
}

/** 3단계: 방금 맞힌 닭과, 지난 1.5초 안에 맞힌 220 안의 다른 닭 사이로 벼락이 건너뛴다 */
function link(ctx: PlayerCtx, e: Enemy): void {
  const m = ctx.mem as HoopMem;
  const rec = (m.recent ??= []);
  const now = ctx.time;
  while (rec.length > 0 && now - rec[0]!.t > LINK_TIME) rec.shift();
  let partner: Enemy | null = null;
  for (let i = rec.length - 1; i >= 0; i--) {
    const r = rec[i]!;
    if (r.id === e.id) continue;
    const o = alive(ctx, r.id);
    if (o !== null && Math.hypot(o.x - e.x, o.y - e.y) <= LINK_RANGE) {
      partner = o;
      break;
    }
  }
  const at = rec.findIndex((r) => r.id === e.id);
  if (at >= 0) rec.splice(at, 1);
  rec.push({ id: e.id, t: now });
  if (partner === null) return;
  const d = Math.hypot(e.x - partner.x, e.y - partner.y);
  ctx.fx('chain', partner.x, partner.y, { a: Math.atan2(e.y - partner.y, e.x - partner.x), s: d, c: P.violet });
  ctx.hit(e, { damage: LINK_DMG, element: 'shock' });
  if (!partner.dead) ctx.hit(partner, { damage: LINK_DMG, element: 'shock' });
}

/** 구르며 친다: 닿은 닭을 달리는 방향의 옆(닭이 있는 쪽)으로 밀어낸다 */
function strike(a: Ally, ctx: PlayerCtx, dx: number, dy: number, wound: boolean): void {
  const r = ar(ctx, 24) * (wound ? WOUND_R : 1);
  const px = -dy;
  const py = dx;
  const list = ctx.enemiesIn(a.x, a.y, r).slice();
  let hits = 0;
  for (const e of list) {
    if (e.dead) continue;
    const s = (e.x - a.x) * px + (e.y - a.y) * py >= 0 ? 1 : -1;
    ctx.hit(e, { damage: 4 * (wound ? WOUND_MUL : 1), element: 'shock', knockback: 180, dirX: px * s, dirY: py * s, status: SHOCK });
    hits++;
    if (ctx.level >= 3 && !e.dead) link(ctx, e);
  }
  if (hits > 0) {
    pulse(a, wound);
    ctx.fx('spark', a.x, a.y, { n: 3, c: P.violet });
  }
}

/** 놓인 굴렁쇠가 지나가며 친다. 한 번 놓일 때 닭마다 한 번 */
function sweep(a: Ally, ctx: PlayerCtx, wound: boolean): void {
  const d = a.data;
  const r = ar(ctx, 24) * (wound ? WOUND_R : 1);
  const key = `loose${a.id}`;
  const list = ctx.enemiesIn(a.x, a.y, r).slice();
  let hits = 0;
  for (const e of list) {
    if (e.dead || !gate(ctx, key, e.id, (d.t ?? 0) + 0.05)) continue;
    ctx.hit(e, { damage: 9 * (wound ? WOUND_MUL : 1), element: 'shock', status: SHOCK });
    hits++;
    if (ctx.level >= 3 && !e.dead) link(ctx, e);
  }
  if (hits > 0) {
    pulse(a, wound);
    ctx.fx('spark', a.x, a.y, { n: 4, c: P.violet });
  }
}

/** 비기: 맴돌던 대장닭 둘레를 돈다. 다 돌았거나 대장닭이 쓰러졌으면 false */
function orbit(a: Ally, ctx: PlayerCtx): boolean {
  const d = a.data;
  const e = alive(ctx, d.ot ?? -1);
  d.t = (d.t ?? 0) - ctx.dt;
  if (e === null || d.t <= 0) return false;
  d.oa = (d.oa ?? 0) + ORBIT_SPIN * ctx.dt;
  const R = e.radius + 20;
  a.x = e.x + Math.cos(d.oa) * R;
  a.y = e.y + Math.sin(d.oa) * R;
  d.g = (d.g ?? 0) - ctx.dt;
  if (d.g <= 0) {
    d.g = HIT_EVERY;
    ctx.hit(e, { damage: 7, element: 'shock', status: SHOCK });
    ctx.hitCircle(a.x, a.y, ar(ctx, 24), { damage: 4, element: 'shock' });
    pulse(a, (d.w ?? 0) === 1);
    ctx.fx('spark', e.x, e.y, { n: 3, c: P.violet });
  }
  return true;
}

/** 놓인 굴렁쇠가 한 틱 구른다. 막히면 방향을 뒤집는다. 비기면 가까운 대장닭 쪽으로 꺾다가 닿으면 맴돈다 */
function loose(a: Ally, ctx: PlayerCtx): void {
  const d = a.data;
  const dt = ctx.dt;
  const wound = (d.w ?? 0) === 1;
  if ((d.ot ?? -1) >= 0) {
    if (!orbit(a, ctx)) toDown(a);
    return;
  }
  let hx = d.hx ?? 1;
  let hy = d.hy ?? 0;
  if (ctx.awakened) {
    const lead = ctx.nearestEnemy(a.x, a.y, SEEK, (e) => e.leader);
    if (lead !== null) {
      const dist = Math.hypot(lead.x - a.x, lead.y - a.y);
      if (dist <= lead.radius + CATCH) {
        d.ot = lead.id;
        d.oa = Math.atan2(a.y - lead.y, a.x - lead.x);
        d.t = ORBIT_TIME;
        d.g = 0;
        ctx.fx('ring', lead.x, lead.y, { s: lead.radius + 20, c: P.violet });
        return;
      }
      const ang = turnToward(Math.atan2(hy, hx), Math.atan2(lead.y - a.y, lead.x - a.x), TURN * dt);
      hx = Math.cos(ang);
      hy = Math.sin(ang);
    }
  }
  const step = (d.v ?? 320) * dt;
  const nx = a.x + hx * step;
  const ny = a.y + hy * step;
  if (ctx.world.blocked(nx, ny, a.radius)) {
    hx = -hx;
    hy = -hy;
    ctx.fx('spark', a.x, a.y, { n: 2, c: P.violet });
  } else {
    a.x = nx;
    a.y = ny;
  }
  d.hx = hx;
  d.hy = hy;
  d.g = (d.g ?? 0) - dt;
  if (d.g <= 0) {
    d.g = LOOSE_EVERY;
    sweep(a, ctx, wound);
  }
  d.t = (d.t ?? 0) - dt;
  if (d.t <= 0) toDown(a);
}

function toDown(a: Ally): void {
  const d = a.data;
  d.mode = DOWN;
  d.t = 1.2;
  d.ot = -1;
  d.w = 0;
  a.anim = 'stun';
  a.animT = 0;
}

/**
 * 굴렁쇠. 밤손님 곁에 서 있다가, 밤손님이 달리면 앞(5단계 둘째는 뒤) 64 로 나가 구르며 닿은 닭을 옆으로 밀어낸다.
 * 2단계부터 밤손님이 서면 굴렁쇠만 굴러가 벽에 튕기고, 다 구르면 누웠다가 곁으로 돌아온다.
 * data: mode(0 쉼 · 1 구름 · 2 놓임 · 3 누움) · side(1 앞 · −1 뒤) · t(꼴마다의 시간) · g(치기까지) · r(구른 시간)
 *       hx · hy(놓인 방향) · v(놓인 빠르기) · w(감긴 채 놓였나) · ot(맴도는 대장닭 id) · oa(맴도는 각도).
 * 그림 꼴은 anim 으로 준다: 'stun' 누운 꼴 · 'windup' 감긴 꼴 · 'attack' 치는 순간의 불티.
 */
export default defineAlly({
  id: 'gulleongsoe',
  name: { ko: '굴렁쇠' },
  rig: 'gulleongsoe',
  radius: 14,
  life: 60,
  brain(ally, ctx) {
    const d = ally.data;
    const m = ctx.mem as HoopMem;
    const pl = ctx.player;
    const dt = ctx.dt;
    const side = d.side ?? 1;
    const dx = m.dx ?? Math.cos(pl.aim);
    const dy = m.dy ?? Math.sin(pl.aim);
    const lv = ctx.level;
    switch (d.mode ?? REST) {
      case REST: {
        // 밤손님 옆에 선다. 둘째 굴렁쇠는 반대쪽 옆
        follow(ally, pl.x - dy * SIDE * side, pl.y + dx * SIDE * side, FOLLOW, dt);
        pose(ally, false);
        if ((m.mv ?? 0) >= 0.3) {
          d.mode = ROLL;
          d.r = 0;
          d.g = 0;
        }
        break;
      }
      case ROLL: {
        follow(ally, pl.x + dx * AHEAD * side, pl.y + dy * AHEAD * side, FOLLOW, dt);
        d.r = (d.r ?? 0) + dt;
        const wound = lv >= 4 && d.r > WIND_AT;
        pose(ally, wound);
        d.g = (d.g ?? 0) - dt;
        if (d.g <= 0) {
          d.g = HIT_EVERY;
          strike(ally, ctx, dx, dy, wound);
        }
        if ((m.st ?? 0) < 0.15) break;
        if (lv < 2) {
          d.mode = REST;
          break;
        }
        // 서면 굴렁쇠만 굴러간다. 감긴 채 놓으면 더 빠르고 오래
        d.mode = LOOSE;
        d.hx = dx * side;
        d.hy = dy * side;
        d.v = wound ? 380 : 320;
        d.t = wound ? 2 : 1.4;
        d.w = wound ? 1 : 0;
        d.g = 0;
        d.ot = -1;
        break;
      }
      case LOOSE: {
        pose(ally, (d.w ?? 0) === 1);
        loose(ally, ctx);
        break;
      }
      default: {
        // 누움: 피해 없음. 다 누우면 다시 일어나 곁으로 굴러온다
        d.t = (d.t ?? 0) - dt;
        if (d.t <= 0) {
          d.mode = REST;
          ally.anim = 'idle';
          ally.animT = 0;
        }
      }
    }
  },
});
