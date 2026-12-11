import { P } from '@/render/palette';
import { defineBoss } from '@/sim/registry';
import type { BossCtx, BossPattern, Enemy, LText, Script, WorldView } from '@/sim/types';
import { DOOR_INSET, seatAt } from '../enemies/munhasaeng';
import { ahead, answered, daze, first, hold, mates, reserve, rushed, sinkAway } from './_kit';

/**
 * 오골 — 사경의 우두머리, 말수가 적은 칼 (docs/plan/bosses.md 9장). 맞수 겨루기다. 탄이 거의 없다.
 *  한 칼씩 길게 보여 주고 벤다. 일찍 구르면 늦은 칼에 걸리고, 칼을 거둔 동안 치면 받아친다.
 *  고유 규칙 「받아치기」: 자세(먹 부채꼴 r 640 · arc 1.6, 그려진 뒤 1.4초) 동안 칼 앞(0.8 rad 안)에서 친 피해는 0 이다
 *  (BossDef.guard 가 오골이 깐 먹 부채꼴을 읽는다: 장판은 모든 기기에 같이 있다. 막으면 엔진이 spark 를 낸다).
 *  자세가 끝나는 틱에 표적이 칼 앞이면 받아치고, 벗어나 있으면 등을 잡힌 것이다(hurt 1.2초, 칼을 고쳐 쥔다).
 *  단계 0 (60% 까지): 한 칼 · 늦은 칼 · 세 칼 · 받아치기.
 *  단계 1 (25% 까지): 칼을 꽂고 문하생 셋을 앉힌다. + 발도 · 검기.
 *  단계 2: 눈가리개를 푼다. 첫 무늬 발도. 전조가 짧아지고 자세는 1.1초, 받아치기가 잦다. 벤 자리(먹 선)가 2.5초 남는다.
 * 덧그림(rigs/bosses/ogol)이 읽는 신호: windup 자세(가닥이 멎는다) · attack 벤 뒤 먹 한 획 · stun 칼을 꽂고 기댄다 ·
 * hurt 칼을 고쳐 쥔다 · 단계 0–1 눈가리개(단계 1 은 흘러내림) · 단계 2 붉은 눈.
 */

const RUSHED: LText = { ko: '서둘렀다.' };
const TAKE_TURNS: LText = { ko: '차례를 지켜라.' };
const NOW_I_LOOK: LText = { ko: '이제 보고 벤다.' };
/** 칼자국 fx 의 색. fx 의 기본(celadon)은 밤손님 쪽 색이다 */
const SLASH = P.cinnabar;

/** 자세(받아치기). draw = 먹 부채꼴이 그려지는 시간 · hold = 그려진 뒤 자세 [단계 0–1, 단계 2] · front = 칼 앞의 반폭 */
export const STANCE = Object.freeze({ r: 640, arc: 1.6, draw: 0.45, hold: 1.4, hold2: 1.1, front: 0.8 });
/** 받아치는 칼: 표적까지 + beyond */
export const COUNTER = Object.freeze({ windup: 0.45, speed: 2000, beyond: 160, damage: 16, width: 44, rest: 0.5, gap: 1.2 });
/** 한 칼 */
export const ONE = Object.freeze({ windup: 1.1, windup2: 0.9, speed: 1800, dist: 540, damage: 10, width: 40, gap: 0.9 });
/** 되베기(조율 5차, 단계 from 부터): 한 칼 끝에서 돌아서서 다시 벤다. 새 전조 선 windup 초 */
export const BACK = Object.freeze({ from: 1, windup: 0.7, speed: 1800, dist: 360, damage: 10, width: 40, lead: 0.35 });
/** 늦은 칼: 첫 선(cinnabar)의 전조 → 다시 놓인 선의 전조 */
export const LATE = Object.freeze({ delay: 0.9, delay2: 0.8, windup: 1.0, windup2: 0.85 });
/** 세 칼 */
export const THREE = Object.freeze({ r: 200, arc: 1.6, delay: 0.6, next: 0.45, turn: 0.8, damage: 11, pause: 0.7 });
export const THRUST = Object.freeze({ windup: 0.5, speed: 1600, dist: 480, damage: 13, width: 36, gap: 0.8 });
/** 발도: 넓은 선 → 좁은 선(돌진의 전조) → 흉터 셋 → 무릎. 단계 wallFrom 부터 넓은 선과 함께 칼바람 벽(빈자리는 선에서 비켜 있다) */
export const DRAW = Object.freeze({ wide: 70, first: 1.0, windup: 1.5, speed: 2400, dist: 1200, damage: 18, width: 44, after: 0.5, wallFrom: 1 });
export const SCARS = Object.freeze({ len: 360, width: 36, delay: 0.6, damage: 10, gap: 1.4 });
/** 검기 */
export const WAVE = Object.freeze({ windup: 0.9, again: 0.45, speed: 420, damage: 8, lead: 0.9, spread: 0.8, wallFrom: 2 });
/**
 * 칼바람 벽(조율 4–5차). 초승달이 나란히 선 벽(한 자리가 빈다)이 표적 쪽으로 간다. 그림 너비 130 이 겹쳐 하나의 벽으로 보인다.
 * 맞는 폭이 넓어(반지름 40) 걸어서는 사이로 못 지난다. 빈자리로 들어가거나 끝을 돌아 나가거나, 곧게 굴러 뚫는다
 * (겹치는 길이 104 를 0.12초 안에 지나 가장 짧은 구르기 무적 0.22초 안이다. 구르기 하나를 쓰게 하는 것까지가 벽의 몫).
 * 칼을 드는 동안(raise, 전조) 벽이 지날 길을 주사 줄로 먼저 긋는다: 초승달 자리마다 lane 길이로 깔고 빈자리만 비운다.
 */
export const WALL = Object.freeze({ count: 9, gap: 1, speed: 300, damage: 5, raise: 0.8, lane: 600 });
/**
 * 서두른 손(조율 4–5차): 무늬를 고를 때, 앞 무늬를 고른 뒤(since 초 넘게 지났으면) 1초에 최대 체력의 rate 넘게 깎였으면
 * 하던 차례 대신 되받는다: 「서둘렀다.」 + 칼바람 벽 walls 개(단계별) → 빈자리를 지나온 쪽을 벤다(빈자리 베기). 되받은 뒤 rest 초는 쉰다
 */
export const HASTE = Object.freeze({ rate: 0.018, since: 1.5, rest: 4, chain: 2, walls: [3, 3, 4] as const });
/** 빈자리 베기: 마지막 벽 뒤 pause 초 → 표적이 걷는 쪽을 lead 초 앞서 한 칼처럼 벤다(전조 windup 초) → 틈 */
export const GAP_CUT = Object.freeze({ pause: 0.3, windup: 0.8, speed: 1800, dist: 540, damage: 10, width: 40, gap: 0.9, lead: 0.35 });
/** 단계 2: 벤 자리 */
export const SCAR_LINE = Object.freeze({ duration: 2.5, tick: 0.5, damage: 4 });

const late = (ctx: BossCtx): boolean => ctx.phase >= 2;

/** a 와 b 의 각 차이(−π..π) */
function wrap(d: number): number {
  let x = d % (Math.PI * 2);
  if (x > Math.PI) x -= Math.PI * 2;
  if (x < -Math.PI) x += Math.PI * 2;
  return x;
}

/** 오골이 지금 그려 놓은 자세의 먹 부채꼴(다 그려진 것). 없으면 null. guard 와 무늬가 함께 쓴다 */
export function stanceZone(b: Enemy, world: WorldView): { angle: number } | null {
  for (const z of world.zones) {
    if (z.dead || z.team !== 1 || z.ownerId !== b.id || z.visual !== 'ink') continue;
    if (z.shape.kind !== 'cone' || z.shape.r !== STANCE.r) continue;
    if (z.age < z.delay) continue;
    return z;
  }
  return null;
}

/** (x, y) 가 자세 각 angle 의 칼 앞인가 */
function inFront(b: Enemy, x: number, y: number, angle: number): boolean {
  return Math.abs(wrap(Math.atan2(y - b.y, x - b.x) - angle)) <= STANCE.front;
}

/** 바라보는 쪽만 x 로 돌린다(걷지 않는다) */
function face(ctx: BossCtx, x: number): void {
  const dx = x - ctx.boss.x;
  if (Math.abs(dx) > 2) ctx.lockFacing(ctx.boss, 0, dx > 0 ? 1 : -1);
}

/** 단계 2: 벤 선이 먹 자국으로 남는다 */
function scarLine(ctx: BossCtx, x0: number, y0: number, angle: number, len: number, width: number): void {
  if (!late(ctx) || len < 20) return;
  ctx.zone(ctx.boss, {
    x: x0,
    y: y0,
    angle,
    shape: { kind: 'line', len, width },
    visual: 'ink',
    delay: 0.45,
    duration: SCAR_LINE.duration,
    tick: SCAR_LINE.tick,
    damage: SCAR_LINE.damage,
  });
}

/** 벤다: charge 를 돌린다. scar 면(한 칼 · 늦은 칼 · 발도) 단계 2 에서 지나온 선을 남긴다 */
function* cut(ctx: BossCtx, angle: number, o: { windup: number; speed: number; dist: number; damage: number; width: number }, scar = false): Script {
  const b = ctx.boss;
  const x0 = b.x;
  const y0 = b.y;
  yield* ctx.charge(angle, o);
  ctx.fx('slash', b.x, b.y, { a: angle, s: 70, c: SLASH });
  if (scar) scarLine(ctx, x0, y0, angle, Math.hypot(b.x - x0, b.y - y0), o.width);
}

/** 칼바람 벽의 초승달 사이(맞는 지름 + 6, 엔진의 wall 과 같다)와 나가는 자리(몸 앞 0.6 반지름) */
const LANE_STEP = 86;

/** 칼바람 벽 k 번째 초승달의 옆 자리(벽 가운데에서) */
function laneSide(k: number): number {
  return (k - (WALL.count - 1) / 2) * LANE_STEP;
}

/** 전조: 벽이 지날 길을 angle 쪽으로 주사 줄로 긋는다. 빈자리(open 부터 WALL.gap 칸)를 사이에 두고 양쪽 묶음 하나씩 */
function lanes(ctx: BossCtx, angle: number, open: number, delay: number = WALL.raise): void {
  const b = ctx.boss;
  const ox = b.x + Math.cos(angle) * b.radius * 0.6;
  const oy = b.y + Math.sin(angle) * b.radius * 0.6;
  const px = -Math.sin(angle);
  const py = Math.cos(angle);
  const groups: Array<[number, number]> = [
    [0, open - 1],
    [open + WALL.gap, WALL.count - 1],
  ];
  for (const [k0, k1] of groups) {
    if (k1 < k0) continue;
    const mid = (laneSide(k0) + laneSide(k1)) / 2;
    const width = laneSide(k1) - laneSide(k0) + 80;
    ctx.zone(b, {
      x: ox + px * mid,
      y: oy + py * mid,
      angle,
      shape: { kind: 'line', len: WALL.lane, width },
      visual: 'telegraph',
      color: P.cinnabar,
      delay,
      duration: 0,
      damage: 0,
    });
  }
}

/** 칼바람 벽 하나: angle 쪽으로 초승달 벽(open 부터 WALL.gap 칸이 빈다). 전조의 줄과 같은 자리에서 나간다 */
function wall(ctx: BossCtx, angle: number, open: number): void {
  const b = ctx.boss;
  const ox = b.x + Math.cos(angle) * b.radius * 0.6;
  const oy = b.y + Math.sin(angle) * b.radius * 0.6;
  const px = -Math.sin(angle);
  const py = Math.cos(angle);
  ctx.setAnim(b, 'attack');
  for (let k = 0; k < WALL.count; k++) {
    if (k >= open && k < open + WALL.gap) continue;
    const d = laneSide(k);
    ctx.shoot(b, { proj: 'eb.crescent', x: ox + px * d, y: oy + py * d, angle, speed: WALL.speed, damage: WALL.damage });
  }
  ctx.fx('slash', b.x, b.y, { a: angle, s: 110, c: SLASH });
  ctx.fx('sfx', b.x, b.y, { str: 'swish' });
}

/** 되받기: 돌아서서 칼을 든다(raise, 전조: 벽이 지날 줄과 빈자리가 먼저 보인다) → 그 줄 그대로 칼바람 벽 하나 */
function* answer(ctx: BossCtx): Script {
  const b = ctx.boss;
  const t = ctx.target(b);
  if (t !== null) face(ctx, t.x);
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  const a = ctx.aim(b);
  const open = ctx.rng.int(0, WALL.count - WALL.gap);
  lanes(ctx, a, open);
  ctx.fx('spark', b.x + Math.cos(a) * b.radius, b.y + Math.sin(a) * b.radius, { s: 1.2 });
  ctx.fx('sfx', b.x, b.y, { str: 'kk_gaet' });
  yield* hold(ctx, WALL.raise, () => ctx.stop(b));
  wall(ctx, a, open);
}

/**
 * 서두른 손에 되받는다: 「서둘렀다.」 + 칼바람 벽(단계별 3 · 3 · 4) → 빈자리 베기: 빈자리로 지나온 손을 한 칼처럼 벤다
 * (전조 0.8초) → 틈 0.9초. 끝나면 answered: rest 초 동안은 다시 되받지 않는다
 */
function* hasteAnswer(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.bark(RUSHED);
  const n = HASTE.walls[Math.min(ctx.phase, HASTE.walls.length - 1)]!;
  for (let i = 0; i < n; i++) yield* answer(ctx);
  yield* hold(ctx, GAP_CUT.pause, () => ctx.stop(b));
  yield* cut(ctx, leadAim(ctx, GAP_CUT.speed / GAP_CUT.windup, GAP_CUT.lead), GAP_CUT, true);
  yield* daze(ctx, GAP_CUT.gap);
  answered(ctx, 'og');
}
/** 되받기는 pick 만 돌린다. 표에는 자리(reserve)만 둔다: 엔진이 그 자리를 골라도 아무것도 하지 않는다(조율 5차) */
const HASTE_P: BossPattern = { id: 'doebatgi', run: hasteAnswer };

// ── 무늬 ───────────────────────────────────────────────────────────────────

/**
 * 한 칼: 자세를 낮추고(전조 1.1초 · 단계 2 0.9초) 540 을 벤다 → 등을 보인 채 틈 0.9초.
 * 단계 1 부터는 벤 끝에서 돌아서서 되벤다(조율 5차): 옆으로 비켜 가는 쪽을 앞질러 새 전조 선(0.7초) → 360 → 그다음이 틈이다
 */
function* hankal(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  const o = { windup: late(ctx) ? ONE.windup2 : ONE.windup, speed: ONE.speed, dist: ONE.dist, damage: ONE.damage, width: ONE.width };
  yield* cut(ctx, ctx.aim(b), o, true);
  if (ctx.phase >= BACK.from) {
    const t = ctx.target(b);
    if (t !== null) face(ctx, t.x);
    ctx.fx('sfx', b.x, b.y, { str: 'kk_gaet' });
    yield* cut(ctx, leadAim(ctx, BACK.speed / BACK.windup, BACK.lead), BACK, true);
  }
  yield* daze(ctx, ONE.gap);
}

/** 늦은 칼: 주홍 전조 선(0.9초) → spark 와 함께 선이 표적의 지금 자리로 다시 놓인다 → 벤다 → 틈 0.9초 */
function* neujeunkal(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  const a0 = ctx.aim(b);
  const delay = late(ctx) ? LATE.delay2 : LATE.delay;
  ctx.setAnim(b, 'windup');
  ctx.zone(b, {
    x: b.x,
    y: b.y,
    angle: a0,
    shape: { kind: 'line', len: ONE.dist, width: ONE.width },
    visual: 'telegraph',
    color: P.cinnabar,
    delay,
    duration: 0,
    damage: 0,
  });
  yield* hold(ctx, delay, () => ctx.stop(b));
  ctx.fx('spark', b.x + Math.cos(a0) * b.radius, b.y + Math.sin(a0) * b.radius, { s: 1.4 });
  ctx.fx('sfx', b.x, b.y, { str: 'kk_gaet' });
  const o = { windup: late(ctx) ? LATE.windup2 : LATE.windup, speed: ONE.speed, dist: ONE.dist, damage: ONE.damage, width: ONE.width };
  yield* cut(ctx, ctx.aim(b), o, true);
  yield* daze(ctx, ONE.gap);
}

/** 세 칼: 부채꼴 둘(둘째는 각 +0.8) → 0.7초 멈춤 → 다시 겨눠 찌른다 → 틈 0.8초 */
function* sekal(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  const a1 = ctx.aim(b);
  const t = ctx.target(b);
  if (t !== null) face(ctx, t.x);
  ctx.setAnim(b, 'windup');
  const fan = (angle: number, delay: number): void => {
    ctx.zone(b, { x: b.x, y: b.y, angle, shape: { kind: 'cone', r: THREE.r, arc: THREE.arc }, visual: 'slam', delay, duration: 0, damage: THREE.damage });
  };
  fan(a1, THREE.delay);
  yield* hold(ctx, THREE.delay, () => ctx.stop(b));
  ctx.setAnim(b, 'attack');
  ctx.fx('slash', b.x, b.y, { a: a1, s: THREE.r, c: SLASH });
  const a2 = a1 + THREE.turn;
  fan(a2, THREE.next);
  yield* hold(ctx, THREE.next, () => ctx.stop(b));
  ctx.fx('slash', b.x, b.y, { a: a2, s: THREE.r, c: SLASH });
  ctx.setAnim(b, 'idle');
  // 멈춤이 덫이다: 둘을 피하고 곧장 다가서면 찔린다
  yield* hold(ctx, THREE.pause, () => ctx.stop(b));
  yield* cut(ctx, ctx.aim(b), THRUST);
  yield* daze(ctx, THRUST.gap);
}

/**
 * 받아치기: 칼을 거두고 선다. 먹 부채꼴(r 640 · arc 1.6 · 0.45초에 그려진다) 뒤 1.4초(단계 2 1.1초)가 자세다.
 * 자세 동안 돌아서지 않고 칼 앞의 피해를 받아넘긴다(guard). 끝나는 틱에 표적이 칼 앞이면 받아치고, 아니면 틈 1.2초.
 */
function* batachigi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  const a = ctx.aim(b);
  const t0 = ctx.target(b);
  if (t0 !== null) face(ctx, t0.x);
  ctx.setAnim(b, 'windup');
  ctx.fx('sfx', b.x, b.y, { str: 'kk_gaet' });
  const keep = late(ctx) ? STANCE.hold2 : STANCE.hold;
  ctx.zone(b, {
    x: b.x,
    y: b.y,
    angle: a,
    shape: { kind: 'cone', r: STANCE.r, arc: STANCE.arc },
    visual: 'ink',
    color: P.inkSoft,
    delay: STANCE.draw,
    duration: keep,
    damage: 0,
  });
  yield* hold(ctx, STANCE.draw + keep, () => {
    ctx.stop(b);
    if (b.anim !== 'windup') ctx.setAnim(b, 'windup');
  });
  const t = ctx.target(b);
  if (t !== null && inFront(b, t.x, t.y, a)) {
    ctx.bark(RUSHED);
    ctx.fx('sfx', b.x, b.y, { str: 'kk_gaeng' });
    const dist = Math.hypot(t.x - b.x, t.y - b.y) + COUNTER.beyond;
    yield* cut(ctx, Math.atan2(t.y - b.y, t.x - b.x), { windup: COUNTER.windup, speed: COUNTER.speed, dist, damage: COUNTER.damage, width: COUNTER.width });
    yield* hold(ctx, COUNTER.rest, () => ctx.stop(b));
    return;
  }
  // 등을 잡혔다: 자세를 풀고 칼을 고쳐 쥔다
  ctx.setAnim(b, 'hurt');
  yield* hold(ctx, COUNTER.gap, () => ctx.stop(b));
  ctx.setAnim(b, 'idle');
}

/** 발도: 넓은 전조 선(1.0초) → 좁아진 선(1.5초) → 1200 을 벤다 → 0.5초 뒤 수직 흉터 셋 → 무릎(틈 1.4초) */
function* baldo(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  const a = ctx.aim(b);
  const t = ctx.target(b);
  if (t !== null) face(ctx, t.x);
  ctx.setAnim(b, 'windup');
  ctx.zone(b, { x: b.x, y: b.y, angle: a, shape: { kind: 'line', len: DRAW.dist, width: DRAW.wide }, visual: 'telegraph', delay: DRAW.first, duration: 0, damage: 0 });
  // 조율 5차(단계 wallFrom 부터): 넓은 선과 함께 칼바람 벽의 줄을 긋는다. 빈자리는 벨 선(가운데 칸)에서 두 칸 이상 비켜 있다
  let open = -1;
  if (ctx.phase >= DRAW.wallFrom) {
    const side = ctx.rng.int(0, 2);
    open = ctx.rng.chance(0.5) ? side : WALL.count - 1 - side;
    lanes(ctx, a, open, DRAW.first);
  }
  yield* hold(ctx, DRAW.first, () => ctx.stop(b));
  if (open >= 0) wall(ctx, a, open);
  const x0 = b.x;
  const y0 = b.y;
  yield* cut(ctx, a, { windup: DRAW.windup, speed: DRAW.speed, dist: DRAW.dist, damage: DRAW.damage, width: DRAW.width }, true);
  const len = Math.hypot(b.x - x0, b.y - y0);
  ctx.setAnim(b, 'idle');
  yield* hold(ctx, DRAW.after, () => ctx.stop(b));
  const nx = -Math.sin(a);
  const ny = Math.cos(a);
  for (let k = 1; k <= 3; k++) {
    const px = x0 + Math.cos(a) * len * (k / 4);
    const py = y0 + Math.sin(a) * len * (k / 4);
    ctx.zone(b, {
      x: px - nx * (SCARS.len / 2),
      y: py - ny * (SCARS.len / 2),
      angle: a + Math.PI / 2,
      shape: { kind: 'line', len: SCARS.len, width: SCARS.width },
      visual: 'ink',
      delay: SCARS.delay,
      duration: 0,
      damage: SCARS.damage,
    });
  }
  yield* daze(ctx, SCARS.gap);
}

/**
 * 검기: 칼날개를 든다(0.9초) → 칼바람 하나(단계 1 부터 셋으로 갈라진다) → 0.45초 뒤 다시 겨눠 하나 더(단계 2: 모두 셋, 끝에 칼바람 벽).
 * 조율 5차: 둘째부터는 비켜 가는 쪽을 앞질러 벤다(표적의 걸음을 lead 초만큼 앞서 겨눈다) — 옆으로 걷기만 하면 맞는다
 */
function* geomgi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  const t = ctx.target(b);
  if (t !== null) face(ctx, t.x);
  const n = late(ctx) ? 3 : 2;
  for (let i = 0; i < n; i++) {
    ctx.setAnim(b, 'windup');
    yield* hold(ctx, i === 0 ? WAVE.windup : WAVE.again, () => ctx.stop(b));
    const a = i === 0 ? ctx.aim(b) : leadAim(ctx, WAVE.speed, WAVE.lead);
    ctx.setAnim(b, 'attack');
    // 조율 5차: 단계 1 부터 칼바람이 셋으로 갈라진다(spread rad 부채, 날 사이로 지나거나 부채 밖으로 비킨다)
    const k0 = ctx.phase >= 1 ? -1 : 0;
    for (let k = k0; k <= -k0; k++) ctx.shoot(b, { proj: 'eb.crescent', angle: a + (k * WAVE.spread) / 2, speed: WAVE.speed, damage: WAVE.damage });
    ctx.fx('slash', b.x, b.y, { a, s: 80, c: SLASH });
  }
  // 조율 5차: 마지막 칼바람 뒤에 칼바람 벽 하나(전조: 벽이 지날 줄과 빈자리, 0.8초)
  if (ctx.phase >= WAVE.wallFrom) yield* answer(ctx);
  yield* hold(ctx, 0.4, () => ctx.stop(b));
  ctx.setAnim(b, 'idle');
}

/** 표적이 걷는 쪽을 앞서 겨눈 각: speed 로 날아가 닿는 시간(최대 cap 초)만큼 표적의 걸음을 앞당긴다 */
function leadAim(ctx: BossCtx, speed: number, cap: number): number {
  const b = ctx.boss;
  const t = ctx.target(b);
  if (t === null) return ctx.aim(b);
  const fly = Math.min(cap, Math.hypot(t.x - b.x, t.y - b.y) / speed);
  return Math.atan2(t.y + t.vy * fly - b.y, t.x + t.vx * fly - b.x);
}

// ── 단계 ───────────────────────────────────────────────────────────────────

/** 단계 1: 칼을 땅에 꽂고 기댄다(stun) → 문하생 셋이 가장자리 세 곳에서 걸어 들어와 앉는다 + bark → 칼을 고쳐 쥔다(hurt 0.6초) */
function* disciples(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.setAnim(b, 'stun');
  ctx.fx('dust', b.x + b.facing * b.radius * 0.6, b.y + 14, { s: 1.2 });
  ctx.fx('sfx', b.x, b.y, { str: 'kk_gaeng' });
  const w = ctx.world;
  const door0 = seatAt(w, 0, DOOR_INSET);
  ctx.summonFlock([{ enemy: 'munhasaeng', count: 1 }], { x: door0.x, y: door0.y, r: 0 });
  let head: Enemy | null = null;
  for (const e of w.enemies) if (!e.dead && e.defId === 'munhasaeng' && (head === null || e.id > head.id)) head = e;
  if (head !== null) {
    for (let rank = 1; rank < 3; rank++) {
      const door = seatAt(w, rank, DOOR_INSET);
      ctx.spawn('munhasaeng', door.x, door.y, { flockId: head.flockId, spawnT: 0.6 + rank * 0.03 });
    }
  }
  ctx.bark(TAKE_TURNS);
  yield* hold(ctx, 1.4, () => ctx.stop(b));
  ctx.setAnim(b, 'hurt');
  yield* hold(ctx, 0.6, () => ctx.stop(b));
  ctx.setAnim(b, 'idle');
}

/** 단계 2: 눈가리개를 푼다(hurt 1.0초, 흰 천 조각이 날린다) + bark → 서서 본다 */
function* unveil(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.setAnim(b, 'hurt');
  ctx.bark(NOW_I_LOOK);
  ctx.fx('feathers', b.x, b.y - b.radius * 2.2, { n: 10, c: P.paperLit });
  yield* hold(ctx, 1.0, () => ctx.stop(b));
  ctx.setAnim(b, 'idle');
  const t = ctx.target(b);
  if (t !== null) face(ctx, t.x);
  yield* hold(ctx, 2.0, () => ctx.stop(b));
}

/** 문하생이 일어나 고개를 숙이는 때(쓰러짐 시작에서, 초) */
const BOW_AT = 0.35;

/**
 * 쓰러짐(2.9초): 칼을 땅에 꽂고 기대어 고개를 떨군다(1.1초, 쓰러진 몸의 hurt · 리그가 꽂힌 칼을 그린다) → 그 옆에 눕는다(0.9초)
 * → 누운 몸이 땅에 잠긴다(0.9초). 앉아 있던 문하생은 일어나 고개를 숙이고, 오골이 잠길 때 함께 엎드려 잠긴다
 */
function* fall(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.setAnim(b, 'hurt');
  ctx.fx('sfx', b.x, b.y, { str: 'kk_gaeng' });
  ctx.fx('dust', b.x + b.facing * b.radius * 0.6, b.y + 14, { s: 1.0 });
  yield* hold(ctx, 1.1, (t) => {
    ctx.stop(b);
    if (t >= BOW_AT && t - ctx.dt < BOW_AT) {
      for (const m of mates(ctx.world, 'munhasaeng')) {
        ctx.stop(m);
        ctx.setAnim(m, 'hurt');
      }
    }
  });
  ctx.setAnim(b, 'stun');
  ctx.fx('dust', b.x, b.y + 10, { s: 2.2 });
  ctx.fx('feathers', b.x, b.y, { n: 14, c: P.henBlack });
  ctx.fx('shake', b.x, b.y, { s: 0.3 });
  yield 0.9;
  yield* sinkAway(ctx);
}

function pat(id: string, weight: number, cooldown: number, range: [number, number] | undefined, run: (ctx: BossCtx) => Script): BossPattern {
  return range === undefined ? { id, weight, cooldown, run } : { id, weight, cooldown, range, run };
}

const early = (): BossPattern[] => [
  pat('hankal', 3, 2.5, [140, 560], hankal),
  pat('neujeunkal', 2, 4, [140, 560], neujeunkal),
  pat('sekal', 3, 4, [0, 260], sekal),
  pat('batachigi', 2, 6, [0, 1100], batachigi),
];

const BALDO2 = pat('baldo', 2, 9, [300, 1100], baldo);
/** 서두른 손이 하던 차례를 제친다(단계 2 는 첫 무늬 발도가 먼저) */
const pick = (c: BossCtx): BossPattern | null => (rushed(c, 'og', HASTE.rate, HASTE.since, HASTE.rest, HASTE.chain) ? HASTE_P : null);

export default defineBoss({
  id: 'ogol',
  name: { ko: '오골' },
  title: { ko: '말수가 적은 칼' },
  act: 4,
  look: {
    body: 'tall',
    size: 128,
    palette: { body: P.henBlack, wing: P.black, tail: P.henBlack, mark: P.ashDark, comb: P.cinnabar },
    comb: 'rose',
    wattle: true,
    tail: 'sickle',
    eye: 'glow',
    beak: 'hook',
    pattern: 'solid',
    extras: [{ kind: 'wingBlade', color: P.ash, amount: 1 }],
    aura: { kind: 'shadow', color: P.inkSoft },
    gait: 0.3,
  },
  overlay: 'ogol',
  hp: 4600,
  speed: 130,
  radius: 36,
  touch: 8,
  resist: { shadow: 0.5, moon: 1.3 },
  theme: 2,
  bar: { paper: P.ink, ink: P.bone, seal: '검', edge: 'shadow' },
  intro: [{ ko: '검은 닭이 길 한가운데 앉아 있다.' }, { ko: '일어나는 데 한참 걸린다.' }],
  outro: { ko: '칼이 먼저 눕고 닭이 따라 누웠다.' },
  blurb: { ko: '먼저 베지 않는다. 먼저 벤 쪽을 벤다.' },
  lore: [
    { ko: '뼈까지 검어서 속을 알 수 없다고들 한다.' },
    { ko: '칼을 거두고 서 있을 때는 건드리지 않는다.' },
    { ko: '문하생은 차례가 올 때까지 앉아서 본다.' },
  ],
  guard(b, damage, by, _el, world) {
    if (b.anim !== 'windup' || by === null) return damage;
    const z = stanceZone(b, world);
    if (z === null) return damage;
    return inFront(b, by.x, by.y, z.angle) ? 0 : damage;
  },
  phases: [
    {
      until: 0.6,
      patterns: ahead(pick, [...early(), reserve('doebatgi')]),
      rest: [1.0, 1.5],
      move: { kind: 'orbit', radius: 240 },
    },
    {
      until: 0.25,
      enter: disciples,
      patterns: ahead(pick, [...early(), pat('baldo', 2, 9, [300, 1100], baldo), pat('geomgi', 2, 6, [260, 900], geomgi), reserve('doebatgi')]),
      rest: [0.8, 1.2],
      move: { kind: 'orbit', radius: 240 },
    },
    {
      until: 0,
      enter: unveil,
      patterns: ahead(
        (c) => (first(c) ? BALDO2 : pick(c)),
        [
          pat('hankal', 3, 2.5, [140, 560], hankal),
          pat('neujeunkal', 2, 4, [140, 560], neujeunkal),
          pat('sekal', 3, 4, [0, 260], sekal),
          pat('batachigi', 3, 4, [0, 1100], batachigi),
          BALDO2,
          pat('geomgi', 2, 6, [260, 900], geomgi),
          reserve('doebatgi'),
        ],
      ),
      rest: [0.5, 0.8],
      move: { kind: 'orbit', radius: 240 },
      speedMul: 1.2,
    },
  ],
  death: fall,
});
