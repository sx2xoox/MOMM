import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { Enemy, PlayerCtx, StatusApply } from '@/sim/types';
import { ar, due, gate, later, moving } from './_lib';

/** 얼음길 한 칸: 자리 · 반지름(범위 스탯을 곱한 값) · 꺼지는 시각 */
interface Spot {
  x: number;
  y: number;
  r: number;
  until: number;
}

interface Mem {
  trail?: Spot[];
  /** 미끄러짐 0..1 과 지금 걸어 둔 단(0.25 단위) */
  g?: number;
  gq?: number;
  /** 달리던 방향(천천히 지금 방향을 따라간다) */
  rx?: number;
  ry?: number;
  /** 4단계: 회피가 빨리 차는 중인가 */
  pad?: boolean;
  /** 5단계: 이번에 볼 칸의 짝 */
  par?: number;
  /** 비기: 다음 고리를 찾기 시작하는 때 */
  loopAt?: number;
}

const LAY_EVERY = 0.2;
const TRAIL_MAX = 24;
const CHILL: StatusApply[] = [{ id: 'chill', power: 0.08, duration: 3 }];
const CHILL_HARD: StatusApply[] = [{ id: 'chill', power: 0.15, duration: 3 }];
const SPIKE: StatusApply[] = [{ id: 'chill', power: 0.5, duration: 3 }];
const COS60 = 0.5;
/** 달리던 방향이 지금 방향을 따라가는 빠르기(초당). 크게 둥글게 도는 것은 꺾는 것으로 치지 않는다 */
const FOLLOW = 6;
const GLIDE_RATE = 0.4;
const GLIDE_MAX = 0.2;
const PAD_REACH = 36;
const SLIDE_MIN = 20;
const SLIDE_FORCE = 170;
const LOOP_REACH = 34;
const LOOP_MIN_AGE = 6;
const LOOP_AREA = 6000;
const LOOP_REST = 4;

/** 밤손님 발밑에 얼음길 한 칸을 깐다 */
function lay(ctx: PlayerCtx, trail: Spot[]): void {
  const pl = ctx.player;
  const hard = ctx.level >= 3;
  const base = hard ? 36 : 26;
  const z = ctx.zone({
    x: pl.x,
    y: pl.y,
    shape: { kind: 'circle', r: base },
    visual: 'frost',
    color: P.ice,
    duration: 2.5,
    tick: 0.5,
    damage: 0.7,
    element: 'frost',
    status: hard ? CHILL_HARD : CHILL,
    slow: 0.3,
  });
  trail.push({ x: z.x, y: z.y, r: z.shape.kind === 'circle' ? z.shape.r : base, until: ctx.time + z.duration });
  if (trail.length > TRAIL_MAX) trail.shift();
}

/** 미끄러짐: 한쪽으로 달릴수록 빨라지고, 서거나 크게 꺾으면 처음부터 다시 민다 */
function glide(ctx: PlayerCtx, m: Mem): void {
  const pl = ctx.player;
  if (pl.dashT <= 0) {
    const sp = Math.hypot(pl.vx, pl.vy);
    if (sp < 0.3 * ctx.stat('moveSpeed')) {
      m.g = 0;
      m.rx = undefined;
    } else {
      const cx = pl.vx / sp;
      const cy = pl.vy / sp;
      if (m.rx === undefined || m.ry === undefined || cx * m.rx + cy * m.ry < COS60) {
        // 처음 미는 것이거나 크게 꺾었다
        if (m.rx !== undefined) m.g = 0;
        m.rx = cx;
        m.ry = cy;
      } else {
        m.g = Math.min(1, (m.g ?? 0) + GLIDE_RATE * ctx.dt);
        const k = Math.min(1, FOLLOW * ctx.dt);
        const rx = m.rx + (cx - m.rx) * k;
        const ry = m.ry + (cy - m.ry) * k;
        const l = Math.hypot(rx, ry) || 1;
        m.rx = rx / l;
        m.ry = ry / l;
      }
    }
  }
  const q = Math.floor((m.g ?? 0) * 4) / 4;
  if (q === (m.gq ?? 0)) return;
  if (q > (m.gq ?? 0)) ctx.fx('dust', pl.x, pl.y, { s: 0.5, c: P.ice });
  m.gq = q;
  ctx.setMods('g', q > 0 ? [{ stat: 'moveSpeed', pct: GLIDE_MAX * q }] : []);
}

/** 4단계: 제 얼음길(가장 새것 셋은 빼고) 위에 서 있으면 회피가 빨리 찬다 */
function pad(ctx: PlayerCtx, m: Mem, trail: Spot[]): void {
  const pl = ctx.player;
  let on = false;
  for (let i = 0; i < trail.length - 3; i++) {
    const s = trail[i];
    if (Math.hypot(pl.x - s.x, pl.y - s.y) <= PAD_REACH) {
      on = true;
      break;
    }
  }
  if (on === (m.pad ?? false)) return;
  m.pad = on;
  ctx.setMods('d', on ? [{ stat: 'dashCooldown', mult: 0.6 }] : []);
}

/** 5단계: 얼음길 위를 달려들던 닭이 제 가던 쪽으로 미끄러진다. 칸을 하나 걸러 하나씩 본다 */
function slide(ctx: PlayerCtx, m: Mem, trail: Spot[]): void {
  m.par = (m.par ?? 0) ^ 1;
  for (let i = m.par; i < trail.length; i += 2) {
    const s = trail[i];
    for (const e of ctx.enemiesIn(s.x, s.y, s.r)) {
      if (e.dead || e.boss !== null) continue;
      const v = Math.hypot(e.vx, e.vy);
      if (v <= SLIDE_MIN || !gate(ctx, 'slide', e.id, 0.8)) continue;
      ctx.knock(e, e.vx / v, e.vy / v, SLIDE_FORCE);
    }
  }
}

function inside(poly: Spot[], x: number, y: number): boolean {
  let yes = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) yes = !yes;
  }
  return yes;
}

/** 비기: 밤손님이 오래된 제 길로 돌아와 고리가 닫혔으면 그 안의 닭이 다 언다 */
function loop(ctx: PlayerCtx, m: Mem, trail: Spot[]): void {
  if (ctx.time < (m.loopAt ?? 0)) return;
  const pl = ctx.player;
  const n = trail.length;
  for (let i = 0; i < n - LOOP_MIN_AGE - 1; i++) {
    const s = trail[i];
    if (Math.hypot(pl.x - s.x, pl.y - s.y) > LOOP_REACH) continue;
    const poly = trail.slice(i);
    let area = 0;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let k = 0, j = poly.length - 1; k < poly.length; j = k++) {
      area += (poly[j].x + poly[k].x) * (poly[j].y - poly[k].y);
      minX = Math.min(minX, poly[k].x);
      minY = Math.min(minY, poly[k].y);
      maxX = Math.max(maxX, poly[k].x);
      maxY = Math.max(maxY, poly[k].y);
    }
    if (Math.abs(area) / 2 < LOOP_AREA) continue;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const caught: Enemy[] = [];
    for (const e of ctx.enemiesIn(cx, cy, Math.hypot(maxX - minX, maxY - minY) / 2)) {
      if (!e.dead && inside(poly, e.x, e.y)) caught.push(e);
    }
    if (caught.length === 0) return;
    for (const e of caught) {
      ctx.applyStatus(e, { id: 'freeze', power: 1, duration: 1.6 });
      ctx.hit(e, { damage: 18, element: 'frost' });
    }
    trail.length = 0;
    m.loopAt = ctx.time + LOOP_REST;
    const r = Math.max(maxX - minX, maxY - minY) / 2;
    ctx.fx('snow', cx, cy, { n: 16, s: r / 60 });
    ctx.fx('ring', cx, cy, { s: r, c: P.ice });
    ctx.say({ ko: '가뒀다.' });
    return;
  }
}

/**
 * 썰매타기. 달린 자리에 얼음길이 남아 쫓아오는 닭을 느리게 하고 서리를 쌓는다. 늘 켜져 있다.
 * 꼬챙이로 밀면 썰매는 제 힘으로 미끄러진다: 한쪽으로 달릴수록 20%까지 빨라지고, 서거나 꺾거나 맞으면 처음부터다.
 * 4단계는 제 길을 되밟는 사람에게, 비기는 길로 닭을 에워싸는 사람에게 값을 준다.
 */
export default defineSkill({
  id: 'sseolmae',
  name: { ko: '썰매타기' },
  desc: { ko: '달린 자리에 얼음길이 남는다. 닭이 느려진다.' },
  detail: [{ ko: '얼음길은 2.5초 남는다' }, { ko: '길 위의 닭은 30% 느려지고 서리가 쌓인다' }, { ko: '한쪽으로 달릴수록 20%까지 빨라진다' }],
  element: 'frost',
  suit: 'frost',
  icon: { motif: 'sseolmae', tint: P.ice },
  cooldown: 0,
  unlock: 'ach.igyeong',
  levels: [
    { desc: { ko: '회피한 자리에 얼음이 솟는다.' } },
    { desc: { ko: '얼음길이 넓어지고 닭이 더 빨리 언다.' } },
    { desc: { ko: '얼음길 위에서는 회피가 빨리 찬다.' } },
    { desc: { ko: '얼음길의 닭이 미끄러져 제 길을 지나친다.' } },
  ],
  awaken: {
    requires: 'seoritbal',
    name: { ko: '얼음 지치기' },
    desc: { ko: '얼음길로 닭을 에워싸면 그 안이 언다.' },
  },
  onEnter(ctx) {
    // 판 내내 가는 보정이라 길목이 바뀌면 처음부터 민다
    ctx.setMods('g', []);
    ctx.setMods('d', []);
  },
  update(ctx) {
    due(ctx);
    const m = ctx.mem as Mem;
    const trail = (m.trail ??= []);
    const now = ctx.time;
    while (trail.length > 0 && trail[0].until <= now) trail.shift();
    if (moving(ctx) && ctx.every('lay', LAY_EVERY)) lay(ctx, trail);
    glide(ctx, m);
    const lv = ctx.level;
    if (lv >= 4) pad(ctx, m, trail);
    if (lv >= 5 && ctx.every('slide', 0.3)) slide(ctx, m, trail);
    if (ctx.awakened) loop(ctx, m, trail);
  },
  hooks: {
    onDash(ctx) {
      if (ctx.level < 2) return;
      // 꼬챙이로 얼음을 찍어 민다: 떠난 자리에 얼음이 솟는다
      const pl = ctx.player;
      const x = pl.x;
      const y = pl.y;
      const r = ar(ctx, 70);
      // 훅 안에서 낸 피해는 패의 onHit 을 부르지 않는다: 찍는 피해는 update 로 넘긴다(한 틱 뒤, 떠난 자리 그대로)
      later(ctx, 0, (c) => c.hitCircle(x, y, r, { damage: 10, element: 'frost', knockback: 120, status: SPIKE }));
      ctx.zone({ x, y, shape: { kind: 'circle', r: 60 }, visual: 'frost', color: P.ice, duration: 2.5, damage: 0, slow: 0.4 });
      ctx.fx('ring', x, y, { s: r, c: P.ice });
      ctx.fx('snow', x, y, { n: 8, s: r / 60 });
    },
    onHurt(ctx) {
      const m = ctx.mem as Mem;
      m.g = 0;
      m.rx = undefined;
    },
  },
});
