import { P } from '@/render/palette';
import { defineBoss } from '@/sim/registry';
import type { BossCtx, BossPattern, Enemy, LText, Script } from '@/sim/types';
import { EGG_NEST, EGG_ROLL, EM, HAEAL_RADIUS, startRoll } from '../enemies/haeal';
import { SHELL_RADIUS } from '../enemies/haekkeopdegi';
import { ahead, daze, first, hold, mates, ray, relay, reserve, step } from './_kit';
import type { Blocker } from './_kit';

/**
 * 어미 — 숨은 우두머리, 해를 품은 닭 (docs/plan/bosses.md 13장). 그늘 싸움이다.
 *  고유 규칙 「볕과 그늘」: 볕살은 볕이 나오는 자리에서 곧게 나가는 line(dawn)이고, 깔 때 ray 로 길이를 정한다.
 *  처음 닿는 가림(산 해 껍데기 r 48, 단계 1 부터는 어미의 몸 r 88)에서 끊긴다. 전조 그대로 한 번 탄다.
 *  볕이 나오는 자리: 단계 0 은 어미(앉은 어미 밑에 해가 깔려 있다, r0 150), 단계 1 부터는 해알(r0 70, 품기 동안 150).
 *  해 껍데기는 떨어질 자리에 전조 원 r 60(1.2초)을 깔고 그 틱에 선다. 산 껍데기는 많아야 일곱이다.
 *  단계 0 앉은 어미 · 1 일어난 어미(해알이 둥지에 선다. 쉬는 동안 해알 520 안에서 밤손님 쪽으로 걷는다) ·
 *  2 날개 터는 어미 · 3 알 굴리는 어미(해알이 네모 안을 구르고 볕살 두 가닥이 늘 돈다. 어미는 해알을 쫓다가 곁에서 품는다).
 *  쓰러질 때는 「도로 앉기」다: 해알 곁까지 걸어가 날개를 내려 덮고 앉는다.
 * 덧그림(rigs/bosses/eomi)이 읽는 신호: 단계 0 의 idle · windup · crow 에 둥지와 새는 빛(windup 때 밝다), crow 게이지만큼
 * 들리는 날개, stun 때 날개에 묻은 고개, attack 때 큰 날개, spawn(도로 앉기) 때 덮은 날개, 단계마다 선 모습 · 부스스한 깃 · 쫓는 모습.
 * 해알과는 b.data 의 EM 칸으로 말한다(곁닭 파일 참고).
 */

const WOKE: LText = { ko: '어미가 눈을 떴다.' };
const ROSE: LText = { ko: '어미가 일어났다. 알이 드러났다.' };
const SHELLS: LText = { ko: '해에서 껍데기가 떨어진다.' };
const PECK: LText = { ko: '어미가 모이를 찾는다.' };
const SHAKE: LText = { ko: '어미가 날개를 턴다.' };
const ROLL: LText = { ko: '알이 굴러간다.' };
const STIR: LText = { ko: '어미가 뒤척이다 만다.' };
const SOON: LText = { ko: '곧.' };

/** 볕살 */
export const BEAM = Object.freeze({ r0Sit: 150, r0Egg: 70, maxLen: 2600 });
/** 해 껍데기가 떨어진다 */
export const DROP = Object.freeze({ r: 60, delay: 1.2, damage: 14, spawnT: 0.3, cap: 7, slots: 8 });
/** 해돋이 */
export const SUNRISE = Object.freeze({ charge: 7.0, damage: 20, radius: 260, cut: 0.03, rays: 32, width: 150, delay: 1.2, rayDamage: 30, maxLen: 1700 });
/** 볕살 돌리기 · 구르는 해의 볕살 */
/**
 * 날개(조율 4차): 날개 쓸기의 피해(18 → 12. 한 번에 체력 4분의 3 이 날아가던 것을 덜었다)와 날개 털기의 고리 수(단계별).
 * 무는 몫은 뒷단계의 고리 겹으로 옮겼다
 */
export const WING = Object.freeze({ damage: 12, rings: [2, 2, 3, 4] as const });
export const SWEEP = Object.freeze({ w: 0.5, wRoll: 0.4, every: 0.15, width: 110, delay: 0.9, damage: 12, time: 6 });
/** 쉬는 동안 해알에서 이만큼 밖으로 나가지 않는다 */
const LEASH = 520;
/** 품기: 해알과 이만큼 안(중심 사이)이면. 둘이 닿으면 88 + 54 = 142 다 */
const HUG = 175;
/** 어미의 기본 걸음(스탯 전) */
const SPEED = 72;
/** 단계마다 걷는 배율. 단계 move 가 static 이라 엔진은 speedMul 을 걸음에 쓰지 않는다: 걷는 쪽(roam)이 직접 곱한다.
 *  단계 3 은 72 그대로다(구르는 해알 88 보다 느려서, 꺾여 돌아올 때에야 따라잡는다) */
const WALK: readonly number[] = [1, 1, 1.15, 1];
/** 품기 뒤 해알이 이만큼은 구른 뒤에 다시 품는다 */
const HUG_GAP = 6;

/** b.data 칸 */
export const KE = Object.freeze({
  nx: 'em_nx',
  ny: 'em_ny',
  ex: 'em_ex',
  ey: 'em_ey',
  /** 단계 3 의 돌아가는 볕살 각과 멈춤(1) */
  rot: 'em_rot',
  rotHold: 'em_rotHold',
  /** 다음에 품을 수 있는 때 */
  hugAt: 'em_hugAt',
  /** 볕살 돌리기의 도는 쪽 */
  dir: 'em_dir',
  /** 단계 0 의 다음 해돋이 때 */
  dawn0: 'em_dawn0',
  /** 단계 0 에 들어선 때(등장 연출 2.2초 뒤) */
  t0: 'em_t0',
  /** 1 = 해알이 둥지에 드러났다(그 뒤로는 없으면 다시 세운다) */
  shown: 'em_shown',
  dx: (i: number): string => `em_dx${i}`,
  dy: (i: number): string => `em_dy${i}`,
  dt: (i: number): string => `em_dt${i}`,
});

// ── 해 · 볕살 ──────────────────────────────────────────────────────────────

function eggOf(ctx: BossCtx): Enemy | null {
  for (const e of ctx.world.enemies) if (!e.dead && e.defId === 'haeal') return e;
  return null;
}

/** 볕이 나오는 자리. 단계 0 은 어미, 그 뒤로는 해알(없으면 마지막으로 본 자리) */
function source(ctx: BossCtx): { x: number; y: number } {
  const b = ctx.boss;
  if (ctx.phase === 0) return { x: b.x, y: b.y };
  const egg = eggOf(ctx);
  if (egg !== null) return { x: egg.x, y: egg.y };
  return { x: b.data[KE.ex] ?? b.x, y: b.data[KE.ey] ?? b.y };
}

function blockers(ctx: BossCtx): Blocker[] {
  const out: Blocker[] = [];
  for (const e of ctx.world.enemies) if (!e.dead && e.defId === 'haekkeopdegi') out.push({ x: e.x, y: e.y, radius: SHELL_RADIUS });
  if (ctx.phase >= 1) out.push({ x: ctx.boss.x, y: ctx.boss.y, radius: ctx.boss.radius });
  return out;
}

/** 볕살 한 가닥: (sx, sy) 에서 r0 떨어진 곳부터 처음 닿는 가림까지. 전조 뒤 한 번 탄다 */
function beam(ctx: BossCtx, sx: number, sy: number, angle: number, r0: number, width: number, delay: number, damage: number, maxLen: number = BEAM.maxLen, list?: Blocker[]): void {
  const end = ray(ctx.world, sx, sy, angle, r0, maxLen, list ?? blockers(ctx));
  // line 은 끝이 둥글게 width/2 더 나간다: 둥근 끝이 r0 에서 멎어야 날개 밑(r0 안)이 그늘로 남는다
  const a = r0 + width / 2;
  const len = end - a;
  if (len < 12) return;
  ctx.zone(ctx.boss, {
    x: sx + Math.cos(angle) * a,
    y: sy + Math.sin(angle) * a,
    angle,
    shape: { kind: 'line', len, width },
    visual: 'dawn',
    color: P.dawnHot,
    delay,
    duration: 0,
    damage,
  });
}

/** 볕살 여럿을 고르게 */
function beams(ctx: BossCtx, n: number, a0: number, r0: number, width: number, delay: number, damage: number, maxLen: number = BEAM.maxLen): void {
  const s = source(ctx);
  const list = blockers(ctx);
  for (let k = 0; k < n; k++) beam(ctx, s.x, s.y, a0 + (k * Math.PI * 2) / n, r0, width, delay, damage, maxLen, list);
}

function r0Now(ctx: BossCtx): number {
  return ctx.phase === 0 ? BEAM.r0Sit : BEAM.r0Egg;
}

// ── 해 껍데기 ──────────────────────────────────────────────────────────────

function pendingDrops(b: Enemy): number {
  let n = 0;
  for (let i = 0; i < DROP.slots; i++) if (b.data[KE.dt(i)] !== undefined) n++;
  return n;
}

/** 산 껍데기 + 떨어지는 중인 껍데기 */
export function shellCount(ctx: BossCtx): number {
  return mates(ctx.world, 'haekkeopdegi').length + pendingDrops(ctx.boss);
}

/** 껍데기 하나가 (x, y) 에 떨어진다: 전조 원 r 60 (harm 이 false 면 피해 0) → 그 틱에 선다 */
function dropShell(ctx: BossCtx, x: number, y: number, harm: boolean): boolean {
  const b = ctx.boss;
  if (shellCount(ctx) >= DROP.cap) return false;
  let slot = -1;
  for (let i = 0; i < DROP.slots; i++) {
    if (b.data[KE.dt(i)] === undefined) {
      slot = i;
      break;
    }
  }
  if (slot < 0) return false;
  const hw = ctx.arena.w / 2 - 90;
  const hh = ctx.arena.h / 2 - 90;
  const cx = Math.max(-hw, Math.min(hw, x));
  const cy = Math.max(-hh, Math.min(hh, y));
  ctx.zone(b, { x: cx, y: cy, shape: { kind: 'circle', r: DROP.r }, visual: 'slam', color: P.dawn, delay: DROP.delay, duration: 0, damage: harm ? DROP.damage : 0 });
  b.data[KE.dx(slot)] = cx;
  b.data[KE.dy(slot)] = cy;
  b.data[KE.dt(slot)] = ctx.time + DROP.delay;
  return true;
}

/** 전조가 끝난 껍데기를 세운다 */
function landDrops(ctx: BossCtx): void {
  const b = ctx.boss;
  for (let i = 0; i < DROP.slots; i++) {
    const at = b.data[KE.dt(i)];
    if (at === undefined || ctx.time < at - 1e-6) continue;
    const x = b.data[KE.dx(i)] ?? 0;
    const y = b.data[KE.dy(i)] ?? 0;
    delete b.data[KE.dt(i)];
    delete b.data[KE.dx(i)];
    delete b.data[KE.dy(i)];
    ctx.spawn('haekkeopdegi', x, y, { spawnT: DROP.spawnT });
    ctx.fx('shell', x, y - 10, { n: 6, s: 1.1, c: P.paperLit });
    ctx.fx('dust', x, y + 10, { s: 1.0, c: P.dawn });
  }
}

/** 단계에 들어설 때: 떨어지던 껍데기는 전조와 함께 걷혔다(엔진이 우두머리의 장판을 걷는다) */
function clearDrops(b: Enemy): void {
  for (let i = 0; i < DROP.slots; i++) {
    delete b.data[KE.dt(i)];
    delete b.data[KE.dx(i)];
    delete b.data[KE.dy(i)];
  }
}

/** 밤손님마다 하나: 그 밤손님에서 볕이 나오는 쪽으로 200–320(±0.6 rad). 나머지는 무작위 */
function rainShells(ctx: BossCtx, n: number, harm: boolean): void {
  const s = source(ctx);
  let left = n;
  for (const p of ctx.world.players) {
    if (left <= 0) break;
    if (!p.alive || p.downed) continue;
    const a = Math.atan2(s.y - p.y, s.x - p.x) + ctx.rng.range(-0.6, 0.6);
    let d = ctx.rng.range(200, 320);
    const toSrc = Math.hypot(s.x - p.x, s.y - p.y);
    // 볕이 나오는 자리 위에 떨어지지 않게
    if (toSrc - d < 130) d = Math.max(60, toSrc - 130);
    if (dropShell(ctx, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, harm)) left--;
  }
  for (let k = 0; k < left; k++) {
    const q = ctx.randomPoint(200);
    if (Math.hypot(q.x - s.x, q.y - s.y) < 200) continue;
    dropShell(ctx, q.x, q.y, harm);
  }
}

// ── 틱마다 ─────────────────────────────────────────────────────────────────

/** 해알이 없으면(그럴 일은 드물다) 마지막 자리에 다시 세운다. 자리를 적어 둔다 */
function keepEgg(ctx: BossCtx): void {
  const b = ctx.boss;
  if (ctx.phase < 1 || b.data[KE.shown] !== 1) return;
  const egg = eggOf(ctx);
  if (egg !== null) {
    b.data[KE.ex] = egg.x;
    b.data[KE.ey] = egg.y;
    return;
  }
  const x = b.data[KE.ex] ?? b.data[KE.nx] ?? b.x;
  const y = b.data[KE.ey] ?? b.data[KE.ny] ?? b.y;
  ctx.spawn('haeal', x, y, { spawnT: 0.6 });
}

/** 단계 3: 구르는 해에서 볕살 두 가닥이 늘 돈다(품기 동안 멈춘다) */
function rolling(ctx: BossCtx): void {
  const b = ctx.boss;
  if (ctx.phase < 3 || b.data[KE.rotHold] === 1) return;
  const th = (b.data[KE.rot] ?? 0) + SWEEP.wRoll * ctx.dt;
  b.data[KE.rot] = th;
  relay(ctx, 'roll', SWEEP.every, () => beams(ctx, 2, th, BEAM.r0Egg, SWEEP.width, SWEEP.delay, SWEEP.damage));
}

/** 무늬 · enter 안에서 틱마다 */
function keep(ctx: BossCtx): void {
  landDrops(ctx);
  keepEgg(ctx);
  rolling(ctx);
}

/** 한 틱 걷는다(걷는 동작과 바라보는 쪽은 moveTo 가 정한다) */
function walkTick(ctx: BossCtx, x: number, y: number, mul = 1): void {
  const b = ctx.boss;
  if (Math.hypot(x - b.x, y - b.y) < 14) {
    ctx.stop(b);
    if (b.anim === 'walk') ctx.setAnim(b, 'idle');
    return;
  }
  ctx.moveTo(x, y, mul, ctx.dt).next();
}

function nearest(ctx: BossCtx, x: number, y: number): { x: number; y: number } | null {
  let best = Infinity;
  let out: { x: number; y: number } | null = null;
  for (const p of ctx.world.players) {
    if (!p.alive || p.downed) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < best) {
      best = d;
      out = p;
    }
  }
  return out;
}

/** 쉬는 동안의 걸음: 단계 1–2 는 해알 520 안에서 가까운 밤손님 쪽으로, 단계 3 은 해알을 쫓는다 */
function roam(ctx: BossCtx): void {
  const b = ctx.boss;
  if (ctx.phase === 0) {
    ctx.stop(b);
    return;
  }
  const egg = eggOf(ctx);
  if (egg === null) {
    ctx.stop(b);
    return;
  }
  const mul = WALK[ctx.phase] ?? 1;
  if (ctx.phase >= 3) {
    const d = Math.hypot(egg.x - b.x, egg.y - b.y);
    if (d < b.radius + HAEAL_RADIUS + 10) ctx.stop(b);
    else walkTick(ctx, egg.x, egg.y, mul);
    return;
  }
  const p = nearest(ctx, b.x, b.y);
  if (p === null) {
    ctx.stop(b);
    return;
  }
  let tx = p.x;
  let ty = p.y;
  const far = Math.hypot(tx - egg.x, ty - egg.y);
  if (far > LEASH) {
    tx = egg.x + ((tx - egg.x) * LEASH) / far;
    ty = egg.y + ((ty - egg.y) * LEASH) / far;
  }
  // 밤손님에게 붙지는 않는다(몸 둘레 + 120 에서 선다)
  if (Math.hypot(p.x - b.x, p.y - b.y) < b.radius + 120) {
    ctx.stop(b);
    if (b.anim === 'walk') ctx.setAnim(b, 'idle');
    return;
  }
  walkTick(ctx, tx, ty, mul);
}

function* wait(ctx: BossCtx, sec: number, each?: (t: number) => void): Script {
  yield* hold(ctx, sec, (t) => {
    ctx.stop(ctx.boss);
    keep(ctx);
    if (each !== undefined) each(t);
  });
}

/** 쉼: hold 1.2–1.8초. 걷는다 */
function* rest(ctx: BossCtx, sec?: number): Script {
  ctx.setAnim(ctx.boss, 'idle');
  yield* hold(ctx, sec ?? ctx.rng.range(1.2, 1.8), () => {
    keep(ctx);
    roam(ctx);
  });
  ctx.stop(ctx.boss);
  ctx.setAnim(ctx.boss, 'idle');
}

/** 해알을 굴린다: angle 쪽으로 */
function roll(ctx: BossCtx, angle: number): void {
  const egg = eggOf(ctx);
  if (egg === null) return;
  startRoll(ctx.boss, egg, ctx.world, angle);
  ctx.fx('dust', egg.x, egg.y + 20, { s: 1.4, c: P.dawn });
}

/** 해알에서 밤손님들이 있는 쪽(평균 방향) */
function crowdAngle(ctx: BossCtx, x: number, y: number): number | null {
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (const p of ctx.world.players) {
    if (!p.alive || p.downed) continue;
    const d = Math.hypot(p.x - x, p.y - y) || 1;
    sx += (p.x - x) / d;
    sy += (p.y - y) / d;
    n++;
  }
  if (n === 0 || Math.hypot(sx, sy) < 1e-6) return null;
  return Math.atan2(sy, sx);
}

/** 네 대각선 가운데 밤손님이 가장 적은 쪽 */
function emptiest(ctx: BossCtx, x: number, y: number): number {
  const dirs = [Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4, -Math.PI / 4];
  let best: number[] = [];
  let bn = Infinity;
  for (const a of dirs) {
    let n = 0;
    for (const p of ctx.world.players) {
      if (!p.alive || p.downed) continue;
      let diff = Math.atan2(p.y - y, p.x - x) - a;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) <= Math.PI / 4) n++;
    }
    if (n < bn) {
      bn = n;
      best = [a];
    } else if (n === bn) best.push(a);
  }
  return ctx.rng.pick(best);
}

// ── 무늬 ───────────────────────────────────────────────────────────────────

/** 1. 뒤척이기: windup 0.6 → 볕살 여섯 × 세 번(π/9 씩 돌린다, 0.7초 간격) */
function* dwicheogigi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  yield* wait(ctx, 0.6);
  ctx.setAnim(b, 'idle');
  const a0 = ctx.rng.angle();
  const r0 = ctx.phase === 0 ? BEAM.r0Sit : BEAM.r0Egg;
  for (let k = 0; k < 3; k++) {
    if (k > 0) yield* wait(ctx, 0.7);
    beams(ctx, 6, a0 + (k * Math.PI) / 9, r0, 110, 1.0, 16);
  }
  yield* wait(ctx, 1.0);
  yield* rest(ctx);
}

/** 2. 껍데기 비: 밤손님마다 하나는 그 밤손님과 해 사이에. 모두 셋(단계 2–3: 넷) */
function* kkeopdegibi(ctx: BossCtx): Script {
  const b = ctx.boss;
  if (shellCount(ctx) >= DROP.cap) {
    yield* wait(ctx, 0.1);
    return;
  }
  if (first(ctx, 'shells')) ctx.bark(SHELLS);
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  yield* wait(ctx, 0.4);
  rainShells(ctx, ctx.phase >= 2 ? 4 : 3, true);
  ctx.setAnim(b, 'idle');
  yield* wait(ctx, DROP.delay);
  yield* rest(ctx);
}

/** 3. 날개 쓸기: 왼날개 cone → 0.4초 뒤 오른날개(피해 WING.damage) */
function* nalgaesseulgi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  const a = ctx.aim(b);
  ctx.setAnim(b, 'attack');
  ctx.zone(b, { x: b.x, y: b.y, angle: a - 0.6, shape: { kind: 'cone', r: 360, arc: 1.5 }, visual: 'slam', color: P.henRust, delay: 0.7, duration: 0, damage: WING.damage });
  yield* wait(ctx, 0.4);
  const a2 = ctx.aim(b);
  ctx.zone(b, { x: b.x, y: b.y, angle: a2 + 0.6, shape: { kind: 'cone', r: 360, arc: 1.5 }, visual: 'slam', color: P.henRust, delay: 0.5, duration: 0, damage: WING.damage });
  yield* wait(ctx, 0.3);
  ctx.fx('feathers', b.x + Math.cos(a - 0.6) * 140, b.y + Math.sin(a - 0.6) * 140, { n: 8, a: a - 0.6, c: P.henRust });
  yield* wait(ctx, 0.2);
  ctx.fx('feathers', b.x + Math.cos(a2 + 0.6) * 140, b.y + Math.sin(a2 + 0.6) * 140, { n: 8, a: a2 + 0.6, c: P.henRust });
  ctx.fx('sfx', b.x, b.y, { str: 'swish' });
  yield* wait(ctx, 0.2);
  yield* rest(ctx);
}

/** 4. 해돋이: 「곧.」 → 울음 7초. 다 울면 해에서 볕살 서른둘이 두 번(반 칸 돌려) */
function* haedoji(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.bark(SOON);
  const done = yield* step(ctx.crow({ charge: SUNRISE.charge, damage: SUNRISE.damage, radius: SUNRISE.radius, cut: SUNRISE.cut }), (t) => {
    ctx.stop(b);
    keep(ctx);
    if (Math.abs(t - 1.0) < ctx.dt / 2) rainShells(ctx, 2, true);
  });
  if (!done) {
    yield* step(daze(ctx, 1.6, STIR), () => keep(ctx));
    yield* rest(ctx);
    return;
  }
  const r0 = r0Now(ctx);
  const a0 = ctx.rng.angle();
  ctx.fx('flash', b.x, b.y, { s: 0.6, c: P.dawnHot });
  beams(ctx, SUNRISE.rays, a0, r0, SUNRISE.width, SUNRISE.delay, SUNRISE.rayDamage, SUNRISE.maxLen);
  yield* wait(ctx, 0.6);
  beams(ctx, SUNRISE.rays, a0 + Math.PI / SUNRISE.rays, r0, SUNRISE.width, SUNRISE.delay, SUNRISE.rayDamage, SUNRISE.maxLen);
  ctx.fx('sfx', b.x, b.y, { str: 'dawn' });
  yield* wait(ctx, SUNRISE.delay + 0.2);
  yield* rest(ctx);
}

/** 5. 볕살 돌리기: 해알에서 셋(단계 2: 넷)이 ω 0.5 로 6초 돈다. 0.15초마다 한 장씩. 어미는 걷는다 */
function* byeotsaldolligi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const n = ctx.phase >= 2 ? 4 : 3;
  const dir = (b.data[KE.dir] ?? 1) > 0 ? 1 : -1;
  b.data[KE.dir] = -dir;
  const s = source(ctx);
  const p = nearest(ctx, s.x, s.y);
  let th = (p !== null ? Math.atan2(p.y - s.y, p.x - s.x) : ctx.rng.angle()) - dir * 1.0;
  ctx.setAnim(b, 'windup');
  yield* wait(ctx, 0.4);
  ctx.setAnim(b, 'idle');
  yield* hold(ctx, SWEEP.time, () => {
    keep(ctx);
    roam(ctx);
    th += dir * SWEEP.w * ctx.dt;
    relay(ctx, 'sweep', SWEEP.every, () => beams(ctx, n, th, BEAM.r0Egg, SWEEP.width, SWEEP.delay, SWEEP.damage));
  });
  yield* rest(ctx, 1.2);
}

/** 6. 모이 쪼기: 표적 쪽으로 네 번 쫀다(140 앞에 r 100). 뒤에 두리번거린다(틈 1.6초) */
function* moijjokgi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.bark(PECK);
  const hw = ctx.arena.w / 2 - b.radius;
  const hh = ctx.arena.h / 2 - b.radius;
  for (let k = 0; k < 4; k++) {
    const a = ctx.aim(b);
    const x = Math.max(-hw, Math.min(hw, b.x + Math.cos(a) * 140));
    const y = Math.max(-hh, Math.min(hh, b.y + Math.sin(a) * 140));
    ctx.stop(b);
    ctx.setAnim(b, 'windup');
    ctx.zone(b, { x, y, shape: { kind: 'circle', r: 100 }, visual: 'slam', color: P.henRust, delay: 0.6, duration: 0, damage: 16 });
    yield* wait(ctx, 0.6);
    ctx.setAnim(b, 'attack');
    ctx.fx('dust', x, y + 10, { s: 1.4, c: P.paperAged });
    yield* step(ctx.moveTo(x, y, 4, 0.5), () => keep(ctx));
  }
  yield* step(daze(ctx, 1.6), () => keep(ctx));
  yield* rest(ctx);
}

/** 날개 털기 k 번째 고리(0 부터)를 첫 고리에서 돌리는 각. 칸(2π/24)의 0 · 1/2 · 1/4 · 3/4 */
export function ringTurn(k: number): number {
  if (k <= 0) return 0;
  if (k === 1) return Math.PI / 24;
  return ((2 * k - 3) * Math.PI) / 48;
}

/** 7. 날개 털기: windup 0.8 → 깃 고리 24 → 0.5초 뒤 반 칸 돌린 24 (단계 2 부터 0.5초 뒤 한 겹 더, 단계 3 은 두 겹 더) */
function* nalgaeteolgi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  yield* wait(ctx, 0.8);
  ctx.setAnim(b, 'attack');
  const a = ctx.rng.angle();
  ctx.pattern(b, { shape: 'ring', proj: 'eb.feather', count: 24, speed: 170, damage: 8, angle: a });
  ctx.fx('feathers', b.x, b.y - 40, { n: 14, s: 1.3, c: P.henBrown });
  yield* wait(ctx, 0.5);
  ctx.pattern(b, { shape: 'ring', proj: 'eb.feather', count: 24, speed: 170, damage: 8, angle: a + ringTurn(1) });
  ctx.fx('sfx', b.x, b.y, { str: 'swish' });
  for (let k = 2; k < WING.rings[Math.min(ctx.phase, WING.rings.length - 1)]!; k++) {
    // 단계 2 부터: 고리가 한 겹 더, 반의반 칸(셋째 고리) · 반의반 칸 셋(넷째 고리) 돌려 조금 빠르게(조율 4차).
    // 조율 5차: k·π/48 은 셋째 고리가 둘째(π/24)와 같은 각이었다 → (2k − 3)·π/48 = π/48 · 3π/48
    yield* wait(ctx, 0.5);
    ctx.pattern(b, { shape: 'ring', proj: 'eb.feather', count: 24, speed: 170 + 20 * (k - 1), damage: 8, angle: a + ringTurn(k) });
    ctx.fx('feathers', b.x, b.y - 40, { n: 8, s: 1.1, c: P.henBrown });
  }
  yield* wait(ctx, 0.4);
  yield* rest(ctx);
}

/** 8. 품기 (단계 3 우선): 해알 곁에 앉아 4초. t 2.0 에 뒤척이기 한 번(r0 150) → 해알이 빠져나간다 */
function* pumgi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const egg = eggOf(ctx);
  if (egg === null) {
    yield* wait(ctx, 0.1);
    return;
  }
  b.data[EM.egg] = EGG_NEST;
  b.data[KE.rotHold] = 1;
  // 해알 쪽을 본다
  ctx.moveTo(egg.x, egg.y, 0.01, ctx.dt).next();
  ctx.stop(b);
  ctx.setAnim(b, 'stun');
  ctx.fx('dust', b.x, b.y + 20, { s: 1.6, c: P.paperAged });
  yield* hold(ctx, 4.0, (t) => {
    ctx.stop(b);
    keep(ctx);
    if (Math.abs(t - 1.4) < ctx.dt / 2) ctx.setAnim(b, 'windup');
    if (Math.abs(t - 2.0) < ctx.dt / 2) {
      ctx.setAnim(b, 'stun');
      beams(ctx, 6, ctx.rng.angle(), BEAM.r0Sit, 110, 1.0, 16);
    }
    // 깃 고리의 전조: 일어나기 0.4초 전에 몸을 추스른다
    if (Math.abs(t - 3.6) < ctx.dt / 2) ctx.setAnim(b, 'windup');
  });
  b.data[KE.rotHold] = 0;
  const away = crowdAngle(ctx, egg.x, egg.y);
  roll(ctx, away !== null ? away + Math.PI : emptiest(ctx, egg.x, egg.y));
  ctx.pattern(b, { shape: 'ring', proj: 'eb.feather', count: 16, speed: 200, damage: 8, angle: ctx.rng.angle() });
  ctx.bark(ROLL);
  ctx.setAnim(b, 'attack');
  b.data[KE.hugAt] = ctx.time + HUG_GAP;
  yield* wait(ctx, 0.5);
  yield* rest(ctx);
}

const P_TOSS: BossPattern = { id: 'dwicheogigi', weight: 3, cooldown: 3, run: dwicheogigi };
const P_RAIN: BossPattern = { id: 'kkeopdegibi', weight: 2, cooldown: 7, run: kkeopdegibi };
const P_SWEEP: BossPattern = { id: 'nalgaesseulgi', weight: 3, cooldown: 4, range: [0, 380], run: nalgaesseulgi };
const P_SUN: BossPattern = { id: 'haedoji', weight: 1, cooldown: 26, run: haedoji };
const P_SUN_LATE: BossPattern = { id: 'haedoji', weight: 1, cooldown: 20, run: haedoji };
const P_TURN: BossPattern = { id: 'byeotsaldolligi', weight: 3, cooldown: 6, run: byeotsaldolligi };
const P_PECK: BossPattern = { id: 'moijjokgi', weight: 3, cooldown: 5, range: [0, 640], run: moijjokgi };
const P_SHAKE: BossPattern = { id: 'nalgaeteolgi', weight: 2, cooldown: 8, run: nalgaeteolgi };
const P_HUG: BossPattern = { id: 'pumgi', run: pumgi };

/** 싸움 16초 = 등장 연출 2.2초 + 단계 0 의 13.8초 */
const FIRST_SUNRISE = 16 - 2.2;

/** 단계 0: 첫 무늬 뒤척이기. 해돋이는 싸움 16초에 처음, 그 뒤 26초마다(엔진은 단계 0 의 해돋이를 고르지 않는다) */
function lead0(c: BossCtx): BossPattern | null {
  if (first(c)) return P_TOSS;
  const d = c.boss.data;
  const due = d[KE.dawn0] ?? (d[KE.t0] ?? c.time) + FIRST_SUNRISE;
  if (c.time >= due - 1e-6) {
    d[KE.dawn0] = c.time + (P_SUN.cooldown ?? 26);
    return P_SUN;
  }
  return null;
}

/** 단계 3: 해알 곁이면 품기 */
function lead3(c: BossCtx): BossPattern | null {
  const b = c.boss;
  const egg = eggOf(c);
  if (egg === null || c.time < (b.data[KE.hugAt] ?? 0)) return null;
  if ((b.data[EM.egg] ?? EGG_NEST) !== EGG_ROLL) return null;
  return Math.hypot(egg.x - b.x, egg.y - b.y) <= HUG ? P_HUG : null;
}

// ── 단계 들어서기 ──────────────────────────────────────────────────────────

/** 단계 0: 고개를 든다 → 껍데기 둘이 둥지 좌우 420 에 */
function* enter0(ctx: BossCtx): Script {
  const b = ctx.boss;
  b.data[KE.t0] = ctx.time;
  b.data[KE.nx] = b.x;
  b.data[KE.ny] = b.y;
  b.data[EM.egg] = EGG_NEST;
  clearDrops(b);
  ctx.setAnim(b, 'windup');
  ctx.bark(WOKE);
  yield* wait(ctx, 1.2);
  ctx.setAnim(b, 'idle');
  dropShell(ctx, b.x - 420, b.y, false);
  dropShell(ctx, b.x + 420, b.y, false);
  yield* wait(ctx, 1.8);
}

/** 단계 1: 일어나 150 앞으로 걸어 나온다 → 둥지 자리에 해알 */
function* enter1(ctx: BossCtx): Script {
  const b = ctx.boss;
  clearDrops(b);
  const nx = b.data[KE.nx] ?? b.x;
  const ny = b.data[KE.ny] ?? b.y;
  ctx.setAnim(b, 'windup');
  ctx.fx('shake', b.x, b.y, { s: 0.3 });
  ctx.fx('dust', b.x, b.y + 30, { s: 2.2, c: P.paperAged });
  yield* wait(ctx, 1.2);
  const a = ctx.aim(b);
  yield* step(ctx.moveTo(nx + Math.cos(a) * 150, ny + Math.sin(a) * 150, 1.6, 1.3), () => keep(ctx));
  ctx.stop(b);
  b.data[EM.egg] = EGG_NEST;
  if (eggOf(ctx) === null) ctx.spawn('haeal', nx, ny, { spawnT: 0.6 });
  b.data[KE.shown] = 1;
  b.data[KE.ex] = nx;
  b.data[KE.ey] = ny;
  ctx.fx('flash', nx, ny, { s: 0.5, c: P.dawn });
  ctx.bark(ROSE);
  ctx.setAnim(b, 'idle');
  yield* wait(ctx, 0.7);
}

/** 단계 2: 날개를 두 번 턴다 → 껍데기 셋 */
function* enter2(ctx: BossCtx): Script {
  const b = ctx.boss;
  clearDrops(b);
  ctx.bark(SHAKE);
  for (let k = 0; k < 2; k++) {
    ctx.setAnim(b, 'attack');
    ctx.fx('feathers', b.x, b.y - 50, { n: 18, s: 1.5, c: P.henBrown });
    ctx.fx('shake', b.x, b.y, { s: 0.4 });
    yield* wait(ctx, 0.6);
  }
  ctx.setAnim(b, 'idle');
  rainShells(ctx, 3, false);
  yield* wait(ctx, 1.4);
}

/** 단계 3: 부리로 해알을 민다 → 해가 구른다(밤손님이 가장 적은 쪽으로) */
function* enter3(ctx: BossCtx): Script {
  const b = ctx.boss;
  clearDrops(b);
  b.data[KE.rotHold] = 0;
  // 방금 민 해알 곁이다: 해알이 한 바퀴 돌아올 때까지는 품지 않는다
  b.data[KE.hugAt] = ctx.time + HUG_GAP;
  const egg = eggOf(ctx);
  if (egg !== null) {
    // 해알을 앞에 두고 비스듬히 아래(화면 앞쪽)에 앉는다: 그림에서 어미의 몸과 내린 날개가 알을 덮는다.
    // 둘이 밀어내지 않을 만큼만 붙는다(닭끼리 미는 거리는 반지름 합의 0.9)
    const a = b.x >= egg.x ? 0.6 : Math.PI - 0.6;
    const gap = (b.radius + HAEAL_RADIUS) * 0.92;
    yield* step(ctx.moveTo(egg.x + Math.cos(a) * gap, egg.y + Math.sin(a) * gap, 2, 1.6), () => keep(ctx));
  }
  ctx.stop(b);
  ctx.setAnim(b, 'attack');
  ctx.bark(ROLL);
  const e2 = eggOf(ctx);
  b.data[KE.rot] = ctx.rng.angle();
  b.data[KE.rotHold] = 1;
  if (e2 !== null) roll(ctx, emptiest(ctx, e2.x, e2.y));
  yield* wait(ctx, 0.6);
  ctx.setAnim(b, 'idle');
  yield* wait(ctx, 0.6);
  b.data[KE.rotHold] = 0;
}

/** 도로 앉을 때 어미의 발이 해알 밑동보다 앞(아래)으로 오는 거리(px) */
const SIT_OVER_DY = 10;

/**
 * 앉은 뒤 걷히기까지(초): 앉고(0.45) · 품은 채 있다가 1.2초부터 앉은 그대로 땅에 잠기고(0.95) · 잠긴 채 잠깐.
 * 리그의 품고 앉은 몸(render/rigs/chicken/pose.ts SIT_SINK_AT 1.2 · SINK_TIME 0.95)과 맞춘 값
 */
const SIT_HOLD = 2.35;

/**
 * 도로 앉기 (3.85초 안): 해알이 서고, 어미가 해알 자리까지 걸어가(1.5초 안) 해알 위에 날개를 내려 덮고 앉는다.
 * 어미의 발이 해알 밑동보다 조금 앞(아래)에 오게 앉아 부푼 몸이 해알 앞을 가리고(그리는 차례가 해알 뒤다),
 * 떠 있던 해알은 어미 등 뒤로 천천히 잠겨 날개 밑에 든다. 날개 밑으로 빛이 조금 샌 뒤, 어미가 앉은 그대로 둥지에 잠긴다
 * (툭 사라지지 않는다)
 */
function* death(ctx: BossCtx): Script {
  const b = ctx.boss;
  b.data[EM.egg] = EGG_NEST;
  b.data[KE.rotHold] = 1;
  const egg = eggOf(ctx);
  if (egg !== null) {
    const tx = egg.x;
    const ty = egg.y + SIT_OVER_DY;
    // 1.5초 안에 해알 자리까지 간다: 멀면 그만큼 서두른다. 해알은 무거워 밀리지 않고, 우두머리는 밀어내기를 받지 않는다
    const hurry = Math.max(1.5, Math.hypot(tx - b.x, ty - b.y) / (SPEED * 1.35));
    yield* ctx.moveTo(tx, ty, hurry, 1.5);
  }
  ctx.stop(b);
  ctx.setAnim(b, 'spawn');
  yield* hold(ctx, SIT_HOLD, (t) => {
    ctx.stop(b);
    // 날개 밑으로 빛이 든다: 0.6초부터 0.2초 간격으로 아주 작게 셋
    for (let k = 0; k < 3; k++) if (Math.abs(t - 0.6 - 0.2 * k) < ctx.dt / 2) ctx.fx('dust', b.x + (k - 1) * 40, b.y + 16, { s: 0.4, c: P.dawn });
    // 어미가 내려앉으면 해알이 날개 밑으로 든다: 떠 있던 해알이 어미 등 뒤로 천천히 잠긴다(쓰러진 그림의 burrow)
    if (Math.abs(t - 0.3) < ctx.dt / 2) for (const h of mates(ctx.world, 'haeal')) ctx.setAnim(h, 'burrow');
    // 흩어진 껍데기는 어미가 앉고 나면 땅에 잠긴다(엔진이 걷을 때 툭 사라지지 않게. 껍데기는 처치가 아니다)
    if (Math.abs(t - 0.8) < ctx.dt / 2) for (const s of mates(ctx.world, 'haekkeopdegi')) ctx.setAnim(s, 'burrow');
  });
}

export default defineBoss({
  id: 'eomi',
  name: { ko: '어미' },
  title: { ko: '해를 품은 닭' },
  act: 0,
  look: {
    body: 'hen',
    size: 220,
    palette: { body: P.henBrown, wing: P.henRust, tail: P.henBrown, mark: P.dawn },
    comb: 'droop',
    wattle: true,
    tail: 'fan',
    eye: 'sleepy',
    beak: 'short',
    pattern: 'speckled',
    aura: { kind: 'dawn', color: P.dawn },
    gait: 0.1,
  },
  overlay: 'eomi',
  hp: 16000,
  speed: SPEED,
  radius: 88,
  touch: 16,
  resist: { fire: 0.5, frost: 1.2 },
  theme: 3,
  unlock: 'ach.ppurimit',
  bar: { paper: P.paperAged, ink: P.henBrown, seal: '품', edge: 'gold' },
  phases: [
    { until: 0.78, enter: enter0, patterns: ahead(lead0, [P_TOSS, P_RAIN, P_SWEEP, reserve('haedoji')]), rest: [0.05, 0.05], move: { kind: 'static' } },
    {
      until: 0.54,
      enter: enter1,
      patterns: ahead((c) => (first(c) ? P_TURN : null), [P_TURN, P_PECK, P_RAIN, P_SWEEP, P_SUN]),
      rest: [0.05, 0.05],
      move: { kind: 'static' },
    },
    {
      until: 0.28,
      enter: enter2,
      patterns: ahead((c) => (first(c) ? P_SUN_LATE : null), [P_TURN, P_PECK, P_RAIN, P_SWEEP, P_SUN_LATE, P_SHAKE]),
      rest: [0.05, 0.05],
      move: { kind: 'static' },
      speedMul: WALK[2],
    },
    {
      until: 0,
      enter: enter3,
      patterns: ahead(lead3, [P_PECK, P_RAIN, P_SWEEP, P_SHAKE, P_SUN_LATE]),
      rest: [0.05, 0.05],
      move: { kind: 'static' },
      // 쫓는 모습: 잠이 깬 눈, 목을 앞으로 빼고 총총 걷는다(날개는 덧그림이 반쯤 편다). 쓰러질 때(spawn)는 단계 2 모습이다
      look: { gait: 1, eye: 'dot' },
    },
  ],
  intro: [{ ko: '뿌리 밑에서 커다란 닭이 고개를 든다.' }, { ko: '자다 깬 얼굴이다.' }],
  outro: { ko: '뿌리 밑이 도로 어두워졌다.' },
  blurb: { ko: '해를 품고 앉은 닭이다. 자정에 깨서 성이 났다.' },
  lore: [
    { ko: '하루에 한 번 일어나 모이를 먹고 알을 굴린다.' },
    { ko: '볕은 해 껍데기 뒤까지 닿지 않는다.' },
    { ko: '싸움이 끝나면 어미는 도로 앉는다. 다음 자정까지 잔다.' },
  ],
  death,
});
