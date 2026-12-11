import { P } from '@/render/palette';
import { defineBoss } from '@/sim/registry';
import type { BossCtx, BossPattern, Enemy, LText, Script, WorldView } from '@/sim/types';
import { GA, SHELL_R, SLOT_ARC, SLOTS, phiOf, shellOf, spin, spotOf, sprout } from '../enemies/gyeotal';
import { answered, daze, first, hold, rushed, sinkAway, step } from './_kit';

/**
 * 무정란 — 삼경의 우두머리, 아무도 품지 않은 알 (docs/plan/bosses.md 7장). 틈 내기다.
 *  알은 움직이지 않는다. 둘레 115 의 고리에 곁알(gyeotal) 여덟이 껍질 노릇을 한다. 하나를 깨면 그 칸(45°)이 열린다.
 *  고유 규칙 「틈」: 여덟이 다 서 있으면 알은 무적이다(틱마다 센다). 알은 열린 칸으로만 쏘고, 쏘는 양이 정해져 있어
 *  열린 칸 수 n 으로 나뉜다(n 이 1 이면 부채 일곱 발, 5 이상이면 칸마다 세 발). 열린 칸은 16초(단계 1: 12초) 뒤
 *  전조 원(1.5초)을 깔고 다시 굳는다. 단계 2 에서는 다시 굳지 않는다(빈 울림을 다 울었을 때만 빼고).
 *  단계 0 (체력 66% 까지): 서 있는 껍질. 틈새 쏘기 · 빈 바람 · 껍질 털기.
 *  단계 1 (33% 까지): 도는 껍질(ω 0.22). 빈 칸이 다 다시 돋는다. 첫 무늬 빈 울림. 흰자가 더해진다.
 *  단계 2: 속. 큰 금이 간다. ω 0.4 로 돌다 8초마다 0.8초 멈췄다가 거꾸로 돈다(멈춤이 전조다). 쏟아지기가 더해진다.
 * 무늬 사이의 쉼은 엔진의 rest(0.05초) 대신 무늬 끝의 hold 다. 그 hold 가 틱마다 껍질을 센다(shellTick).
 * 알은 말이 없다. 대사는 이야기꾼의 말로 뜬다.
 * 덧그림(rigs/bosses/mujeongran)이 읽는 신호: 단계마다 느는 금 · windup 금이 벌어지고 먼지가 샌다 · crow 게이지만큼의 겹고리 ·
 * stun 껍질 조각이 떨어진다(틈) · spawn(단계 2, 쓰러질 때) 2.5초 동안 금이 번진 뒤 껍질이 열린다.
 */

const RING = 0;
const CRACKS: LText = { ko: '금이 간다.' };
const TURNS: LText = { ko: '껍질이 돈다.' };
const RINGS: LText = { ko: '속이 울린다.' };
const SETS: LText = { ko: '다시 굳는다.' };
const SPILLS: LText = { ko: '속이 넘친다.' };

/** 열린 칸이 다시 굳기까지(단계별, 단계 2 는 굳지 않는다) */
const RESEAL = [16, 12, Infinity] as const;
/**
 * 속 넘침(조율 4차): 무늬를 고를 때, 지난번 고른 뒤로(since 초 넘게) 1초에 최대 체력의 rate 넘게 깎였으면 하던 차례 대신
 * 되받는다: 표적에 가장 가까운 열린 칸에 전조 부채(tell 초)를 보이고, 그 칸 앞(ahead)에서 노른자 방울 줄을 rows 번(단계별)
 * 내보낸다. 줄은 방울 count 개 · 간격 step 에 gap 칸이 빈다. 줄마다 표적을 다시 겨눈다
 */
/** 껍질 털기의 땅 울림 피해(조율 4차: 12 → 9. 전조를 늦게 읽는 손이 주로 맞던 것을 덜고 무는 몫은 속 넘침으로 옮겼다) */
const TREMOR = 9;
export const SPILL = Object.freeze({ rate: 0.02, since: 2, rest: 4, chain: 2, tell: 0.7, ahead: 150, count: 9, step: 38, gap: 2, speed: 150, damage: 7, every: 0.6, rows: [2, 2, 3] as const });
/** 다시 굳는 전조 원 */
const SEAL = Object.freeze({ r: 44, delay: 1.5, damage: 8, spawnT: 0.5 });
/** 무늬 끝에 쉬는 시간(단계별) */
const REST: ReadonlyArray<readonly [number, number]> = [
  [1.0, 1.5],
  [0.9, 1.3],
  [0.6, 1.0],
];
/** 단계 1 의 도는 빠르기와 빨라지는 시간, 단계 2 의 빠르기 · 도는 시간 · 멈춤 */
const SPIN1 = Object.freeze({ w: 0.22, ramp: 0.8 });
const SPIN2 = Object.freeze({ w: 0.4, run: 8, pause: 0.8 });
/** 쏟아지기의 나선: 열여덟 번, 0.12초마다, 한 번에 0.3 rad */
const SPIRAL = Object.freeze({ shots: 18, every: 0.12, turn: 0.3 });
/**
 * 쏟아지기의 바닥 전조: 한 칸을 잇달아 지나는 탄 묶음마다 부채꼴 하나(반지름 r, 탄 각에서 edge 만큼 넉넉히).
 * 묶음 사이가 gap 초보다 벌면 다른 묶음. 쏟는 동안 새로 열린 칸은 lead 초 전조를 깐 뒤에야 쏟는다
 */
const POUR_MARK = Object.freeze({ r: 440, edge: 0.1, gap: 0.3, lead: 0.45 });
/** 탄이 나오는 자리: 알 가운데에서 */
const RIM = 84;
/** 칸 가장자리에서 이만큼 안쪽까지 겨눈다 */
const EDGE_IN = 0.08;

// b.data 칸: mj_cd:<단계>:<무늬> 재사용 · mj_due:<칸> 다시 굳는 때 · mj_ramp 단계 1 이 빨라지기 시작한 때 ·
// mj_dir 단계 2 의 도는 쪽 · mj_next 단계 2 의 다음 바뀜 · mj_pause 1 이면 멈춰 있다

// ── 껍질 ───────────────────────────────────────────────────────────────────

/** 각을 −π..π 로 */
function wrap(a: number): number {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
}

/** 칸 i 의 지금 가운데 각 */
function slotAngle(ctx: BossCtx, i: number): number {
  return i * SLOT_ARC + phiOf(ctx.boss.data, RING, ctx.time);
}

/** 곁알이 없는 칸(돋는 중인 곁알은 있는 것으로 친다) */
function openSlots(ctx: BossCtx): number[] {
  const shell = shellOf(ctx.world, RING);
  const out: number[] = [];
  for (let i = 0; i < SLOTS; i++) if (shell[i] === null) out.push(i);
  return out;
}

/** 여덟이 다 서 있는가(돋는 중이면 아직 탄이 지나간다) */
function sealed(ctx: BossCtx): boolean {
  const shell = shellOf(ctx.world, RING);
  for (const g of shell) if (g === null || g.spawnT > 0) return false;
  return true;
}

/**
 * 막기: 곁알 여덟이 다 서 있으면 맞지 않는다. 무적은 무늬 안에서는 스크립트가 틱마다, 쉬는 동안은 엔진이 이 막기를 물어 맞춘다.
 * 손님 기기에서도 돌므로 data 를 읽지 않고 곁알의 자리와 돋는 시간만 본다.
 */
function shut(b: Enemy, world: WorldView): boolean {
  let n = 0;
  const reach = SHELL_R + 50;
  for (const e of world.enemies) {
    if (e.dead || e.defId !== 'gyeotal' || e.spawnT > 0) continue;
    if (Math.hypot(e.x - b.x, e.y - b.y) <= reach) n++;
  }
  return n >= SLOTS;
}

/** 단계마다의 고리 빠르기. 단계 1 은 빨라지는 동안, 단계 2 는 8초 돌고 0.8초 멈춘 뒤 거꾸로 */
function spinTick(ctx: BossCtx): void {
  const b = ctx.boss;
  const d = b.data;
  const t = ctx.time;
  if (ctx.phase === 1) {
    const at = d.mj_ramp;
    if (at === undefined) return;
    const k = (t - at) / SPIN1.ramp;
    const w = k >= 1 ? SPIN1.w : SPIN1.w * Math.max(0, k);
    if (Math.abs((d[GA.w(RING)] ?? 0) - w) > 1e-9) spin(b, RING, w, t);
  } else if (ctx.phase >= 2) {
    const next = d.mj_next;
    if (next === undefined || t < next) return;
    if (d.mj_pause === 1) {
      d.mj_dir = -(d.mj_dir ?? 1);
      d.mj_pause = 0;
      d.mj_next = t + SPIN2.run;
      spin(b, RING, SPIN2.w * d.mj_dir, t);
    } else {
      d.mj_pause = 1;
      d.mj_next = t + SPIN2.pause;
      spin(b, RING, 0, t);
      // 멈춤이 전조다: 알이 한 번 삐걱인다
      ctx.fx('dust', b.x, b.y + 20, { s: 1.6, c: P.paperShade });
      ctx.fx('sfx', b.x, b.y, { str: 'egg_crack' });
    }
  }
}

/** 열린 칸을 다시 굳힌다: 때가 되면 전조 원을 깔고, 전조가 끝나는 틱에 곁알이 다 선다 */
function resealTick(ctx: BossCtx): void {
  const b = ctx.boss;
  const d = b.data;
  const t = ctx.time;
  const shell = shellOf(ctx.world, RING);
  const wait = RESEAL[Math.min(ctx.phase, RESEAL.length - 1)]!;
  for (let i = 0; i < SLOTS; i++) {
    if (shell[i] !== null) continue;
    const dueKey = `mj_due:${i}`;
    const due = d[dueKey];
    if (due !== undefined) {
      // 전조 원이 다 차는 틱에 곁알이 단단해지도록 spawnT 만큼 먼저 세운다
      if (t >= due - SEAL.spawnT - 1e-6) {
        delete d[dueKey];
        delete d[GA.open(RING, i)];
        sprout(ctx, RING, i, SEAL.spawnT);
      }
      continue;
    }
    const opened = d[GA.open(RING, i)];
    if (opened === undefined) {
      d[GA.open(RING, i)] = t;
      continue;
    }
    if (t - opened < wait) continue;
    const at = t + SEAL.delay;
    const p = spotOf(b, RING, i, at);
    d[dueKey] = at;
    ctx.zone(b, { x: p.x, y: p.y, shape: { kind: 'circle', r: SEAL.r }, visual: 'slam', color: P.bone, delay: SEAL.delay, duration: 0, damage: SEAL.damage });
  }
}

/** 무늬 안에서 틱마다: 고리 빠르기 · 다시 굳기 · 무적 */
function shellTick(ctx: BossCtx): void {
  spinTick(ctx);
  resealTick(ctx);
  const shut = sealed(ctx);
  if (ctx.boss.boss?.invuln !== shut) ctx.setInvuln(shut);
}

/** 틱마다 껍질을 세며 기다린다 */
function* wait(ctx: BossCtx, sec: number): Script {
  yield* hold(ctx, sec, () => shellTick(ctx));
}

/** 빈 칸마다 곁알을 다시 돋운다 */
function regrow(ctx: BossCtx, spawnT: number): void {
  const d = ctx.boss.data;
  const shell = shellOf(ctx.world, RING);
  for (let i = 0; i < SLOTS; i++) {
    delete d[`mj_due:${i}`];
    if (shell[i] !== null) continue;
    delete d[GA.open(RING, i)];
    sprout(ctx, RING, i, spawnT);
  }
}

/** 다시 굳는 셈을 지운다(단계가 바뀌면 엔진이 전조 원을 걷는다) */
function forgetDue(ctx: BossCtx): void {
  const d = ctx.boss.data;
  for (let i = 0; i < SLOTS; i++) delete d[`mj_due:${i}`];
}

// ── 쏘기 ───────────────────────────────────────────────────────────────────

/** 칸 i 로 겨눌 각: 칸 안에 밤손님이 있으면 그쪽(가장자리에서 0.08 안쪽으로 자른다), 없으면 칸 한가운데 */
function aimIn(ctx: BossCtx, i: number): number {
  const b = ctx.boss;
  const c = slotAngle(ctx, i);
  const half = SLOT_ARC / 2;
  let best = Infinity;
  let off = 0;
  for (const p of ctx.world.players) {
    if (!p.alive || p.downed) continue;
    const diff = wrap(Math.atan2(p.y - b.y, p.x - b.x) - c);
    if (Math.abs(diff) > half) continue;
    const dist = Math.hypot(p.x - b.x, p.y - b.y);
    if (dist < best) {
      best = dist;
      off = diff;
    }
  }
  const lim = half - EDGE_IN;
  return c + Math.max(-lim, Math.min(lim, off));
}

/** 알 낯에서 부채로 쏜다 */
function fan(ctx: BossCtx, a: number, count: number, spread: number, speed: number, damage: number): void {
  const b = ctx.boss;
  for (let k = 0; k < count; k++) {
    const ang = count <= 1 ? a : a + (k / (count - 1) - 0.5) * spread;
    ctx.shoot(b, { proj: 'eb.shard', x: b.x + Math.cos(ang) * RIM, y: b.y + Math.sin(ang) * RIM, angle: ang, speed, damage });
  }
}

/** 열린 칸 수에 따라 칸마다 쏘는 수: 정해진 양을 나눈다 */
function shareOf(n: number): number {
  if (n <= 1) return 7;
  if (n === 2) return 5;
  if (n <= 4) return 4;
  return 3;
}

/** 틈새 쏘기의 전조: 열린 칸마다 쏠 길(부채)을 보인다. 전조를 깐 칸 목록 */
function aimCones(ctx: BossCtx, slots: readonly number[]): void {
  const b = ctx.boss;
  for (const i of slots) {
    ctx.zone(b, { x: b.x, y: b.y, angle: aimIn(ctx, i), shape: { kind: 'cone', r: 520, arc: 0.6 }, visual: 'telegraph', delay: 0.6, duration: 0, damage: 0 });
  }
}

/** 전조를 깐 칸 가운데 아직 열린 칸으로 한 번 쏜다 */
function volley(ctx: BossCtx, slots: readonly number[], share: number): void {
  const b = ctx.boss;
  const open = new Set(openSlots(ctx));
  let any = false;
  for (const i of slots) {
    if (!open.has(i)) continue;
    fan(ctx, aimIn(ctx, i), share, 0.5, 240, 8);
    any = true;
  }
  if (any) ctx.fx('sfx', b.x, b.y, { str: 'hit_soft' });
}

/** 틈(비틀거림). 그동안에도 껍질을 센다: 비틀거리는 사이에 깬 칸도 곧바로 열린다 */
function* reel(ctx: BossCtx, sec: number): Script {
  yield* step(daze(ctx, sec), () => shellTick(ctx));
}

/** 무늬 끝의 쉼 */
function* rest(ctx: BossCtx): Script {
  const r = REST[Math.min(ctx.phase, REST.length - 1)]!;
  ctx.setAnim(ctx.boss, 'idle');
  yield* wait(ctx, ctx.rng.range(r[0], r[1]));
}

// ── 무늬 ───────────────────────────────────────────────────────────────────

/** 틈새 쏘기: 열린 칸마다 쏠 길을 0.6초 보이고 0.35초 간격으로 세 번. 칸마다 부채 c 발(c 는 열린 칸 수로 정한다) */
function* teumsaessogi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const slots = openSlots(ctx);
  if (slots.length > 0) {
    const share = shareOf(slots.length);
    ctx.setAnim(b, 'windup');
    aimCones(ctx, slots);
    yield* wait(ctx, 0.6);
    ctx.setAnim(b, 'attack');
    for (let v = 0; v < 3; v++) {
      if (v > 0) yield* wait(ctx, 0.35);
      volley(ctx, slots, share);
    }
    yield* wait(ctx, 0.3);
  }
  yield* rest(ctx);
}

/** 빈 바람: 밤손님에게 가까운 열린 칸 둘까지, 칸 한가운데로 바람 줄(900 × 64, 0.2초마다 4 · 조율 4차에 5 → 4). 틈 앞에 설 수 없게 한다 */
function* binbaram(ctx: BossCtx): Script {
  const b = ctx.boss;
  const slots = openSlots(ctx);
  if (slots.length > 0) {
    const near = (i: number): number => {
      let best = Infinity;
      for (const p of ctx.world.players) {
        if (!p.alive || p.downed) continue;
        best = Math.min(best, Math.abs(wrap(Math.atan2(p.y - b.y, p.x - b.x) - slotAngle(ctx, i))));
      }
      return best;
    };
    const pick = slots.slice().sort((x, y) => near(x) - near(y)).slice(0, 2);
    const duration = slots.length === 1 ? 2.2 : 1.4;
    ctx.setAnim(b, 'windup');
    for (const i of pick) {
      ctx.zone(b, {
        x: b.x,
        y: b.y,
        angle: slotAngle(ctx, i),
        shape: { kind: 'line', len: 900, width: 64 },
        visual: 'wind',
        color: P.bone,
        delay: 0.9,
        duration,
        tick: 0.2,
        damage: 4,
        slow: 0.3,
      });
    }
    yield* wait(ctx, 0.9);
    ctx.setAnim(b, 'attack');
    ctx.fx('sfx', b.x, b.y, { str: 'swish' });
    yield* wait(ctx, duration);
  }
  yield* rest(ctx);
}

/** 껍질 털기: 알이 떤다(0.7초) → 산 곁알마다 바깥으로 두 발 → 땅 울림 두 겹(300, 0.5초 뒤 420) */
function* kkeopjilteolgi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'windup');
  ctx.fx('shake', b.x, b.y, { s: 0.2 });
  for (const g of shellOf(ctx.world, RING)) if (g !== null && g.spawnT <= 0) ctx.fx('dust', g.x, g.y + 16, { s: 0.8, c: P.paperShade });
  yield* wait(ctx, 0.7);
  ctx.setAnim(b, 'attack');
  for (const g of shellOf(ctx.world, RING)) {
    if (g === null || g.spawnT > 0) continue;
    const a = Math.atan2(g.y - b.y, g.x - b.x);
    for (let k = 0; k < 2; k++) {
      const ang = a + (k - 0.5) * 0.4;
      ctx.shoot(b, { proj: 'eb.shard', x: g.x + Math.cos(ang) * 46, y: g.y + Math.sin(ang) * 46, angle: ang, speed: 170, damage: 7 });
    }
  }
  ctx.fx('sfx', b.x, b.y, { str: 'buk_dung' });
  ctx.zone(b, { x: b.x, y: b.y, shape: { kind: 'ring', r: 300, width: 60 }, visual: 'slam', delay: 0.8, duration: 0, damage: TREMOR });
  yield* wait(ctx, 0.5);
  ctx.zone(b, { x: b.x, y: b.y, shape: { kind: 'ring', r: 420, width: 60 }, visual: 'slam', delay: 0.8, duration: 0, damage: TREMOR });
  yield* wait(ctx, 0.8);
  yield* rest(ctx);
}

/** 열린 칸 i 앞(SPILL.ahead)에서 angle 쪽으로 노른자 방울 한 줄. 빈 칸 자리는 줄마다 고른다 */
function yolkRow(ctx: BossCtx, i: number): void {
  const b = ctx.boss;
  const c = aimIn(ctx, i);
  const t = ctx.target(b);
  const ox = b.x + Math.cos(c) * SPILL.ahead;
  const oy = b.y + Math.sin(c) * SPILL.ahead;
  const a = t !== null ? Math.atan2(t.y - oy, t.x - ox) : c;
  const px = -Math.sin(a);
  const py = Math.cos(a);
  const skip = ctx.rng.int(0, SPILL.count - SPILL.gap);
  for (let k = 0; k < SPILL.count; k++) {
    if (k >= skip && k < skip + SPILL.gap) continue;
    const d = (k - (SPILL.count - 1) / 2) * SPILL.step;
    ctx.shoot(b, { proj: 'eb.yolk', x: ox + px * d, y: oy + py * d, angle: a, speed: SPILL.speed, damage: SPILL.damage });
  }
  ctx.fx('ink', ox, oy, { s: 1.2, n: 6, c: P.persimmon });
  ctx.fx('sfx', b.x, b.y, { str: 'hit_soft' });
}

/**
 * 속 넘침(서두른 손에 되받기): 「속이 넘친다.」 → 표적에 가장 가까운 열린 칸에 전조 부채(0.7초, 금이 벌어진다) →
 * 그 칸 앞에서 노른자 방울 줄을 두 번(단계 2: 세 번) 내보낸다. 칸이 그새 굳으면 그친다. 열린 칸이 없으면 쉬기만 한다
 */
function* sokneomchim(ctx: BossCtx): Script {
  const b = ctx.boss;
  const slots = openSlots(ctx);
  if (slots.length > 0) {
    const t = ctx.target(b);
    const ta = t !== null ? Math.atan2(t.y - b.y, t.x - b.x) : 0;
    const i = slots.slice().sort((x, y) => Math.abs(wrap(slotAngle(ctx, x) - ta)) - Math.abs(wrap(slotAngle(ctx, y) - ta)))[0]!;
    ctx.bark(SPILLS);
    ctx.setAnim(b, 'windup');
    ctx.zone(b, { x: b.x, y: b.y, angle: aimIn(ctx, i), shape: { kind: 'cone', r: 520, arc: 0.6 }, visual: 'telegraph', delay: SPILL.tell, duration: 0, damage: 0 });
    yield* wait(ctx, SPILL.tell);
    ctx.setAnim(b, 'attack');
    const rows = SPILL.rows[Math.min(ctx.phase, SPILL.rows.length - 1)]!;
    for (let r = 0; r < rows; r++) {
      if (r > 0) yield* wait(ctx, SPILL.every);
      if (!openSlots(ctx).includes(i)) break;
      yolkRow(ctx, i);
    }
    yield* wait(ctx, 0.3);
    answered(ctx, 'mj');
  }
  yield* rest(ctx);
}

/**
 * 빈 울림: 「속이 울린다.」 → 울음 6.5초(끊김 4.5%). 우는 동안에도 1.6초마다 틈새 쏘기 한 번(전조 0.6초 뒤 한 번).
 * 틈이 없으면 무적이라 끊을 수 없다. 끊기면 틈 2.2초(아무것도 쏘지 않는다).
 * 다 울면 빈 칸 전부에 곁알이 다시 돋는다(단계 2 에서도 이때만은 돋는다) → 「다시 굳는다.」
 */
function* binullim(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.bark(RINGS);
  let next = 0.4;
  let fireAt = Infinity;
  let aimed: number[] = [];
  const done = yield* step(ctx.crow({ charge: 6.5, damage: 24, radius: 640, cut: 0.045 }), (t) => {
    shellTick(ctx);
    // 끊겨 비틀거리는 동안(엔진이 stun 동작을 둔다)은 쏘지 않는다
    if (b.anim !== 'crow') return;
    if (t >= fireAt - 1e-6) {
      fireAt = Infinity;
      if (aimed.length > 0) volley(ctx, aimed, shareOf(aimed.length));
    }
    if (t >= next - 1e-6) {
      next += 1.6;
      aimed = openSlots(ctx);
      if (aimed.length > 0) {
        aimCones(ctx, aimed);
        fireAt = t + 0.6;
      }
    }
  });
  if (!done) {
    yield* reel(ctx, 2.2);
    yield* rest(ctx);
    return;
  }
  regrow(ctx, 0.8);
  ctx.bark(SETS);
  ctx.fx('shell', b.x, b.y - 60, { n: 10, s: 1.6, c: P.bone });
  yield* wait(ctx, 0.8);
  yield* rest(ctx);
}

/** 흰자: 열린 칸마다 끈적한 흰자(cone 400 · 0.7 rad · 5초 · 둔화 0.45). 고리가 돌아도 깔린 자리에 남는다 */
function* huinja(ctx: BossCtx): Script {
  const b = ctx.boss;
  const slots = openSlots(ctx);
  if (slots.length > 0) {
    ctx.setAnim(b, 'windup');
    for (const i of slots) {
      ctx.zone(b, {
        x: b.x,
        y: b.y,
        angle: slotAngle(ctx, i),
        shape: { kind: 'cone', r: 400, arc: 0.7 },
        visual: 'web',
        color: P.paperLit,
        delay: 0.7,
        duration: 5,
        damage: 0,
        slow: 0.45,
      });
    }
    yield* wait(ctx, 0.7);
    ctx.setAnim(b, 'attack');
    ctx.fx('ink', b.x, b.y - 40, { s: 1.4, n: 6, c: P.paperLit });
    yield* wait(ctx, 0.3);
  }
  yield* rest(ctx);
}

/** 한 발: 나선의 s 번째, 갈래 k, 나갈 칸과 각, 쏟아지기를 시작한 틱부터 센 틱 */
interface Pour {
  s: number;
  k: number;
  slot: number;
  a: number;
  tick: number;
}

/** hold(ctx, sec) 가 도는 틱 수 */
function ticksOf(ctx: BossCtx, sec: number): number {
  let n = 0;
  while (sec - n * ctx.dt > 1e-6) n++;
  return n;
}

/**
 * 고리 각을 틱마다 앞질러 센다: out[i] = 지금부터 i 틱 뒤의 각. 단계 2 의 spinTick 과 같은 셈이다(next 를 넘은 틱에
 * 멈추거나 거꾸로 돈다). 쏟아지기의 전조가 고리가 돌다 멈추고 거꾸로 돌아도 탄이 실제로 나갈 자리를 짚게
 */
function ringAhead(ctx: BossCtx, ticks: number): number[] {
  const d = ctx.boss.data;
  let phi0 = d[GA.phi0(RING)] ?? 0;
  let w = d[GA.w(RING)] ?? 0;
  let t0 = d[GA.t0(RING)];
  let next = d.mj_next;
  let pause = d.mj_pause;
  let dir = d.mj_dir ?? 1;
  const at = (t: number): number => phi0 + (t0 === undefined ? 0 : w * (t - t0));
  const out: number[] = [];
  for (let i = 0; i <= ticks; i++) {
    const t = ctx.time + i * ctx.dt;
    if (ctx.phase >= 2 && next !== undefined && t >= next) {
      phi0 = at(t);
      t0 = t;
      if (pause === 1) {
        dir = -dir;
        pause = 0;
        next = t + SPIN2.run;
        w = SPIN2.w * dir;
      } else {
        pause = 1;
        next = t + SPIN2.pause;
        w = 0;
      }
    }
    out.push(at(t));
  }
  return out;
}

/** slots 로 나갈 나선의 탄(from 틱부터). wind = 떨기의 틱 수, phis = ringAhead */
function pourShots(ctx: BossCtx, base: number, phis: readonly number[], wind: number, slots: ReadonlySet<number>, from: number): Pour[] {
  const out: Pour[] = [];
  let n = 0;
  for (let s = 0; s < SPIRAL.shots; s++) {
    while (n * ctx.dt < s * SPIRAL.every - 1e-6) n++;
    const tick = wind + n;
    if (tick < from) continue;
    const phi = phis[Math.min(tick, phis.length - 1)]!;
    for (let k = 0; k < 3; k++) {
      const a = base + (k * Math.PI * 2) / 3 + s * SPIRAL.turn;
      const slot = ((Math.round(wrap(a - phi) / SLOT_ARC) % SLOTS) + SLOTS) % SLOTS;
      if (slots.has(slot)) out.push({ s, k, slot, a, tick });
    }
  }
  return out;
}

/** 칸마다, 잇달아 지나는 탄 묶음마다 바닥에 부채꼴 전조 하나. 묶음의 첫 탄이 나가는 틱에 다 찬다(now = 지금 틱) */
function markPour(ctx: BossCtx, shots: readonly Pour[], now: number): void {
  const b = ctx.boss;
  const bySlot = new Map<number, Pour[]>();
  for (const p of shots) {
    const list = bySlot.get(p.slot);
    if (list) list.push(p);
    else bySlot.set(p.slot, [p]);
  }
  for (const list of bySlot.values()) {
    list.sort((x, y) => x.tick - y.tick);
    for (let i = 0; i < list.length; ) {
      let j = i + 1;
      while (j < list.length && (list[j]!.tick - list[j - 1]!.tick) * ctx.dt <= POUR_MARK.gap + 1e-6) j++;
      const ref = list[i]!.a;
      let lo = 0;
      let hi = 0;
      for (let q = i; q < j; q++) {
        const da = wrap(list[q]!.a - ref);
        lo = Math.min(lo, da);
        hi = Math.max(hi, da);
      }
      ctx.zone(b, {
        x: b.x,
        y: b.y,
        angle: ref + (lo + hi) / 2,
        shape: { kind: 'cone', r: POUR_MARK.r, arc: hi - lo + POUR_MARK.edge * 2 },
        visual: 'telegraph',
        delay: (list[i]!.tick - now) * ctx.dt,
        duration: 0,
        damage: 0,
      });
      i = j;
    }
  }
}

/**
 * 쏟아지기(단계 2): 알이 떤다(1.0초) → 2.2초 동안 세 갈래 나선(0.12초마다 갈래마다 한 발, 한 번에 0.3 rad 씩 돈다).
 * 갈래의 각이 열린 칸 안일 때만 나간다. 닫힌 칸 뒤는 그늘이다 → 틈 1.6초(알이 기운다).
 * 떨기 첫 틱에 나선의 시작 각을 정하고, 고리가 돌고 멈추고 거꾸로 도는 것까지 앞질러 세어 탄이 지나갈 칸마다 바닥에 전조를 깐다.
 * 쏟는 동안 새로 열린 칸은 그때 전조를 깔고 lead 초 뒤부터 쏟는다(전조 없는 탄은 없다)
 */
function* ssodajigi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'windup');
  ctx.fx('shake', b.x, b.y, { s: 0.3 });
  ctx.fx('dust', b.x, b.y + 20, { s: 2, c: P.paperShade });
  const base = ctx.rng.angle();
  const wind = ticksOf(ctx, 1.0);
  const pour = ticksOf(ctx, SPIRAL.shots * SPIRAL.every);
  const phis = ringAhead(ctx, wind + pour);
  const seen = new Set(openSlots(ctx));
  const plan = pourShots(ctx, base, phis, wind, seen, 0);
  markPour(ctx, plan, 0);
  yield* wait(ctx, 1.0);
  ctx.setAnim(b, 'attack');
  const lead = ticksOf(ctx, POUR_MARK.lead);
  // 0.12초마다 한 번, 열여덟 번(2.2초). 틱으로 쪼개 기다리면 자투리가 쌓이므로 한 번의 hold 안에서 때를 센다
  let s = 0;
  let n = 0;
  yield* hold(ctx, SPIRAL.shots * SPIRAL.every, (t) => {
    shellTick(ctx);
    const open = new Set(openSlots(ctx));
    const fresh = new Set<number>();
    for (const i of open) if (!seen.has(i)) fresh.add(i);
    if (fresh.size > 0) {
      for (const i of fresh) seen.add(i);
      const more = pourShots(ctx, base, phis, wind, fresh, wind + n + lead);
      markPour(ctx, more, wind + n);
      plan.push(...more);
    }
    while (s < SPIRAL.shots && t >= s * SPIRAL.every - 1e-6) {
      for (const p of plan) {
        if (p.s !== s || !open.has(p.slot)) continue;
        ctx.shoot(b, { proj: 'eb.shard', x: b.x + Math.cos(p.a) * RIM, y: b.y + Math.sin(p.a) * RIM, angle: p.a, speed: 210, damage: 7 });
      }
      s++;
    }
    n++;
  });
  yield* reel(ctx, 1.6);
  yield* rest(ctx);
}

// ── 고르기 ─────────────────────────────────────────────────────────────────

interface Move {
  p: BossPattern;
  /** 열린 칸 수 n 으로 쓸 수 있는가 */
  ok?: (n: number) => boolean;
  /** n 에 따라 바뀌는 가중치 */
  weight?: (n: number) => number;
}

const TEUM: Move = { p: { id: 'teumsaessogi', weight: 4, cooldown: 2, run: teumsaessogi }, ok: (n) => n >= 1 };
const BARAM: Move = { p: { id: 'binbaram', weight: 2, cooldown: 6, run: binbaram }, ok: (n) => n >= 1 };
const TEOL: Move = { p: { id: 'kkeopjilteolgi', weight: 2, cooldown: 4, run: kkeopjilteolgi }, weight: (n) => (n === 0 ? 6 : 2) };
const BELL1: Move = { p: { id: 'binullim', weight: 1, cooldown: 20, range: [0, 760], run: binullim } };
const BELL2: Move = { p: { id: 'binullim', weight: 1, cooldown: 15, range: [0, 760], run: binullim } };
const HUINJA: Move = { p: { id: 'huinja', weight: 2, cooldown: 7, run: huinja }, ok: (n) => n >= 1 };
const SSODA: Move = { p: { id: 'ssodajigi', weight: 2, cooldown: 12, run: ssodajigi }, ok: (n) => n >= 2 };
/** 속 넘침: 표에 두지 않고 서두른 손일 때만 고른다(열린 칸이 있어야 한다) */
const NEOM: Move = { p: { id: 'sokneomchim', weight: 0.01, cooldown: 0, run: sokneomchim }, ok: (n) => n >= 1 };

function cdKey(ctx: BossCtx, id: string): string {
  return `mj_cd:${ctx.phase}:${id}`;
}

function usable(ctx: BossCtx, m: Move, n: number): boolean {
  if (ctx.time < (ctx.boss.data[cdKey(ctx, m.p.id)] ?? -1) - 1e-6) return false;
  const r = m.p.range;
  if (r !== undefined) {
    const d = ctx.distToTarget(ctx.boss);
    if (d < r[0] || d > r[1]) return false;
  }
  return m.ok === undefined || m.ok(n);
}

/**
 * 단계의 무늬 표. 엔진이 고른 무늬가 지금 쓸 수 없으면(재사용 중, 열린 칸 수가 맞지 않음) 쓸 수 있는 것 가운데
 * 열린 칸 수로 정한 가중치로 다시 뽑는다. lead 가 있으면 그 단계의 첫 무늬로 먼저 돈다.
 */
function table(moves: Move[], lead?: Move): BossPattern[] {
  return moves.map((m) => ({
    ...m.p,
    *run(ctx: BossCtx): Script {
      shellTick(ctx);
      const n = openSlots(ctx).length;
      const hasty = rushed(ctx, 'mj', SPILL.rate, SPILL.since, SPILL.rest, SPILL.chain);
      let pick: Move | null = null;
      if (lead !== undefined && first(ctx)) pick = lead;
      else if (hasty && n > 0) pick = NEOM;
      else if (usable(ctx, m, n)) pick = m;
      else {
        const items: Move[] = [];
        const weights: number[] = [];
        for (const q of moves) {
          if (q === m || !usable(ctx, q, n)) continue;
          items.push(q);
          weights.push(q.weight !== undefined ? q.weight(n) : (q.p.weight ?? 1));
        }
        if (items.length > 0) pick = ctx.rng.weighted(items, weights);
      }
      if (pick === null) {
        yield* wait(ctx, 0.3);
        return;
      }
      yield* pick.p.run(ctx);
      ctx.boss.data[cdKey(ctx, pick.p.id)] = ctx.time + (pick.p.cooldown ?? 0);
    },
  }));
}

// ── 단계 ───────────────────────────────────────────────────────────────────

/** 단계 0 에 들 때(1.2초): 곁알 여덟이 돋는다. 무적 */
function* sprouting(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  b.data[GA.phi0(RING)] = 0;
  b.data[GA.t0(RING)] = ctx.time;
  b.data[GA.w(RING)] = 0;
  ctx.setAnim(b, 'windup');
  ctx.fx('dust', b.x, b.y + 30, { s: 2.4, c: P.paperShade });
  regrow(ctx, 0.6);
  yield 0.6;
  ctx.setAnim(b, 'idle');
  yield 0.6;
}

/** 단계 1 에 들 때(2.2초): 두 번 떨고 → 빈 칸이 전부 다시 돋는다 → 「껍질이 돈다.」 → 고리가 0.8초에 걸쳐 빨라진다 */
function* turning(ctx: BossCtx): Script {
  const b = ctx.boss;
  forgetDue(ctx);
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  ctx.fx('shake', b.x, b.y, { s: 0.3 });
  yield 0.5;
  ctx.fx('shake', b.x, b.y, { s: 0.3 });
  ctx.fx('shell', b.x, b.y - 60, { n: 10, s: 1.6, c: P.bone });
  ctx.fx('sfx', b.x, b.y, { str: 'egg_crack' });
  yield 0.3;
  regrow(ctx, 0.6);
  ctx.bark(TURNS);
  ctx.setAnim(b, 'idle');
  yield 0.6;
  b.data.mj_ramp = ctx.time;
  yield* hold(ctx, SPIN1.ramp, () => spinTick(ctx));
}

/** 단계 2 에 들 때(2.0초): 큰 금이 간다(flash · fx shell) → 「금이 간다.」. 빈 칸은 그대로 둔다 */
function* splitting(ctx: BossCtx): Script {
  const b = ctx.boss;
  const d = b.data;
  forgetDue(ctx);
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  ctx.fx('flash', b.x, b.y, { s: 0.5, c: P.paperLit });
  ctx.fx('shell', b.x, b.y - 70, { n: 14, s: 2, c: P.bone });
  ctx.fx('shake', b.x, b.y, { s: 0.5 });
  ctx.fx('sfx', b.x, b.y, { str: 'egg_crack' });
  ctx.bark(CRACKS);
  // 하던 쪽으로 계속 돈다. 처음 8초 뒤 첫 멈춤
  d.mj_dir = (d[GA.w(RING)] ?? 0) < 0 ? -1 : 1;
  d.mj_pause = 0;
  d.mj_next = ctx.time + SPIN2.run;
  spin(b, RING, SPIN2.w * d.mj_dir, ctx.time);
  yield 1.0;
  ctx.setAnim(b, 'idle');
  yield 1.0;
}

/**
 * 쓰러질 때(3.9초): spawn 동작(덧그림이 2.5초 동안 금을 번지게 한다) → 0.3초 간격으로 남은 곁알 자리마다 fx shell →
 * 알이 위아래로 갈라진다(flash, shake 0.8) → 0.5초 조용하다 → 먼지 → 열린 두 쪽이 빈 잔째 땅에 잠긴다(0.9초). 안에는 아무것도 없다.
 */
function* emptyOut(ctx: BossCtx): Script {
  const b = ctx.boss;
  const t0 = ctx.time;
  ctx.stop(b);
  ctx.setAnim(b, 'spawn');
  const left = shellOf(ctx.world, RING);
  for (const g of left) {
    if (g === null || g.dead) continue;
    ctx.fx('shell', g.x, g.y - 20, { n: 8, s: 1.2, c: P.bone });
    ctx.fx('sfx', g.x, g.y, { str: 'egg_crack' });
    // 깨진 곁알은 그 자리에서 걷힌다(처치도 낟알도 아니다). 손님 쪽에도 같은 틱에 사라진다
    ctx.expire(g);
    yield 0.3;
  }
  const split = 2.5 - (ctx.time - t0);
  if (split > 0) yield split;
  ctx.fx('flash', b.x, b.y, { s: 0.6, c: P.paperLit });
  ctx.fx('shake', b.x, b.y, { s: 0.8 });
  ctx.fx('shell', b.x, b.y - 80, { n: 16, s: 2.4, c: P.bone });
  ctx.fx('sfx', b.x, b.y, { str: 'egg_crack' });
  // 갈라진 두 쪽이 한동안 그대로 있다가, 빈 잔째 땅에 잠긴다(덧그림이 burrow 동안 두 쪽을 그대로 그린다)
  yield 0.5;
  ctx.fx('dust', b.x, b.y + 30, { s: 2.2, c: P.paperShade });
  yield* sinkAway(ctx);
}

export default defineBoss({
  id: 'mujeongran',
  name: { ko: '무정란' },
  title: { ko: '아무도 품지 않은 알' },
  act: 3,
  look: {
    body: 'egg',
    size: 210,
    palette: { body: P.bone, wing: P.paperShade, tail: P.paperShade, mark: P.ash },
    comb: 'none',
    tail: 'none',
    eye: 'none',
    beak: 'none',
    pattern: 'speckled',
    gait: 0,
  },
  overlay: 'mujeongran',
  hp: 3800,
  speed: 0,
  radius: 70,
  touch: 12,
  resist: { phys: 0.9 },
  bar: { paper: P.bone, ink: P.ashDark, seal: '빈', edge: 'frost' },
  guard: (b, damage, _by, _element, world) => (shut(b, world) ? 0 : damage),
  phases: [
    {
      until: 0.66,
      enter: sprouting,
      patterns: table([TEUM, BARAM, TEOL]),
      rest: [0.05, 0.05],
      move: { kind: 'static' },
    },
    {
      until: 0.33,
      enter: turning,
      patterns: table([TEUM, BARAM, TEOL, BELL1, HUINJA], BELL1),
      rest: [0.05, 0.05],
      move: { kind: 'static' },
    },
    {
      until: 0,
      enter: splitting,
      patterns: table([TEUM, BARAM, TEOL, BELL2, HUINJA, SSODA]),
      rest: [0.05, 0.05],
      move: { kind: 'static' },
    },
  ],
  intro: [{ ko: '부화장 한가운데 알 하나가 남아 있다.' }, { ko: '깨고 나올 것이 없어서 안 깨졌다.' }],
  outro: { ko: '아무것도 나오지 않았다.' },
  blurb: { ko: '속이 빈 채로 가장 크게 자란 알이다.' },
  lore: [
    { ko: '껍질이 열린 쪽으로만 쏘고, 그쪽으로만 맞는다.' },
    { ko: '틈을 하나만 내면 그 틈으로 전부 쏟아진다.' },
    { ko: '부화장은 이 알을 버리지도 깨지도 못했다.' },
  ],
  death: emptyOut,
  theme: 3,
});

/** 시험과 첫닭이 읽는 수 */
export const MUJEONGRAN = Object.freeze({ ring: RING, shellR: SHELL_R, reseal: RESEAL, seal: SEAL, spin1: SPIN1, spin2: SPIN2 });
