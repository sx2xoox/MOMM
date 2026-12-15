import { P } from '@/render/palette';
import { defineBoss } from '@/sim/registry';
import { DT } from '@/sim/types';
import type { BossCtx, BossPattern, Enemy, LText, Script } from '@/sim/types';
import { REDRESS_FUSE, REDRESS_WINDUP } from '../enemies/beoseunjjok';
import { BB, ORDER_GUARD, ORDER_HUNT, ORDER_TEND, RAM, TRAIL } from '../enemies/twiginjjok';
import { ahead, answered, beat, daze, first, hold, mates, reserve, rushed, sinkAway, step } from './_kit';

/**
 * 반반 — 이경의 우두머리, 한 마리 값에 두 마리 (docs/plan/bosses.md 4장). 둘 갈라 치기다.
 *  우두머리는 바른 쪽(양념)이고 띠도 바른 쪽 것이다. 곁에 튀긴 쪽(twiginjjok)이 붙는다. 튀긴 쪽의 체력이 곧 튀김옷이다.
 *  고유 규칙 「한 띠, 두 몸, 튀김옷」: 튀긴 쪽의 옷을 다 깨면 벗은 쪽(beoseunjjok)이 주저앉고, 바른 쪽이 하던 무늬를 접고
 *  달려와 등을 돌린 채 솔질한다(다시 입히기, 틈). 벗은 쪽 발밑의 시계(6초)가 차면 발을 구르고 튀긴 쪽이 다시 선다.
 *  양념 길: 바른 쪽이 지나온 자리에 불 붙는 양념이 남는다. 바르는 것은 튀긴 쪽이다(곁닭 파일 참고).
 *  단계 0 (체력 60% 까지): 튀긴 쪽이 사이를 막고 바른 쪽이 둘레를 돈다. 양념 길 · 붓질 · 소스 튀기기.
 *  단계 1 (25% 까지): 엉덩이를 맞부딪쳐 옷을 채우고 자리를 바꾼다. 튀긴 쪽이 쫓고 바른 쪽은 물러난다.
 *    첫 무늬는 맞울음. 양념 길 · 소스 튀기기 · 맞울음 · 가위치기.
 *  단계 2: 단지를 뒤집어쓴다. 새로 입는 옷이 얇다(0.73). 무늬 전부, 가위치기가 잦다.
 * 덧그림(rigs/bosses/banban)이 읽는 신호: walk 동안 발 뒤의 양념 자국 · windup 솔을 단지에 담근다 · attack 솔질
 * (다시 입히기도 이것) · stun 솔을 떨어뜨린다 · 단계 1 머리의 부스러기와 등의 단지 · 단계 2 군데군데 벗겨진 양념.
 * 튀긴 쪽과는 b.data 의 BB 칸으로 말한다. data 는 손님에게 가지 않으니 명령은 전부 자리 · 동작 · 장판으로 드러난다.
 */

const YOU_GO: LText = { ko: '이번엔 네가 나가라.' };
const TIDY: LText = { ko: '옷 좀 똑바로 입어라.' };
const NO_LEFTOVERS: LText = { ko: '남기지 마라.' };
const LOOK_AHEAD: LText = { ko: '앞 좀 보고 다녀라.' };
const TOGETHER: LText = { ko: '같이 울자.' };
const HURRY: LText = { ko: '급하기는.' };

/** 튀긴 쪽이 막는 자리까지(우두머리에서) */
const GUARD_REACH = 110;
/** 다시 입히기: 벗은 쪽에서 이만큼 떨어져 선다(닭끼리 밀어내는 거리 밖) */
const BRUSH_GAP = 80;
/** 단계 2 에서는 이만큼만 솔질하고 돌아선다 */
const BRUSH_LATE = 2.6;
/** 가위치기 */
const SCISSORS = Object.freeze({ beyond: 300, windup: 1.0, speed: 600, damage: 14, width: 60, near: 60, open: 0.5 });
/**
 * 양념 털기(조율 4차): 무늬를 고를 때, 지난번 고른 뒤로(since 초 넘게) 1초에 최대 체력의 rate 넘게 깎였으면 하던 차례 대신
 * 되받는다: 솔을 단지에 담갔다가(dip 초, 솔끝에서 양념이 듣는다) 표적 쪽으로 양념 방울 벽을 rows 번(단계별) 턴다.
 * 벽은 방울 count 개에 gap 칸이 빈다(방울 사이로는 못 지난다). 줄마다 표적을 다시 본다
 */
export const FLICK = Object.freeze({ rate: 0.014, since: 2, rest: 4, chain: 2, dip: 0.6, count: 9, gap: 2, speed: 150, damage: 10, every: 0.6, rows: [2, 3, 3] as const, after: 0.5 });

// b.data 칸(BB 밖): bb_done 솔질을 마친 벗음 번호 · bb_commit 1 이면 다시 입히기가 끼어들지 않는다(돌진 중)

// ── 짝 ─────────────────────────────────────────────────────────────────────

/** 산 튀긴 쪽(없으면 null) */
function fried(ctx: BossCtx): Enemy | null {
  return mates(ctx.world, 'twiginjjok')[0] ?? null;
}

/** 앉아 있는 벗은 쪽(없으면 null) */
function bare(ctx: BossCtx): Enemy | null {
  const id = ctx.boss.data[BB.nakedId];
  const e = id !== undefined && id >= 0 ? ctx.world.getEnemy(id) : null;
  if (e !== null && !e.dead && e.defId === 'beoseunjjok') return e;
  return mates(ctx.world, 'beoseunjjok')[0] ?? null;
}

/** 이 단계의 기본 명령 */
function baseOrder(ctx: BossCtx): number {
  return ctx.phase === 0 ? ORDER_GUARD : ORDER_HUNT;
}

function order(ctx: BossCtx, o: number, x?: number, y?: number): void {
  const d = ctx.boss.data;
  d[BB.order] = o;
  if (x !== undefined && y !== undefined) {
    d[BB.tx] = x;
    d[BB.ty] = y;
  }
}

/** 튀긴 쪽에게 돌진 한 번. angle 을 주지 않으면 튀긴 쪽이 떠날 때 제 표적을 겨눈다 */
function orderRam(ctx: BossCtx, opts: { angle?: number; len?: number; delay?: number } = {}): void {
  const d = ctx.boss.data;
  d[BB.ramSeq] = (d[BB.ramSeq] ?? 0) + 1;
  d[BB.ramT] = ctx.time;
  d[BB.ramAim] = opts.angle === undefined ? 1 : 0;
  d[BB.ramA] = opts.angle ?? 0;
  d[BB.ramLen] = opts.len ?? RAM.len;
  d[BB.ramDelay] = opts.delay ?? RAM.delay;
}

/** 단계에 들 때: 명령과 양념 길을 처음으로 (단계가 바뀌면 엔진이 하던 스크립트를 마무리 없이 접는다) */
function reset(ctx: BossCtx, o: number): void {
  const d = ctx.boss.data;
  d[BB.order] = o;
  d[BB.trail] = TRAIL.duration;
  d[BB.noTrail] = 0;
  d[BB.calm] = 0;
  d.bb_commit = 0;
}

/** 표적 자리(없으면 바라보는 쪽 200) */
function targetSpot(ctx: BossCtx): { x: number; y: number } {
  const b = ctx.boss;
  const t = ctx.target(b);
  return t !== null ? { x: t.x, y: t.y } : { x: b.x + b.facing * 200, y: b.y };
}

function clampIn(ctx: BossCtx, x: number, y: number, margin: number): { x: number; y: number } {
  const hw = ctx.arena.w / 2 - margin;
  const hh = ctx.arena.h / 2 - margin;
  return { x: Math.max(-hw, Math.min(hw, x)), y: Math.max(-hh, Math.min(hh, y)) };
}

/** 짝이 아무도 없으면(엔진이 지운 경우 등) 튀긴 쪽을 다시 세운다 */
function ensurePair(ctx: BossCtx): void {
  if (fried(ctx) !== null || bare(ctx) !== null) return;
  const b = ctx.boss;
  const a = ctx.aim(b);
  const p = clampIn(ctx, b.x + Math.cos(a) * GUARD_REACH, b.y + Math.sin(a) * GUARD_REACH, 60);
  ctx.spawn('twiginjjok', p.x, p.y, { spawnT: 0.6 });
  ctx.boss.data[BB.naked] = 0;
}

/** 엔진 도우미를 틱마다 돌리다 stop() 이 참이면 거기서 접는다. 접었으면 true */
function* drive(gen: Script, stop: () => boolean): Generator<number, boolean, void> {
  let r = gen.next();
  while (r.done !== true) {
    let wait = r.value;
    do {
      if (stop()) {
        gen.return();
        return true;
      }
      yield 0;
      wait -= DT;
    } while (wait > 1e-6);
    r = gen.next();
  }
  return false;
}

/** 한 틱 걸음으로 (x, y) 쪽을 바라본다 */
function* face(ctx: BossCtx, x: number, y: number): Script {
  const b = ctx.boss;
  if (Math.hypot(x - b.x, y - b.y) < 12) return;
  yield* ctx.moveTo(x, y, 0.01, DT);
  ctx.stop(b);
}

// ── 다시 입히기 (우선 무늬) ────────────────────────────────────────────────

function needRedress(ctx: BossCtx): boolean {
  const d = ctx.boss.data;
  if (d[BB.naked] !== 1 || d.bb_commit === 1) return false;
  if ((d.bb_done ?? 0) >= (d[BB.nakedSeq] ?? 0)) return false;
  return bare(ctx) !== null;
}

/**
 * 다시 입히기: 벗은 쪽에게 달려가(2.2배, 2초 안) 벗은 쪽과 가장 가까운 밤손님 사이, 벗은 쪽에서 80 떨어진 자리에 서서
 * 등을 돌린 채 솔질한다. 시계가 다 찰 때까지(단계 2 는 2.6초) attack 동작 + 0.5초마다 양념 먼지. 이 동안 양념 길은 없다.
 */
function* dasiipigi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const d = b.data;
  d.bb_done = d[BB.nakedSeq] ?? 0;
  const n = bare(ctx);
  if (n === null) return;
  d[BB.noTrail] = 1;
  try {
    let best: { x: number; y: number } | null = null;
    let bd = Infinity;
    for (const p of ctx.world.players) {
      if (!p.alive || p.downed) continue;
      const dd = Math.hypot(p.x - n.x, p.y - n.y);
      if (dd < bd) {
        bd = dd;
        best = p;
      }
    }
    const to = best ?? b;
    let a = Math.atan2(to.y - n.y, to.x - n.x);
    if (Math.hypot(to.x - n.x, to.y - n.y) < 1) a = 0;
    const spot = clampIn(ctx, n.x + Math.cos(a) * BRUSH_GAP, n.y + Math.sin(a) * BRUSH_GAP, b.radius);
    yield* ctx.moveTo(spot.x, spot.y, 2.2, 2.0);
    // 밤손님에게 등을 돌리고 벗은 쪽을 본다
    yield* face(ctx, n.x, n.y);
    ctx.stop(b);
    ctx.bark(TIDY);
    ctx.setAnim(b, 'attack');
    const limit = ctx.phase >= 2 ? BRUSH_LATE : REDRESS_WINDUP + REDRESS_FUSE + 1;
    yield* drive(
      (function* (): Script {
        yield* hold(ctx, limit, (t) => {
          if (b.anim !== 'attack') ctx.setAnim(b, 'attack');
          if (beat(t, 0.5)) ctx.fx('dust', (b.x + n.x) / 2, (b.y + n.y) / 2 - 24, { s: 1, c: P.batter });
        });
      })(),
      () => n.dead,
    );
  } finally {
    d[BB.noTrail] = 0;
  }
  ctx.setAnim(b, 'idle');
}

const REDRESS: BossPattern = { id: 'dasiipigi', run: dasiipigi };

/**
 * 다시 입히기가 끼어드는 무늬. yield 사이마다 벗은 쪽을 보고, 앉아 있으면 하던 무늬를 접고(정리는 무늬의 finally 가 한다)
 * 다시 입히기로 넘어간다. 돌진 중(bb_commit)에는 끼어들지 않는다. 맞울음은 이것으로 감싸지 않는다(끝까지 운다).
 */
function bend(run: (ctx: BossCtx) => Script): (ctx: BossCtx) => Script {
  return function* (ctx: BossCtx): Script {
    const g = run(ctx);
    try {
      for (;;) {
        const r = g.next();
        if (r.done === true) return;
        yield r.value;
        if (needRedress(ctx)) {
          g.return();
          yield* dasiipigi(ctx);
          return;
        }
      }
    } finally {
      g.return();
    }
  };
}

// ── 무늬 ───────────────────────────────────────────────────────────────────

/**
 * 양념 길: 솔을 담갔다가(0.5초) 표적 자리 T 를 굳히고 그 둘레를 달리며 양념을 바른다(이 무늬의 길은 5초).
 * 단계 0 은 T 를 가운데 둔 한 변 300 의 ㄷ자. 열린 쪽에 튀긴 쪽이 서 있다가, 다 그리면 그쪽에서 ㄷ자 안으로 돌진한다.
 * 단계 1–2 는 표적 뒤로 긴 줄 하나(900, 6초): 표적과 튀긴 쪽을 한쪽에 가두고 돌진한다.
 */
function* yangnyeomgil(ctx: BossCtx): Script {
  const b = ctx.boss;
  const d = b.data;
  const late = ctx.phase >= 1;
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  yield* hold(ctx, 0.5);
  ctx.setAnim(b, 'idle');
  const T = targetSpot(ctx);
  const tw = fried(ctx);
  const ref = tw ?? b;
  let ux = ref.x - T.x;
  let uy = ref.y - T.y;
  const ul = Math.hypot(ux, uy);
  if (ul < 1) {
    ux = 1;
    uy = 0;
  } else {
    ux /= ul;
    uy /= ul;
  }
  const vx = -uy;
  const vy = ux;
  // 이 무늬의 길(5초, 늦으면 6초)은 첫 자리에 닿은 뒤부터다. 가는 길은 늘 남는 3초짜리
  const paint = (): void => {
    d[BB.trail] = late ? 6 : 5;
  };
  // 튀긴 쪽은 열린 쪽 바깥에서 기다린다
  if (tw !== null) {
    const w = clampIn(ctx, T.x + ux * 320, T.y + uy * 320, 50);
    order(ctx, ORDER_TEND, w.x, w.y);
  }
  try {
    if (!late) {
      const h = 150;
      const s = (b.x - T.x) * vx + (b.y - T.y) * vy >= 0 ? 1 : -1;
      const corner = (su: number, sv: number): { x: number; y: number } =>
        clampIn(ctx, T.x + ux * h * su + vx * h * sv, T.y + uy * h * su + vy * h * sv, b.radius);
      const path = [corner(1, s), corner(-1, s), corner(-1, -s), corner(1, -s)];
      for (let k = 0; k < path.length; k++) {
        const p = path[k]!;
        yield* ctx.moveTo(p.x, p.y, 2.3, k === 0 ? 2.5 : 1.8);
        if (k === 0) paint();
      }
    } else {
      const cx = T.x - ux * 150;
      const cy = T.y - uy * 150;
      const e1 = clampIn(ctx, cx + vx * 450, cy + vy * 450, b.radius);
      const e2 = clampIn(ctx, cx - vx * 450, cy - vy * 450, b.radius);
      const near = Math.hypot(e1.x - b.x, e1.y - b.y) <= Math.hypot(e2.x - b.x, e2.y - b.y);
      const [p0, p1] = near ? [e1, e2] : [e2, e1];
      yield* ctx.moveTo(p0.x, p0.y, 2.3, 2.5);
      paint();
      yield* ctx.moveTo(p1.x, p1.y, 2.3, 3.6);
    }
  } finally {
    d[BB.trail] = TRAIL.duration;
    d[BB.order] = baseOrder(ctx);
  }
  const mate = fried(ctx);
  if (mate !== null) orderRam(ctx, { angle: Math.atan2(T.y - mate.y, T.x - mate.x) });
  yield* hold(ctx, 0.6);
}

/** 붓질 끝에 터는 양념(조율 5차): 표적에서 물러나는 쪽 r 에 gap 간격으로 n 덩이 */
const FLING = Object.freeze({ n: 3, r: 130, gap: 100 });

/**
 * 붓질: 앞을 크게 한 번, 0.5초 뒤 반대 손으로 0.9 rad 어긋나게 한 번. 지나간 두 자리에 끈적한 자국이 남는다.
 * 조율 5차: 끝에 솔을 털어 표적이 물러나는 쪽에 양념 덩이 셋(전조 원 0.9초)
 */
function* butjil(ctx: BossCtx): Script {
  const b = ctx.boss;
  const a1 = ctx.aim(b);
  const a2 = a1 + 0.9;
  const stroke = (a: number, delay: number): void => {
    ctx.zone(b, { x: b.x, y: b.y, angle: a, shape: { kind: 'cone', r: 180, arc: 2.0 }, visual: 'slam', color: P.glaze, delay, duration: 0, damage: 12 });
  };
  const smear = (a: number): void => {
    ctx.fx('ink', b.x + Math.cos(a) * 110, b.y + Math.sin(a) * 110, { s: 1.4, n: 6, c: P.glaze });
    ctx.fx('sfx', b.x, b.y, { str: 'swish' });
  };
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  stroke(a1, 0.55);
  yield* hold(ctx, 0.55);
  ctx.setAnim(b, 'attack');
  smear(a1);
  yield* hold(ctx, 0.5);
  ctx.setAnim(b, 'windup');
  stroke(a2, 0.45);
  yield* hold(ctx, 0.45);
  ctx.setAnim(b, 'attack');
  smear(a2);
  for (const a of [a1, a2]) {
    ctx.zone(b, { x: b.x, y: b.y, angle: a, shape: { kind: 'cone', r: 180, arc: 2.0 }, visual: 'web', color: P.glaze, delay: 0.45, duration: 3, damage: 0, slow: 0.4 });
  }
  // 조율 5차: 솔끝에 남은 양념을 표적이 물러나는 쪽으로 턴다(덩이 FLING.n 개, 전조 원 0.9초). 붓질을 뒤로 빼 피한 자리를 덮는다
  const t = ctx.target(b);
  if (t !== null) {
    const run = Math.hypot(t.vx, t.vy) > 30;
    const dir = run ? Math.atan2(t.vy, t.vx) : Math.atan2(t.y - b.y, t.x - b.x);
    const step = FLING.gap / FLING.r;
    for (let k = 0; k < FLING.n; k++) {
      const o = (k - (FLING.n - 1) / 2) * step;
      sauce(ctx, t.x + Math.cos(dir + o) * FLING.r, t.y + Math.sin(dir + o) * FLING.r);
    }
  }
  yield* hold(ctx, 0.3);
  ctx.setAnim(b, 'idle');
  yield* hold(ctx, 0.5);
}

/**
 * 양념 털기(서두른 손에 되받기): 「급하기는.」 → 표적을 보고 솔을 단지에 담근다(windup 0.6초, 솔끝에서 양념이 듣는다) → 양념 방울 벽을 두 번(단계 1–2: 세 번)
 * 턴다. 벽마다 표적을 다시 겨누고 빈 칸 자리를 새로 고른다. 한 번 비킨 자리를 다음 벽이 다시 덮는다: 빈 칸을 보고 간다.
 */
function* yangnyeomteolgi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.bark(HURRY);
  const T = targetSpot(ctx);
  yield* face(ctx, T.x, T.y);
  ctx.setAnim(b, 'windup');
  yield* hold(ctx, FLICK.dip, (t) => {
    if (beat(t, 0.2)) ctx.fx('ink', b.x + b.facing * b.radius * 0.6, b.y - b.radius * 0.8, { s: 0.7, n: 3, c: P.glaze });
  });
  const rows = FLICK.rows[Math.min(ctx.phase, FLICK.rows.length - 1)]!;
  for (let r = 0; r < rows; r++) {
    if (r > 0) yield* hold(ctx, FLICK.every);
    ctx.setAnim(b, 'attack');
    const a = ctx.aim(b);
    ctx.pattern(b, { shape: 'wall', proj: 'eb.glob', angle: a, count: FLICK.count, gap: FLICK.gap, speed: FLICK.speed, damage: FLICK.damage });
    ctx.fx('ink', b.x + Math.cos(a) * 60, b.y + Math.sin(a) * 60, { s: 1, n: 5, c: P.glaze });
    ctx.fx('sfx', b.x, b.y, { str: 'swish' });
  }
  ctx.setAnim(b, 'idle');
  yield* hold(ctx, FLICK.after);
  answered(ctx, 'bb');
}

/** 양념 덩이 하나: 전조 원(44, 0.9초)을 깔고 던진다 */
function sauce(ctx: BossCtx, x: number, y: number): void {
  const b = ctx.boss;
  const p = clampIn(ctx, x, y, 30);
  const far = Math.hypot(p.x - b.x, p.y - b.y);
  ctx.shoot(b, { proj: 'eb.sauce', x: b.x, y: b.y - b.radius * 0.5, angle: Math.atan2(p.y - b.y, p.x - b.x), speed: Math.max(60, far / 0.9), damage: 6, tx: p.x, ty: p.y, tell: 44, airtime: 0.9 });
}

/**
 * 소스 튀기기: 솔을 담갔다가 흩뿌린다. 단계 0 은 다섯 덩이를 표적이 달아나는 쪽(서 있으면 튀긴 쪽 반대편)에
 * 표적 둘레 반지름 170, 110 간격의 호로. 단계 1–2 는 일곱 덩이를 표적 둘레 고리로 던지되 튀긴 쪽과 그 맞은편을 비우고,
 * 0.6초 뒤 튀긴 쪽이 빈 칸으로 돌진해 들어온다.
 */
function* soseutwigigi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const late = ctx.phase >= 1;
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  yield* hold(ctx, 0.5);
  const t = ctx.target(b);
  const T = targetSpot(ctx);
  const tw = fried(ctx);
  const ref = tw ?? b;
  const R = 170;
  if (late) b.data[BB.calm] = ctx.time + 1.6;
  ctx.setAnim(b, 'attack');
  if (!late) {
    const run = t !== null && Math.hypot(t.vx, t.vy) > 30;
    const dir = run && t !== null ? Math.atan2(t.vy, t.vx) : Math.atan2(T.y - ref.y, T.x - ref.x);
    const gap = 110 / R;
    for (let k = -2; k <= 2; k++) sauce(ctx, T.x + Math.cos(dir + k * gap) * R, T.y + Math.sin(dir + k * gap) * R);
  } else {
    const th = Math.atan2(ref.y - T.y, ref.x - T.x);
    // 튀긴 쪽(th)과 맞은편(th + π)을 비운다: 한쪽 반에 셋, 다른 반에 넷
    const offs = [1, 2, 3].map((k) => (k * Math.PI) / 4).concat([1, 2, 3, 4].map((k) => (-k * Math.PI) / 5));
    for (const o of offs) sauce(ctx, T.x + Math.cos(th + o) * R, T.y + Math.sin(th + o) * R);
  }
  yield* hold(ctx, late ? 0.6 : 0.4);
  ctx.setAnim(b, 'idle');
  if (late) {
    const mate = fried(ctx);
    if (mate !== null) orderRam(ctx, { angle: Math.atan2(T.y - mate.y, T.x - mate.x) });
  }
  yield* hold(ctx, 0.4);
}

/**
 * 맞울음(단계 1 첫 무늬): 「같이 울자.」 → 6초를 모은다. 우는 동안 튀긴 쪽이 1.8초마다 돌진한다.
 * 끊기면 튀긴 쪽이 달려와 곁에 서고 틈 2.2초. 다 울면 10초 동안 양념 길이 2초 더 간다.
 */
function* matureum(ctx: BossCtx): Script {
  const b = ctx.boss;
  const d = b.data;
  ctx.stop(b);
  ctx.bark(TOGETHER);
  // 우는 동안의 돌진은 바른 쪽이 부른다
  d[BB.calm] = ctx.time + 8;
  let next = 0.3;
  const done = yield* step(ctx.crow({ charge: 6.0, damage: 18, radius: 600, cut: 0.04 }), (t) => {
    if (t < next - 1e-6) return;
    next += 1.8;
    if (fried(ctx) !== null) orderRam(ctx);
  });
  d[BB.calm] = 0;
  if (!done) {
    const mate = fried(ctx);
    if (mate !== null) {
      const a = Math.atan2(mate.y - b.y, mate.x - b.x);
      const p = clampIn(ctx, b.x + Math.cos(a) * (b.radius + mate.radius + 12), b.y + Math.sin(a) * (b.radius + mate.radius + 12), 50);
      order(ctx, ORDER_TEND, p.x, p.y);
    }
    yield* daze(ctx, 2.2);
    order(ctx, baseOrder(ctx));
    return;
  }
  d[BB.boost] = ctx.time + 10;
  ctx.fx('ink', b.x, b.y, { s: 2, n: 10, c: P.glaze });
  yield* hold(ctx, 0.4);
}

/** (x, y) 의 near 안에 산 밤손님이 있는가 */
function someoneAt(ctx: BossCtx, x: number, y: number, near: number): boolean {
  for (const p of ctx.world.players) {
    if (!p.alive || p.downed) continue;
    if (Math.hypot(p.x - x, p.y - y) <= near + p.hurtRadius) return true;
  }
  return false;
}

/**
 * 가위치기: 표적 자리 T 를 굳히고 둘이 서로 다른 쪽에서 T 를 지나 300 너머까지 달린다(X 자). 둘이 T 에 같은 틱에 닿도록
 * 먼 쪽이 먼저 떠난다. 두 선이 0.5 rad 보다 좁으면 바른 쪽이 먼저 옆으로 돌아가 가위를 벌린다.
 * T 에 닿는 틱에 T 의 60 안에 밤손님이 없으면 둘이 부딪친다: 둘 다 틈 1.8초. 있으면 엇갈려 지나간다.
 */
function* gawichigi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const d = b.data;
  const sc = SCISSORS;
  const T = targetSpot(ctx);
  d[BB.trail] = 5;
  // 둘이 같은 틱에 닿아야 하니 튀긴 쪽은 제 기술을 미룬다
  d[BB.calm] = ctx.time + 6;
  try {
    let tw = fried(ctx);
    if (tw !== null) {
      const aT = Math.atan2(T.y - tw.y, T.x - tw.x);
      const aB = Math.atan2(T.y - b.y, T.x - b.x);
      let gap = aT - aB;
      while (gap > Math.PI) gap -= Math.PI * 2;
      while (gap < -Math.PI) gap += Math.PI * 2;
      if (Math.abs(gap) < sc.open) {
        // 가위를 벌린다: T 둘레로 돌아가 튀긴 쪽과 1.25 rad 어긋난 쪽에 선다
        const base = Math.atan2(tw.y - T.y, tw.x - T.x);
        const side = gap <= 0 ? 1 : -1;
        const r = Math.max(260, Math.min(480, Math.hypot(b.x - T.x, b.y - T.y)));
        const p = clampIn(ctx, T.x + Math.cos(base + side * 1.25) * r, T.y + Math.sin(base + side * 1.25) * r, b.radius);
        yield* ctx.moveTo(p.x, p.y, 2.0, 1.4);
      }
    }
    tw = fried(ctx);
    const dB = Math.hypot(T.x - b.x, T.y - b.y);
    const aB = Math.atan2(T.y - b.y, T.x - b.x);
    const runB = dB / sc.speed;
    let lag = 0;
    let twFirst = false;
    let dT = 0;
    let aT = 0;
    if (tw !== null) {
      dT = Math.hypot(T.x - tw.x, T.y - tw.y);
      aT = Math.atan2(T.y - tw.y, T.x - tw.x);
      const runT = dT / (tw.def.speed * RAM.speedMul);
      twFirst = runT > runB;
      lag = Math.abs(runT - runB);
    }
    const ramNow = (): void => orderRam(ctx, { angle: aT, len: dT + sc.beyond, delay: sc.windup });
    if (tw !== null && twFirst) {
      ramNow();
      yield* hold(ctx, lag);
    }
    let sent = tw === null || twFirst;
    let el = 0;
    let checked = false;
    const x0 = b.x;
    const y0 = b.y;
    d.bb_commit = 1;
    const clash = yield* drive(ctx.charge(aB, { windup: sc.windup, speed: sc.speed, dist: dB + sc.beyond, damage: sc.damage, width: sc.width }), () => {
      if (!sent && el >= lag - 1e-6) {
        sent = true;
        ramNow();
      }
      el += DT;
      if (checked || el < sc.windup || Math.hypot(b.x - x0, b.y - y0) < dB - 12) return false;
      checked = true;
      const mate = fried(ctx);
      return mate !== null && Math.hypot(mate.x - T.x, mate.y - T.y) < 150 && !someoneAt(ctx, T.x, T.y, sc.near);
    });
    d.bb_commit = 0;
    if (clash) {
      ctx.stop(b);
      d[BB.clash] = (d[BB.clash] ?? 0) + 1;
      ctx.fx('flash', T.x, T.y, { s: 0.35, c: P.batter });
      ctx.fx('shake', T.x, T.y, { s: 0.5 });
      ctx.fx('shell', T.x, T.y - 20, { n: 12, c: P.batter });
      ctx.fx('sfx', T.x, T.y, { str: 'bak' });
      yield* daze(ctx, 1.8, LOOK_AHEAD);
      return;
    }
    yield* hold(ctx, 0.4);
  } finally {
    d[BB.trail] = TRAIL.duration;
    d.bb_commit = 0;
    d[BB.calm] = 0;
  }
}

// ── 단계 ───────────────────────────────────────────────────────────────────

/** 단계 0 에 들 때(0.9초): 튀긴 쪽이 앞에 서고, 바른 쪽은 솔을 단지에 담근다 */
function* pair(ctx: BossCtx): Script {
  const b = ctx.boss;
  reset(ctx, ORDER_GUARD);
  ensurePair(ctx);
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  yield 0.6;
  ctx.setAnim(b, 'idle');
  yield 0.3;
}

/**
 * 단계 1 에 들 때(2.4초): 둘이 서로에게 걸어가 엉덩이를 맞부딪친다 → 「이번엔 네가 나가라.」 → 튀김옷이 가득 찬다.
 * 벗은 쪽이 앉아 있으면 바른 쪽이 그쪽으로 가서 부딪친다(옷은 시계대로 입는다).
 */
function* bump(ctx: BossCtx): Script {
  const b = ctx.boss;
  const t0 = ctx.time;
  reset(ctx, ORDER_TEND);
  const tw = fried(ctx);
  const mate = tw ?? bare(ctx);
  if (mate !== null) {
    const mx = tw !== null ? (b.x + tw.x) / 2 : mate.x;
    const my = tw !== null ? (b.y + tw.y) / 2 : mate.y;
    if (tw !== null) order(ctx, ORDER_TEND, mx, my);
    const touch = b.radius + mate.radius + 10;
    yield* drive(ctx.moveTo(mx, my, 2, 1.4), () => Math.hypot(mate.x - b.x, mate.y - b.y) <= touch);
    // 등을 돌려 엉덩이로 민다
    yield* face(ctx, b.x - (mate.x - b.x), b.y - (mate.y - b.y));
    const cx = (b.x + mate.x) / 2;
    const cy = (b.y + mate.y) / 2;
    ctx.fx('flash', cx, cy, { s: 0.3, c: P.batter });
    ctx.fx('dust', cx, cy + 10, { s: 3, c: P.batter });
    ctx.fx('shake', cx, cy, { s: 0.4 });
    ctx.fx('sfx', cx, cy, { str: 'buk_dung' });
    ctx.impulse(mate, mate.x - b.x, mate.y - b.y, 260);
    ctx.bark(YOU_GO);
    if (tw !== null && !tw.dead) {
      ctx.heal(tw, tw.maxHp);
      ctx.fx('shell', tw.x, tw.y - 24, { n: 8, c: P.batter });
    }
  } else {
    ensurePair(ctx);
  }
  order(ctx, ORDER_HUNT);
  ctx.setAnim(b, 'idle');
  const left = 2.4 - (ctx.time - t0);
  if (left > 0) yield* hold(ctx, left);
}

/** 단계 2 에 들 때(1.4초): 단지를 뒤집어쓴다 → 「남기지 마라.」 */
function* drench(ctx: BossCtx): Script {
  const b = ctx.boss;
  reset(ctx, ORDER_HUNT);
  ctx.stop(b);
  ctx.setAnim(b, 'hurt');
  ctx.fx('ink', b.x, b.y - b.radius * 1.4, { s: 2, n: 10, c: P.glaze });
  ctx.fx('ink', b.x, b.y + 6, { s: 1.6, n: 6, c: P.glaze });
  ctx.bark(NO_LEFTOVERS);
  yield 0.6;
  ctx.setAnim(b, 'idle');
  yield 0.8;
}

/** 쓰러질 때(3.3초): 바른 쪽이 솔을 떨어뜨리고 짝 곁으로 비틀비틀 가서 나란히 눕는다 → 나란히 누운 둘이 함께 땅에 잠긴다(0.9초) */
function* fall(ctx: BossCtx): Script {
  const b = ctx.boss;
  const t0 = ctx.time;
  ctx.stop(b);
  ctx.setAnim(b, 'hurt');
  ctx.fx('ink', b.x, b.y, { s: 1.6, n: 8, c: P.glaze });
  yield 0.4;
  const mate = fried(ctx) ?? bare(ctx);
  if (mate !== null) {
    const a = Math.atan2(b.y - mate.y, b.x - mate.x);
    const gap = b.radius + mate.radius + 8;
    // 짝은 넋을 놓고 굳어 있으니 바른 쪽이 간다. 눕는 그림이 0.6초는 남도록 1.4초 안에
    yield* drive(ctx.moveTo(mate.x + Math.cos(a) * gap, mate.y + Math.sin(a) * gap, 2.2, 1.4), () => Math.hypot(mate.x - b.x, mate.y - b.y) <= gap + 4);
  }
  ctx.stop(b);
  ctx.setAnim(b, 'stun');
  ctx.fx('dust', b.x, b.y + 10, { s: 1.6, c: P.batter });
  if (mate !== null) ctx.fx('shell', (b.x + mate.x) / 2, (b.y + mate.y) / 2 - 20, { n: 10, c: P.batter });
  const left = 2.4 - (ctx.time - t0);
  if (left > 0) yield left;
  // 짝도 함께 간다: 나란히 누운 둘이 같은 틱에 땅에 잠긴다(짝을 걷을 때 툭 사라지지 않는다). 옷 부스러기가 조금 흩어진다.
  // 잠기는 곁닭은 엔진이 걷을 때 처치 연출을 내지 않고, 반반이 쓰러지는 중이라 짝의 onDeath 는 아무것도 세우지 않는다
  if (mate !== null && !mate.dead) {
    ctx.fx('shell', mate.x, mate.y - 20, { n: 6, c: P.batter });
    ctx.stop(mate);
    ctx.setAnim(mate, 'burrow');
  }
  yield* sinkAway(ctx);
}

// ── 무늬 표 ────────────────────────────────────────────────────────────────

const GIL: BossPattern = { id: 'yangnyeomgil', weight: 3, cooldown: 7, range: [0, 700], run: bend(yangnyeomgil) };
const BUT: BossPattern = { id: 'butjil', weight: 3, cooldown: 3, range: [0, 250], run: bend(butjil) };
const SOSEU: BossPattern = { id: 'soseutwigigi', weight: 2, cooldown: 5, range: [240, 1100], run: bend(soseutwigigi) };
const MAT: BossPattern = { id: 'matureum', weight: 1, cooldown: 18, range: [0, 650], run: matureum };
const GAWI: BossPattern = { id: 'gawichigi', weight: 2, cooldown: 8, range: [0, 800], run: bend(gawichigi) };
/** 양념 털기는 lead 만 돌린다. 표에는 자리(reserve)만 둔다: 엔진이 그 자리를 골라도 아무것도 하지 않는다(조율 5차) */
const TEOL: BossPattern = { id: 'yangnyeomteolgi', run: bend(yangnyeomteolgi) };

/** 엔진이 고르기 전에: 짝을 챙기고, 벗은 쪽이 앉아 있으면 다시 입히기, 단계 1 의 첫 무늬는 맞울음 */
function lead(c: BossCtx): BossPattern | null {
  ensurePair(c);
  const hasty = rushed(c, 'bb', FLICK.rate, FLICK.since, FLICK.rest, FLICK.chain);
  if (needRedress(c)) return REDRESS;
  if (c.phase === 1 && first(c)) return MAT;
  return hasty ? TEOL : null;
}

export default defineBoss({
  id: 'banban',
  name: { ko: '반반' },
  title: { ko: '한 마리 값에 두 마리' },
  act: 2,
  look: {
    body: 'hen',
    size: 118,
    palette: { body: P.glaze, wing: P.cinnabar, tail: P.persimmon, mark: P.batter },
    comb: 'single',
    wattle: true,
    tail: 'fan',
    eye: 'crazed',
    beak: 'short',
    pattern: 'glaze',
    gait: 0.8,
  },
  overlay: 'banban',
  hp: 2900,
  speed: 120,
  radius: 38,
  touch: 10,
  resist: { fire: 0.7, frost: 1.2 },
  bar: { paper: P.batter, ink: P.glaze, seal: '반', edge: 'ink' },
  phases: [
    {
      until: 0.6,
      enter: pair,
      patterns: ahead(lead, [GIL, BUT, SOSEU, reserve('yangnyeomteolgi'), reserve('dasiipigi')]),
      rest: [0.9, 1.4],
      move: { kind: 'orbit', radius: 260 },
    },
    {
      until: 0.25,
      enter: bump,
      patterns: ahead(lead, [GIL, SOSEU, MAT, GAWI, reserve('yangnyeomteolgi'), reserve('dasiipigi')]),
      rest: [1.0, 1.5],
      move: { kind: 'keepRange', min: 420, max: 600, strafe: true },
    },
    {
      until: 0,
      enter: drench,
      patterns: ahead(lead, [GIL, BUT, SOSEU, MAT, { ...GAWI, weight: 4 }, reserve('yangnyeomteolgi'), reserve('dasiipigi')]),
      rest: [0.6, 1.0],
      move: { kind: 'keepRange', min: 300, max: 480, strafe: true },
      speedMul: 1.2,
    },
  ],
  intro: [{ ko: '한 마리는 바삭하고 한 마리는 끈적하다.' }, { ko: '둘 다 식을 생각이 없다.' }],
  outro: { ko: '반반이 다 식었다.' },
  blurb: { ko: '튀긴 쪽이 막고 바른 쪽이 친다. 가끔 바꾼다.' },
  lore: [
    { ko: '한 솥에서 나와 한 접시에 담길 뻔했다.' },
    { ko: '튀긴 쪽은 옷이 깨지면 아무것도 못 한다.' },
    { ko: '그러면 바른 쪽이 하던 일을 두고 달려온다.' },
  ],
  death: fall,
  theme: 0,
});
