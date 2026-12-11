import { P } from '@/render/palette';
import { defineBoss } from '@/sim/registry';
import type { BossCtx, BossPattern, Enemy, LText, Script } from '@/sim/types';
import { endLidMarks, LID, LID_DUCK, LID_FLUNG, LID_FRONT, LID_LAG, LID_MARK, LID_REACH, noteLidMark } from '../enemies/ttukkeongjabi';
import { BROTH_AIRTIME, BROTH_SPLASH } from '../projectiles/eb-broth';
import { GARLIC_LIFE } from '../projectiles/eb-garlic';
import { answered, beat, daze, hold, mates, rushed, sinkAway, step, stuck } from './_kit';

/**
 * 가마솥 — 이경의 우두머리, 끓어 넘치는 솥 (docs/plan/bosses.md 5장). 뚜껑 벗기기다.
 *  고유 규칙 「뚜껑」: 뚜껑잡이가 솥과 가장 가까운 밤손님 사이에 서서 탄을 받는다. 쓰러뜨리면 뚜껑이 날아가 바닥에 놓이고
 *  (표식), 솥이 사방에서 맞는다. 대신 국물이 더 튀고(5 → 8) 김 뿜기가 나온다. 뚜껑이 날아간 지 7초(단계 1: 5.5초)면
 *  솥이 뚜껑을 주우러 걸어가 새 뚜껑잡이를 세운다(우선 무늬).
 *  끓어 넘침(울음)은 싸움 12초에 처음 오고, 그 뒤 22초(단계 1: 16초)마다 온다. 8초 전에 「슬슬 끓는다.」로 알린다.
 *  뚜껑이 덮여 있으면 앞에서 쏜 탄이 뚜껑에 막혀 끊기 어렵다.
 *  단계 0 (체력 50% 까지): 국자 · 국물 뿌리기 · 구르기 · 재료 넣기 · 끓어 넘침 · 뚜껑 줍기 · 김 뿜기(뚜껑 없을 때).
 *  단계 1: 솥이 덜컹거리고 밑불이 세진다. 무늬는 같고 세진다(국자 앞뒤 · 세 번 구르며 국물 · 마늘 두 번 · 빠른 울음).
 * 덧그림(rigs/bosses/gamasot)이 읽는 신호: windup 때 국자 든 팔 · attack 때 옆으로 누워 구르는 솥(그래서 attack 은 구르기에만 쓴다)
 * · crow 게이지만큼 차오르는 국물 · stun 때 한꺼번에 빠지는 김 · 단계 1 의 붉은 금과 검붉은 국물.
 * 뚜껑잡이와는 b.data 의 LID 칸으로 말한다(곁닭 파일 참고).
 */

const SIMMER: LText = { ko: '슬슬 끓는다.' };
const LEAK: LText = { ko: '김이 샜다.' };
const COVER: LText = { ko: '뚜껑 덮어라.' };
const STOKE: LText = { ko: '불 좀 더 때라.' };
const SCALD: LText = { ko: '뜨거운 맛 좀 봐라.' };

/** 끓어 넘침: 첫 울음은 싸움 12초(등장 2.2초 + 첫 단계 9.8초), 알림은 8초 전 */
const FIRST_BOIL = 9.8;
const WARN = 8;
const BOIL_RANGE = 700;
/** 끓어 넘침이 다 찼을 때의 피해(조율 4차: 26 → 20. 끊지 못한 손이 이 한 번에 지던 것을 덜고, 무는 몫은 국물 끼얹기로 옮겼다) */
const BOIL_DAMAGE = 20;
/** 뚜껑이 바닥에 있은 지 이만큼이면 주우러 간다 */
const PICKUP_AFTER = [7, 5.5] as const;
/** 바닥 표식은 짧게 깔고 이어 깐다. 뚜껑잡이가 다시 서면 남은 표식을 바로 걷는다 */
const MARK_EVERY = 2.5;
const MARK_LAST = 4.5;
/** 구르기 */
/**
 * 국물 끼얹기(조율 4차): 무늬를 고를 때, 지난번 고른 뒤로(since 초 넘게) 1초에 최대 체력의 rate 넘게 깎였으면 하던 차례 대신
 * 되받는다: 국자로 국물을 떠(dip 초, 김이 오른다) 끓는 방울 벽을 rows 번(단계별) 끼얹는다. 벽은 count 방울에 gap 칸이 빈다
 */
export const SPLASH = Object.freeze({ rate: 0.022, since: 2, rest: 4, chain: 2, dip: 0.7, count: 13, gap: 2, speed: 150, damage: 10, every: 0.6, rows: [3, 4] as const });
const ROLL = Object.freeze({ speed: 520, dist: 1400, damage: 18, width: 124 });
/** 단계 1 의 구른 자리 국물 */
const ROLL_POOL = Object.freeze({ every: 200, r: 50, delay: 0.45, duration: 3, tick: 0.5, damage: 4 });

// b.data 칸: gm_crowAt 다음 끓어 넘침 · gm_said 알렸나 · gm_cd:<단계>:<id> 바꿔 돈 무늬의 재사용

// ── 뚜껑 ───────────────────────────────────────────────────────────────────

function carriers(ctx: BossCtx): Enemy[] {
  return mates(ctx.world, 'ttukkeongjabi');
}

function setLid(ctx: BossCtx, pose: number): void {
  ctx.boss.data[LID.key] = pose;
}

/** 뚜껑잡이를 솥 앞(표적 쪽)에 세운다 */
function raiseCarrier(ctx: BossCtx, spawnT: number): void {
  const b = ctx.boss;
  const a = ctx.aim(b);
  ctx.spawn('ttukkeongjabi', b.x + Math.cos(a) * LID_REACH, b.y + Math.sin(a) * LID_REACH, { spawnT });
  b.data[LID.off] = 0;
  endLidMarks(b, ctx);
  setLid(ctx, LID_FRONT);
}

/** 뚜껑이 들썩여 뚜껑잡이가 3초 비켜 있다 */
function fling(ctx: BossCtx): void {
  setLid(ctx, LID_FLUNG);
  ctx.boss.data[LID.until] = ctx.time + 3;
}

/**
 * 틱마다 할 일(무늬 안에서 돈다): 바닥 뚜껑 표식을 이어 깔고, 끓어 넘침 8초 전에 알린다.
 * 뚜껑잡이가 소리 없이 사라졌으면 뚜껑이 그 자리에 떨어진 것으로 친다.
 */
function upkeep(ctx: BossCtx): void {
  const b = ctx.boss;
  const d = b.data;
  const now = ctx.time;
  const n = carriers(ctx).length;
  if (n > 0) {
    if (d[LID.off] === 1) {
      d[LID.off] = 0;
      endLidMarks(b, ctx);
    }
  } else if (d[LID.off] !== 1) {
    d[LID.off] = 1;
    d[LID.atX] = b.x;
    d[LID.atY] = b.y;
    d[LID.offT] = now;
    d[LID.mark] = now;
  }
  if (d[LID.off] === 1 && now >= (d[LID.mark] ?? 0)) {
    d[LID.mark] = now + MARK_EVERY;
    const mark = ctx.zone(null, {
      x: d[LID.atX] ?? b.x,
      y: d[LID.atY] ?? b.y,
      shape: { kind: 'circle', r: LID_MARK.r },
      visual: 'slam',
      color: P.henBlack,
      delay: 0.45,
      duration: MARK_LAST,
      damage: 0,
    });
    noteLidMark(b, mark);
  }
  if (d.gm_said !== 1 && d.gm_crowAt !== undefined && now >= d.gm_crowAt - WARN) {
    d.gm_said = 1;
    ctx.bark(SIMMER);
    ctx.fx('dust', b.x, b.y - b.radius * 1.4, { s: 1.4, c: P.white });
  }
}

function boilDue(ctx: BossCtx): boolean {
  const at = ctx.boss.data.gm_crowAt;
  return at !== undefined && ctx.time >= at && ctx.distToTarget(ctx.boss) <= BOIL_RANGE;
}

function pickupDue(ctx: BossCtx): boolean {
  const d = ctx.boss.data;
  if (d[LID.off] !== 1 || carriers(ctx).length > 0) return false;
  return ctx.time - (d[LID.offT] ?? ctx.time) > PICKUP_AFTER[ctx.phase >= 1 ? 1 : 0];
}

/** 무늬를 틱마다 돌리며 upkeep 을 함께 돌린다 */
function* kept(ctx: BossCtx, run: (ctx: BossCtx) => Script): Script {
  yield* step(run(ctx), () => upkeep(ctx));
}

// ── 고르기 ─────────────────────────────────────────────────────────────────

/** 엔진이 고르지 않게 자리만 두는 무늬(끓어 넘침 · 뚜껑 줍기). 아래 lead 가 때를 보고 돌린다 */
const SLOTS = new Set(['kkeureoneomchim', 'ttukkeongjupgi']);

function slot(id: string): BossPattern {
  return {
    id,
    weight: 0.01,
    cooldown: 99,
    *run(): Script {
      yield 0;
    },
  };
}

function coolKey(ctx: BossCtx, id: string): string {
  return `gm_cd:${ctx.phase}:${id}`;
}

function inRange(ctx: BossCtx, p: BossPattern): boolean {
  if (p.range === undefined) return true;
  const d = ctx.distToTarget(ctx.boss);
  return d >= p.range[0] && d <= p.range[1];
}

/** 지금 쓸 수 있는 무늬인가: 자리가 아니고, 김 뿜기는 뚜껑이 없을 때만, 바꿔 돌린 재사용이 끝났다 */
function usable(ctx: BossCtx, p: BossPattern): boolean {
  if (SLOTS.has(p.id)) return false;
  if (p.id === 'kimppumgi' && carriers(ctx).length > 0) return false;
  const at = ctx.boss.data[coolKey(ctx, p.id)];
  return at === undefined || ctx.time >= at - 1e-6;
}

/**
 * 엔진이 고른 무늬 앞에 우선 무늬를 세운다: 끓어 넘침(때가 됐고 700 안) → 뚜껑 줍기(때가 됐다) → 국물 끼얹기(서두른 손) → 고른 무늬.
 * 고른 무늬를 지금 못 쓰면(김 뿜기인데 뚜껑이 있다 등) 쓸 수 있는 다른 무늬를 가중치로 뽑아 돌리고 그 재사용을 적는다.
 */
function lead(list: BossPattern[]): BossPattern[] {
  return list.map((p) => ({
    ...p,
    *run(ctx: BossCtx): Script {
      upkeep(ctx);
      const hasty = rushed(ctx, 'gm', SPLASH.rate, SPLASH.since, SPLASH.rest, SPLASH.chain);
      if (boilDue(ctx)) {
        yield* kept(ctx, boil);
        return;
      }
      if (pickupDue(ctx)) {
        yield* kept(ctx, pickup);
        return;
      }
      if (hasty) {
        yield* kept(ctx, kkieonjgi);
        return;
      }
      let q: BossPattern | null = p;
      if (!usable(ctx, p)) {
        const items: BossPattern[] = [];
        const weights: number[] = [];
        for (const o of list) {
          if (o === p || !usable(ctx, o) || !inRange(ctx, o)) continue;
          items.push(o);
          weights.push(Math.max(0, o.weight ?? 1));
        }
        q = items.length > 0 ? ctx.rng.weighted(items, weights) : null;
      }
      if (q === null) {
        yield 0;
        return;
      }
      yield* kept(ctx, q.run);
      if (q !== p && (q.cooldown ?? 0) > 0) ctx.boss.data[coolKey(ctx, q.id)] = ctx.time + (q.cooldown ?? 0);
    },
  }));
}

// ── 무늬 ───────────────────────────────────────────────────────────────────

/** 국자 끝이 지나간 자리에 국물이 튄다 */
function swing(ctx: BossCtx, a: number): void {
  const b = ctx.boss;
  const r = b.radius + 90;
  ctx.fx('ink', b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, { s: 1.4, n: 7, c: P.persimmon });
  ctx.fx('dust', b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, { a, s: 1.2 });
  ctx.fx('sfx', b.x, b.y, { str: 'swish' });
}

/** 국자: 뚜껑잡이가 뒤로 숨고 앞을 크게 휘두른다. 단계 1 은 뒤로 한 번 더 */
function* gukja(ctx: BossCtx): Script {
  const b = ctx.boss;
  const late = ctx.phase >= 1;
  setLid(ctx, LID_DUCK);
  ctx.stop(b);
  const a = ctx.aim(b);
  ctx.setAnim(b, 'windup');
  ctx.zone(b, { x: b.x, y: b.y, angle: a, shape: { kind: 'cone', r: 210, arc: 2.2 }, visual: 'slam', delay: 0.7, duration: 0, damage: 16 });
  try {
    yield 0.7;
    swing(ctx, a);
    if (late) {
      ctx.zone(b, { x: b.x, y: b.y, angle: a + Math.PI, shape: { kind: 'cone', r: 210, arc: 2.2 }, visual: 'slam', delay: 0.6, duration: 0, damage: 16 });
      yield 0.6;
      swing(ctx, a + Math.PI);
    }
    ctx.setAnim(b, 'idle');
    yield 0.7;
  } finally {
    setLid(ctx, LID_FRONT);
  }
}

/** (x, y) 에 국물 한 국자: 전조 원을 깔고 던진다 */
function ladle(ctx: BossCtx, x: number, y: number): void {
  const b = ctx.boss;
  const hw = ctx.arena.w / 2 - 30;
  const hh = ctx.arena.h / 2 - 30;
  const tx = Math.max(-hw, Math.min(hw, x));
  const ty = Math.max(-hh, Math.min(hh, y));
  const far = Math.hypot(tx - b.x, ty - b.y);
  ctx.shoot(b, { proj: 'eb.broth', x: b.x, y: b.y - b.radius * 0.6, angle: Math.atan2(ty - b.y, tx - b.x), speed: Math.max(60, far / BROTH_AIRTIME), damage: 9, tx, ty, tell: BROTH_SPLASH });
}

/** 국물 뿌리기: 표적 자리 하나 + 둘레 150 의 네 귀. 뚜껑이 없으면 둘레 일곱 */
function* gungmulppurigi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  yield 0.6;
  const t = ctx.target(b);
  const x = t !== null ? t.x : b.x + b.facing * 300;
  const y = t !== null ? t.y : b.y;
  const n = carriers(ctx).length > 0 ? 4 : 7;
  const rot = ctx.rng.angle();
  ladle(ctx, x, y);
  for (let k = 0; k < n; k++) {
    const a = rot + (k / n) * Math.PI * 2;
    ladle(ctx, x + Math.cos(a) * 150, y + Math.sin(a) * 150);
  }
  ctx.fx('ink', b.x, b.y - b.radius, { s: 1, n: 5, c: P.persimmon });
  ctx.setAnim(b, 'idle');
  yield 0.4;
}

/**
 * 국물 끼얹기(서두른 손에 되받기): 「뜨거운 맛 좀 봐라.」 → 뚜껑잡이가 뒤로 숨고, 표적을 보고 국자로 국물을 뜬다(windup 0.7초,
 * 솥에서 김이 오른다) → 끓는 방울 벽을 세 번(단계 1: 네 번) 끼얹는다. 벽마다 표적을 다시 겨누고 빈 칸을 새로 고른다
 */
function* kkieonjgi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const late = ctx.phase >= 1;
  setLid(ctx, LID_DUCK);
  ctx.stop(b);
  ctx.bark(SCALD);
  ctx.setAnim(b, 'windup');
  try {
    yield* hold(ctx, SPLASH.dip, (t) => {
      if (beat(t, 0.2)) ctx.fx('dust', b.x + ctx.rng.range(-30, 30), b.y - b.radius * 1.2, { s: 1.1, c: P.white });
    });
    const rows = SPLASH.rows[late ? 1 : 0];
    for (let r = 0; r < rows; r++) {
      if (r > 0) yield SPLASH.every;
      const a = ctx.aim(b);
      ctx.pattern(b, { shape: 'wall', proj: 'eb.scald', angle: a, count: SPLASH.count, gap: SPLASH.gap, speed: SPLASH.speed, damage: SPLASH.damage });
      swing(ctx, a);
    }
    ctx.setAnim(b, 'idle');
    yield 0.5;
  } finally {
    setLid(ctx, LID_FRONT);
  }
  answered(ctx, 'gm');
}

/** 박힌 뒤 튕겨 나갈 각. 벽이면 거울처럼, 소품이면 그 소품에서 튕기고, 안 박혔으면 표적 쪽 */
function bounce(ctx: BossCtx, a: number, hit: boolean): number {
  const b = ctx.boss;
  if (!hit) return ctx.aim(b);
  const hw = ctx.arena.w / 2 - b.radius;
  const hh = ctx.arena.h / 2 - b.radius;
  let dx = Math.cos(a);
  let dy = Math.sin(a);
  let walled = false;
  if (Math.abs(b.x) >= hw - 8) {
    dx = -dx;
    walled = true;
  }
  if (Math.abs(b.y) >= hh - 8) {
    dy = -dy;
    walled = true;
  }
  if (walled) return Math.atan2(dy, dx);
  let best: { x: number; y: number } | null = null;
  let bd = Infinity;
  for (const p of ctx.world.props) {
    if (p.dead) continue;
    const d = Math.hypot(p.x - b.x, p.y - b.y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  if (best === null) return ctx.aim(b);
  const nx = (b.x - best.x) / (bd || 1);
  const ny = (b.y - best.y) / (bd || 1);
  const dot = dx * nx + dy * ny;
  return Math.atan2(dy - 2 * dot * ny, dx - 2 * dot * nx);
}

/** 구르기: 솥이 옆으로 누워 벽까지 구르고, 튕겨 한 번 더(단계 1: 두 번 더) 구른 뒤 어지러워한다 */
function* gureugi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const late = ctx.phase >= 1;
  const rolls = late ? 3 : 2;
  setLid(ctx, LID_LAG);
  let a = ctx.aim(b);
  let lx = b.x;
  let ly = b.y;
  let run = 0;
  try {
    for (let i = 0; i < rolls; i++) {
      const windup = i === 0 ? 1.0 : 0.5;
      const x0 = b.x;
      const y0 = b.y;
      lx = b.x;
      ly = b.y;
      yield* step(ctx.charge(a, { windup, speed: ROLL.speed, dist: ROLL.dist, damage: ROLL.damage, width: ROLL.width }), (t) => {
        if (t < windup - 1e-6) {
          // 눕는다: 전조 동안 옆으로 누운 채 제자리에서 돈다
          if (b.anim !== 'attack') ctx.setAnim(b, 'attack');
          if (beat(t, 0.25)) ctx.fx('dust', b.x - Math.cos(a) * b.radius, b.y + 14, { a: a + Math.PI, s: 1 });
          return;
        }
        if (!late) return;
        run += Math.hypot(b.x - lx, b.y - ly);
        lx = b.x;
        ly = b.y;
        if (run >= ROLL_POOL.every) {
          run -= ROLL_POOL.every;
          const r = ROLL_POOL;
          ctx.zone(b, { x: b.x, y: b.y, shape: { kind: 'circle', r: r.r }, visual: 'fire', color: P.persimmon, element: 'fire', delay: r.delay, duration: r.duration, tick: r.tick, damage: r.damage });
        }
      });
      ctx.fx('sfx', b.x, b.y, { str: 'kk_gaeng' });
      if (i < rolls - 1) a = bounce(ctx, a, stuck(x0, y0, b, ROLL.dist));
    }
  } finally {
    // 뚜껑잡이는 그제야 따라온다
    setLid(ctx, LID_FRONT);
  }
  yield* daze(ctx, 1.6);
}

/** 끓어 넘침 둘레로 국물 여덟 */
function spill(ctx: BossCtx): void {
  const b = ctx.boss;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + ctx.rng.range(-0.3, 0.3);
    const r = ctx.rng.range(160, 520);
    ladle(ctx, b.x + Math.cos(a) * r, b.y + Math.sin(a) * r);
  }
}

/** 끓어 넘침: 국물이 솥전까지 차오른다. 끊기면 김이 새고, 다 차면 넘쳐 사방으로 튄다. 어느 쪽이든 뚜껑이 들썩인다 */
function* boil(ctx: BossCtx): Script {
  const b = ctx.boss;
  const d = b.data;
  const late = ctx.phase >= 1;
  if (d.gm_said !== 1) {
    d.gm_said = 1;
    ctx.bark(SIMMER);
  }
  let spilled = false;
  const opts = late ? { charge: 5.0, damage: BOIL_DAMAGE, radius: 620, cut: 0.045 } : { charge: 7.0, damage: BOIL_DAMAGE, radius: 620, cut: 0.05 };
  const done = yield* step(ctx.crow(opts), () => {
    // 다 울면 엔진이 attack 동작을 잠깐 두는데, 이 솥의 attack 은 구르기다. 국자를 든 팔로 바꾸고 그때 넘친다
    if (b.anim === 'attack') {
      ctx.setAnim(b, 'windup');
      if (!spilled) {
        spilled = true;
        spill(ctx);
      }
    }
  });
  d.gm_crowAt = ctx.time + (late ? 16 : 22);
  d.gm_said = 0;
  fling(ctx);
  if (!done) {
    for (let k = 0; k < 5; k++) {
      ctx.fx('dust', b.x + ctx.rng.range(-50, 50), b.y - b.radius * ctx.rng.range(0.9, 1.6), { s: 1.4, c: P.white });
    }
    yield* daze(ctx, 2.0, LEAK);
    return;
  }
  if (!spilled) spill(ctx);
  ctx.setAnim(b, 'idle');
  yield 0.5;
}

/** 재료 넣기: 통마늘 셋. 멈춘 통마늘이 여섯 쪽으로 갈라진다. 단계 1 은 반 칸 어긋난 셋을 한 번 더 */
function* jaeryoneoki(ctx: BossCtx): Script {
  const b = ctx.boss;
  const late = ctx.phase >= 1;
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  yield 0.6;
  const a = ctx.aim(b);
  const toss = (offsets: readonly number[]): void => {
    for (const o of offsets) {
      ctx.shoot(b, { proj: 'eb.garlic', x: b.x, y: b.y - b.radius * 0.5, angle: a + o, speed: 300, damage: 9, life: GARLIC_LIFE });
    }
    ctx.fx('sfx', b.x, b.y, { str: 'swish' });
  };
  toss([-0.35, 0, 0.35]);
  if (late) {
    yield 0.5;
    const s = ctx.rng.sign() * 0.175;
    toss([-0.35 + s, s, 0.35 + s]);
  }
  ctx.setAnim(b, 'idle');
  yield 0.4;
}

/** 뚜껑 줍기: 뚜껑까지 걸어가(3.5초 안) 허리를 굽히고 새 뚜껑잡이를 세운다. 그동안도 그대로 맞는다 */
function* pickup(ctx: BossCtx): Script {
  const b = ctx.boss;
  const d = b.data;
  yield* ctx.moveTo(d[LID.atX] ?? b.x, d[LID.atY] ?? b.y, 1.3, 3.5);
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  yield 0.8;
  if (carriers(ctx).length === 0) raiseCarrier(ctx, 0.6);
  ctx.bark(COVER);
  ctx.fx('sfx', b.x, b.y, { str: 'kk_gaeng' });
  ctx.setAnim(b, 'idle');
  yield 0.3;
}

/** 김 한 벌: 세 갈래(단계 1: 네 갈래, 조율 4차) */
function jets(ctx: BossCtx, a: number): void {
  const b = ctx.boss;
  const st = steamOf(ctx);
  for (let k = 0; k < st.n; k++) {
    ctx.zone(b, {
      x: b.x,
      y: b.y,
      angle: a + k * st.step,
      shape: { kind: 'cone', r: 380, arc: 0.5 },
      visual: 'wind',
      color: P.white,
      delay: 0.8,
      duration: 1.2,
      tick: 0.3,
      damage: 5,
    });
  }
}

/** 김 한 벌의 갈래: 단계 0 은 셋(2.094 rad 간격, 둘째 벌은 1.05 rad 돌린다), 단계 1 은 넷(조율 4차: 뒷단계에서 설 자리가 좁아진다) */
const STEAM = [
  { n: 3, step: 2.094, turn: 1.05 },
  { n: 4, step: Math.PI / 2, turn: Math.PI / 4 },
] as const;

function steamOf(ctx: BossCtx): (typeof STEAM)[number] {
  return STEAM[ctx.phase >= 1 ? 1 : 0];
}

/** 김 뿜기(뚜껑이 없을 때만): 김 한 벌 → 갈래 사이 반 칸만큼(단계 0: 1.05 rad) 돌려 한 번 더. 갈래 사이에 선다 */
function* kimppumgi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  const a = ctx.aim(b);
  ctx.setAnim(b, 'windup');
  jets(ctx, a);
  let second = false;
  yield* hold(ctx, 3.2, (t) => {
    if (t >= 0.8 - 1e-6 && b.anim === 'windup') ctx.setAnim(b, 'idle');
    if (!second && t >= 1.2 - 1e-6) {
      // 첫 벌이 뿜는 동안 둘째 벌의 전조가 갈래 사이에 깔린다
      second = true;
      jets(ctx, a + steamOf(ctx).turn);
    }
    if (t >= 0.8 && beat(t, 0.3)) {
      const st = steamOf(ctx);
      const k = t < 2.0 ? a : a + st.turn;
      for (let j = 0; j < st.n; j++) {
        const g = k + j * st.step;
        ctx.fx('dust', b.x + Math.cos(g) * (b.radius + 20), b.y + Math.sin(g) * (b.radius + 20), { a: g, s: 1.2, c: P.white });
      }
    }
  });
  yield 0.3;
}

// ── 단계 ───────────────────────────────────────────────────────────────────

/** 단계 0 에 들 때(0.8초): 김을 한 번 뿜고 뚜껑잡이가 뚜껑을 들고 앞에 선다. 끓어 넘침 시계를 건다 */
function* light(ctx: BossCtx): Script {
  const b = ctx.boss;
  const d = b.data;
  d.gm_crowAt = ctx.time + FIRST_BOIL;
  d.gm_said = 0;
  ctx.stop(b);
  ctx.fx('dust', b.x, b.y - b.radius * 1.4, { s: 1.6, c: P.white });
  if (carriers(ctx).length === 0) raiseCarrier(ctx, 0.6);
  else setLid(ctx, LID_FRONT);
  ctx.fx('sfx', b.x, b.y, { str: 'kk_gaet' });
  yield 0.6;
}

/** 단계 1 에 들 때(2.2초): 제자리에서 세 번 덜컹 → 밑불이 확 번진다 → 「불 좀 더 때라.」 → 뚜껑잡이가 없으면 새로 세운다 */
function* stoke(ctx: BossCtx): Script {
  const b = ctx.boss;
  const d = b.data;
  ctx.stop(b);
  setLid(ctx, LID_FRONT);
  for (let i = 0; i < 3; i++) {
    ctx.setAnim(b, 'hurt');
    ctx.fx('shake', b.x, b.y, { s: 0.3 });
    ctx.fx('dust', b.x, b.y + 12, { s: 1.4, c: P.ash });
    ctx.fx('sfx', b.x, b.y, { str: 'kk_gaet' });
    yield 0.4;
  }
  ctx.setAnim(b, 'idle');
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    ctx.fx('ember', b.x + Math.cos(a) * (b.radius + 24), b.y + Math.sin(a) * (b.radius + 24) * 0.6 + 10, { n: 4, c: P.persimmon });
  }
  ctx.fx('ring', b.x, b.y, { s: 150, c: P.persimmon });
  ctx.bark(STOKE);
  yield 0.4;
  if (carriers(ctx).length === 0) raiseCarrier(ctx, 0.6);
  // 끓어 넘침은 새로 잰다: 들어선 뒤 곧 알리고 8초 뒤 넘친다
  d.gm_crowAt = ctx.time + 0.6 + WARN + 0.5;
  d.gm_said = 0;
  yield 0.6;
}

/** 쓰러질 때(3.1초): 밑불이 꺼지고 → 솥이 기울어 국물이 쏟아진다 → 뚜껑 내려놓는 소리 → 식은 솥이 땅에 잠긴다(0.9초) */
function* cool(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.setAnim(b, 'stun');
  for (let k = 0; k < 3; k++) ctx.fx('dust', b.x + (k - 1) * 36, b.y + 10, { s: 1.3, c: P.ash });
  yield 0.8;
  const a = b.facing > 0 ? 0 : Math.PI;
  ctx.fx('dust', b.x + Math.cos(a) * b.radius, b.y + 12, { a, s: 2, c: P.persimmon });
  ctx.fx('ink', b.x + Math.cos(a) * (b.radius + 40), b.y + 18, { s: 2.4, n: 9, c: P.persimmon });
  yield 0.8;
  ctx.fx('sfx', b.x, b.y, { str: 'kk_gaet' });
  yield 0.6;
  yield* sinkAway(ctx);
}

const GUKJA: BossPattern = { id: 'gukja', weight: 3, cooldown: 3, range: [0, 260], run: gukja };
const GUNGMUL: BossPattern = { id: 'gungmulppurigi', weight: 3, cooldown: 4, range: [200, 900], run: gungmulppurigi };
const GUREUGI: BossPattern = { id: 'gureugi', weight: 2, cooldown: 7, range: [300, 1400], run: gureugi };
const JAERYO: BossPattern = { id: 'jaeryoneoki', weight: 2, cooldown: 5, range: [250, 900], run: jaeryoneoki };
const KIM: BossPattern = { id: 'kimppumgi', weight: 3, cooldown: 5, range: [0, 520], run: kimppumgi };

function patterns(): BossPattern[] {
  return lead([GUKJA, GUNGMUL, GUREUGI, JAERYO, slot('kkeureoneomchim'), slot('ttukkeongjupgi'), KIM]);
}

export default defineBoss({
  id: 'gamasot',
  name: { ko: '가마솥' },
  title: { ko: '끓어 넘치는 솥' },
  act: 2,
  look: {
    body: 'fat',
    size: 170,
    palette: { body: P.henBlack, wing: P.ashDark, tail: P.ashDark, mark: P.cinnabar },
    comb: 'none',
    tail: 'none',
    eye: 'glow',
    beak: 'none',
    pattern: 'charred',
    aura: { kind: 'glow', color: P.persimmon },
    gait: 0.1,
  },
  overlay: 'gamasot',
  hp: 3000,
  speed: 58,
  radius: 62,
  touch: 14,
  resist: { fire: 0.5, frost: 1.3 },
  bar: { paper: P.ash, ink: P.persimmon, seal: '솥', edge: 'ember' },
  phases: [
    {
      until: 0.5,
      enter: light,
      patterns: patterns(),
      rest: [1.3, 1.9],
      move: { kind: 'chase' },
    },
    {
      until: 0,
      enter: stoke,
      patterns: patterns(),
      rest: [0.9, 1.4],
      move: { kind: 'chase' },
      speedMul: 1.25,
    },
  ],
  intro: [{ ko: '솥이 제 발로 걸어 나왔다.' }, { ko: '뚜껑은 다른 닭이 들고 있다.' }],
  outro: { ko: '솥이 식었다. 뚜껑만 남았다.' },
  blurb: { ko: '닭을 삶던 솥이다. 이제는 닭 편이다.' },
  lore: [
    { ko: '백 년을 삶다 보니 국물이 먼저 깨어났다.' },
    { ko: '뚜껑이 덮여 있으면 끓는 것을 막기 어렵다.' },
    { ko: '뚜껑잡이는 품삯을 받은 적이 없다.' },
  ],
  death: cool,
  theme: 1,
});
