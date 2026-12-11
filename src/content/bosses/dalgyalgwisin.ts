import { P } from '@/render/palette';
import { defineBoss } from '@/sim/registry';
import { DT } from '@/sim/types';
import type { BossCtx, BossPattern, Enemy, LText, Script } from '@/sim/types';
import {
  DG,
  GWISIN_BLURB,
  GWISIN_LOOK,
  GWISIN_NAME,
  GWISIN_RADIUS,
  GWISIN_RESIST,
  GWISIN_TOUCH,
  MODE,
  NEVER,
  RISE_T,
  WAIL,
  bendKey,
  fromKey,
  seekStep,
  slotKey,
  slotPos,
  toKey,
  wailKey,
} from '../enemies/heotgeot';
import { ahead, beat, daze, first, hold, mates, mound } from './_kit';

/**
 * 달걀귀신 — 삼경의 우두머리, 얼굴을 두고 온 이 (docs/plan/bosses.md 6장). 야바위다.
 *  고유 규칙 「숨바꼭질」: 귀신이 가라앉고, 똑같이 생긴 헛것(heotgeot)들과 함께 흙무덤이 되어 자리를 섞은 뒤 한꺼번에 솟는다.
 *  가려내는 길은 넷이고 전부 정당하다: 가라앉는 자리를 보고 맞바꿈을 센다 · 진짜 얼굴에만 금이 있다(덧그림) ·
 *  진짜에게 걸어 둔 상태 이상의 표시는 가라앉아도 남는다 · 쏴 본다(헛것은 터지며 원한 둘을 뱉는다).
 *  찾는 동안 모두가 자리 번호 순으로 차례 쏘기를 한다. 진짜가 체력 2.5%를 잃으면 들킨다: 헛것이 식고 틈.
 *  못 찾으면 「틀렸어.」 → 모두가 통곡을 한 번 하고 식는다. 맏헛것(대장 표식)을 먼저 꺼뜨리면 나머지가 2.4초 쏘지 않는다.
 *  단계 0 (체력 66% 까지): 숨바꼭질은 둘째 무늬. 머리채 · 없는 얼굴 · 뒷덜미. 헛것 셋, 맞바꿈 두 번.
 *  단계 1 (33% 까지): 얼굴을 쓸어내린다. 첫 무늬 숨바꼭질. 넋 띄우기가 더해진다. 헛것 다섯, 고리가 돈다.
 *  단계 2: 같다. 통곡이 무늬로도 나온다. 헛것 일곱, 두 쌍씩 섞고, 고리가 돌며 숨 쉰다.
 * 헛것과 우두머리는 같은 걸음 함수(heotgeot 의 seekStep)를 돌린다. 숨바꼭질의 명령은 b.data 의 dg_ 칸이다.
 * 덧그림(rigs/bosses/dalgyalgwisin)이 읽는 신호: 얼굴의 금(단계마다 가늘고 짧아진다) · stun(들켰다) 금이 벌어지고
 * 소매로 얼굴을 가린다 · burrow 아무것도 그리지 않는다(흙무덤은 헛것과 같아야 한다).
 * 헛것과 똑같아 보이게 하려고 우두머리도 찾는 동안 늘 표적 쪽을 바라본다(faceAim).
 */

const WHICH: LText = { ko: '어느 쪽이게.' };
const CAUGHT: LText = { ko: '들켰네.' };
const WRONG: LText = { ko: '틀렸어.' };

/** 숨바꼭질 표 (단계별): 헛것 수 · 맞바꿈 번 수 · 한 번의 길이 · 한 번에 몇 쌍 · 찾기 · 고리 · 차례 간격 · 틈 */
const HIDE = [
  { decoys: 3, swaps: 2, swapT: 1.0, pairs: 1, search: 8.0, w: 0, breathe: 0, iv: 0.5, pair: 0, daze: 3.2 },
  { decoys: 5, swaps: 4, swapT: 0.75, pairs: 1, search: 7.0, w: 0.35, breathe: 0, iv: 0.4, pair: 0, daze: 2.8 },
  { decoys: 7, swaps: 3, swapT: 0.8, pairs: 2, search: 7.6, w: 0.5, breathe: 1, iv: 0.4, pair: 1, daze: 2.4 },
] as const;
/** 숨바꼭질의 고리 반지름 · 고리 가운데를 벽에서 당기는 거리 · 들키는 몫(최대 체력 대비) */
const RING_R = 300;
const WALL_IN = 380;
const FOUND = 0.025;
/** 소매로 얼굴을 가리는 시간 · 가라앉아 모이는 시간 */
const COVER = 0.6;
const GATHER = 1.4;
/** 찾기가 시작되고 첫 차례까지 */
const FIRST_TURN = 0.5;

// b.data 칸(DG 밖): dg_np0 단계 0 에서 돈 무늬 수

// ── 도우미 ─────────────────────────────────────────────────────────────────

function clampIn(ctx: BossCtx, x: number, y: number, margin: number): { x: number; y: number } {
  const hw = Math.max(0, ctx.arena.w / 2 - margin);
  const hh = Math.max(0, ctx.arena.h / 2 - margin);
  return { x: Math.max(-hw, Math.min(hw, x)), y: Math.max(-hh, Math.min(hh, y)) };
}

/** 살아 있는 헛것 */
function decoys(ctx: BossCtx): Enemy[] {
  return mates(ctx.world, 'heotgeot');
}

/**
 * 표적 쪽을 바라본다. 헛것은 엔진이 늘 표적 쪽으로 돌려 세우니 우두머리도 그래야 같아 보인다.
 * 무늬 안에서는 엔진이 우두머리를 돌려 주지 않으므로, 돌아설 때만 걸음 도우미를 한 틱 빌린다(걸음은 곧바로 지운다).
 */
function faceAim(ctx: BossCtx): void {
  const b = ctx.boss;
  const t = ctx.target(b);
  if (t === null) return;
  const side = t.x >= b.x ? 1 : -1;
  if (side === b.facing || Math.hypot(t.x - b.x, t.y - b.y) < 12) return;
  const g = ctx.moveTo(t.x, t.y, 1e-3, 1);
  g.next();
  g.return();
  ctx.stop(b);
}

/** 숨바꼭질의 자리 칸을 비운다(새 판) */
function clearSlots(ctx: BossCtx): void {
  const d = ctx.boss.data;
  for (const k of Object.keys(d)) {
    if (k.startsWith('dg_slot:') || k.startsWith('dg_from:') || k.startsWith('dg_to:') || k.startsWith('dg_bend:') || k.startsWith('dg_wk:')) delete d[k];
  }
}

/** 모두 식는다. hurt 초 동안 움찔한다 */
function cool(ctx: BossCtx, hurt: number): void {
  const d = ctx.boss.data;
  d[DG.mode] = MODE.COLD;
  d[DG.ct] = ctx.time;
  d[DG.ch] = hurt;
  d[DG.t0] = NEVER;
  d[DG.ts] = NEVER;
}

/** 모자란 헛것을 빈 자리에 세운다. 맏헛것이 있으면 그 무리에, 없으면 새 무리를 세워 첫 헛것이 맏이가 된다 */
function raise(ctx: BossCtx, slots: readonly number[], occ: number[]): void {
  const d = ctx.boss.data;
  const known = new Set<number>();
  let flock = -1;
  for (const e of decoys(ctx)) {
    known.add(e.id);
    if (e.leader) flock = e.flockId;
  }
  for (const s of slots) {
    const p = slotPos(d, s, ctx.time);
    let made: Enemy | null = null;
    if (flock < 0) {
      ctx.summonFlock([{ enemy: 'heotgeot', count: 1 }], { x: p.x, y: p.y, r: 0 });
      for (const e of decoys(ctx)) if (!known.has(e.id) && (made === null || e.id > made.id)) made = e;
      if (made !== null) flock = made.flockId;
    } else {
      made = ctx.spawn('heotgeot', p.x, p.y, { flockId: flock, spawnT: 0.5 });
    }
    if (made === null) continue;
    known.add(made.id);
    occ[s] = made.id;
    d[slotKey(made.id)] = s;
  }
}

/** s 의 이웃(한 칸 또는 두 칸 건너). avoid 에 든 자리는 피한다. 없으면 −1 */
function partner(ctx: BossCtx, s: number, n: number, avoid: ReadonlySet<number>): number {
  const opts: number[] = [];
  for (const k of [1, -1, 2, -2]) {
    const q = (((s + k) % n) + n) % n;
    if (q !== s && !avoid.has(q) && !opts.includes(q)) opts.push(q);
  }
  return opts.length > 0 ? ctx.rng.pick(opts) : -1;
}

/** 한 번의 맞바꿈에서 바꿀 쌍들. withBoss 면 진짜의 자리가 낀다 */
function pairsFor(ctx: BossCtx, n: number, bossSlot: number, withBoss: boolean, count: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const used = new Set<number>();
  let s0 = bossSlot;
  if (!withBoss) {
    const rest: number[] = [];
    for (let s = 0; s < n; s++) if (s !== bossSlot) rest.push(s);
    s0 = ctx.rng.pick(rest);
    used.add(bossSlot);
  }
  const s1 = partner(ctx, s0, n, used);
  if (s1 < 0) return out;
  out.push([s0, s1]);
  used.add(s0);
  used.add(s1);
  if (count >= 2) {
    // 둘째 쌍은 맞은편에서: 두 길이 엇갈리지 않는다
    const half = Math.floor(n / 2);
    for (const k of [0, 1, -1, 2, -2]) {
      const s2 = (((s0 + half + k) % n) + n) % n;
      if (used.has(s2)) continue;
      const s3 = partner(ctx, s2, n, used);
      if (s3 < 0) continue;
      out.push([s2, s3]);
      break;
    }
  }
  return out;
}

// ── 숨바꼭질 ───────────────────────────────────────────────────────────────

/**
 * 숨바꼭질. t 0 「어느 쪽이게.」 · 표적 자리를 고리 가운데로 굳히고 소매로 얼굴을 가린다(0.6초) →
 * 무적, 고리(반지름 300)에 헛것 수 + 1 자리. 귀신은 가라앉아 가장 가까운 자리로, 모자란 헛것은 빈 자리에 선다(1.4초) →
 * 맞바꿈(두 자리의 흙무덤이 안쪽 길과 바깥쪽 길로 엇갈린다. 진짜는 적어도 한 번 낀다) → 모두 같은 틱에 솟는다(0.6초) →
 * 무적이 풀리고 찾기. 차례 쏘기는 헛것과 같다. 들키면 헛것이 식고 틈. 못 찾으면 「틀렸어.」 → 통곡 → 식는다.
 */
function* sumbakkokjil(ctx: BossCtx): Script {
  const b = ctx.boss;
  const d = b.data;
  const cfg = HIDE[Math.min(ctx.phase, HIDE.length - 1)]!;
  const t = ctx.target(b);
  ctx.stop(b);
  faceAim(ctx);
  ctx.bark(WHICH);
  const c = clampIn(ctx, t !== null ? t.x : b.x, t !== null ? t.y : b.y, WALL_IN);
  clearSlots(ctx);
  cool(ctx, 0);
  const sid = (d[DG.sid] ?? 0) + 1;
  d[DG.sid] = sid;
  ctx.setAnim(b, 'windup');
  yield* hold(ctx, COVER);

  // 가라앉는다: 이 자리를 눈으로 좇으면 진짜를 안다
  ctx.setInvuln(true);
  const n = cfg.decoys + 1;
  d[DG.cx] = c.x;
  d[DG.cy] = c.y;
  d[DG.r] = RING_R;
  d[DG.n] = n;
  d[DG.a0] = ctx.rng.angle();
  d[DG.w] = 0;
  d[DG.breathe] = 0;
  d[DG.iv] = cfg.iv;
  d[DG.pair] = cfg.pair;
  const occ: number[] = new Array<number>(n).fill(-1);
  let bossSlot = 0;
  let bd = Infinity;
  for (let s = 0; s < n; s++) {
    const p = slotPos(d, s, ctx.time);
    const dd = Math.hypot(p.x - b.x, p.y - b.y);
    if (dd < bd) {
      bd = dd;
      bossSlot = s;
    }
  }
  occ[bossSlot] = b.id;
  d[slotKey(b.id)] = bossSlot;
  // 서 있던 헛것은 가까운 빈 자리로
  for (const e of decoys(ctx)) {
    let best = -1;
    let ed = Infinity;
    for (let s = 0; s < n; s++) {
      if (occ[s] !== -1) continue;
      const p = slotPos(d, s, ctx.time);
      const dd = Math.hypot(p.x - e.x, p.y - e.y);
      if (dd < ed) {
        ed = dd;
        best = s;
      }
    }
    if (best < 0) break;
    occ[best] = e.id;
    d[slotKey(e.id)] = best;
  }
  const empty: number[] = [];
  for (let s = 0; s < n; s++) if (occ[s] === -1) empty.push(s);
  raise(ctx, empty, occ);
  d[DG.ge] = ctx.time + GATHER;
  d[DG.mode] = MODE.GATHER;
  ctx.setAnim(b, 'burrow');
  ctx.fx('dust', b.x, b.y + 10, { s: 1.6, c: P.paperShade });
  yield* hold(ctx, GATHER, () => seekStep(ctx, b, d, bossSlot, false));

  // 섞는다
  d[DG.mode] = MODE.SHUFFLE;
  const withBossAt = ctx.rng.int(0, cfg.swaps - 1);
  for (let round = 0; round < cfg.swaps; round++) {
    const alive = (id: number): boolean => id === b.id || (id >= 0 && ctx.world.getEnemy(id)?.dead === false);
    for (let s = 0; s < n; s++) {
      const id = occ[s]!;
      if (!alive(id)) {
        occ[s] = -1;
        continue;
      }
      d[fromKey(id)] = s;
      d[toKey(id)] = s;
    }
    const withBoss = round === withBossAt || ctx.rng.chance(0.5);
    for (const [s0, s1] of pairsFor(ctx, n, bossSlot, withBoss, cfg.pairs)) {
      const a = occ[s0]!;
      const z = occ[s1]!;
      const inner = ctx.rng.chance(0.5) ? 1 : -1;
      if (a >= 0) {
        d[toKey(a)] = s1;
        d[bendKey(a)] = inner;
      }
      if (z >= 0) {
        d[toKey(z)] = s0;
        d[bendKey(z)] = -inner;
      }
      occ[s0] = z;
      occ[s1] = a;
    }
    d[DG.ss] = ctx.time;
    d[DG.sd] = cfg.swapT;
    ctx.fx('sfx', c.x, c.y, { str: 'swish' });
    yield* hold(ctx, cfg.swapT, () => seekStep(ctx, b, d, bossSlot, false));
    for (let s = 0; s < n; s++) {
      const id = occ[s]!;
      if (id < 0) continue;
      d[slotKey(id)] = s;
      d[fromKey(id)] = s;
      d[toKey(id)] = s;
      if (id === b.id) bossSlot = s;
    }
  }

  // 모두 같은 틱에 솟는다
  d[DG.mode] = MODE.RISE;
  faceAim(ctx);
  yield* hold(ctx, RISE_T, () => seekStep(ctx, b, d, bossSlot, false));

  // 찾기
  ctx.setInvuln(false);
  const hp0 = b.hp;
  d[DG.t0] = ctx.time;
  d[DG.w] = cfg.w * (ctx.rng.chance(0.5) ? 1 : -1);
  d[DG.breathe] = cfg.breathe;
  d[DG.ts] = ctx.time + FIRST_TURN;
  d[DG.mode] = MODE.SEARCH;
  let found = false;
  for (let el = 0; el < cfg.search - 1e-6; el += DT) {
    if (hp0 - b.hp >= FOUND * b.maxHp) {
      found = true;
      break;
    }
    faceAim(ctx);
    seekStep(ctx, b, d, bossSlot, false);
    yield 0;
  }
  if (!found && hp0 - b.hp >= FOUND * b.maxHp) found = true;
  ctx.stop(b);
  if (found) {
    cool(ctx, 0.4);
    ctx.fx('ink', b.x, b.y - 60, { s: 1.4, n: 8, c: P.inkSoft });
    yield* daze(ctx, cfg.daze, CAUGHT);
    return;
  }
  ctx.bark(WRONG);
  yield* wail(ctx);
  cool(ctx, 0);
}

/**
 * 통곡: 귀신과 헛것 전부가 소매를 든다(0.9초) → 귀신은 eb.shard 열넷 고리, 헛것은 0.25초씩 어긋나게 여섯 고리.
 * 고리 안쪽에 있지 말고 밖에서 맞는다(탄이 벌어진다).
 */
function* wail(ctx: BossCtx): Script {
  const b = ctx.boss;
  const d = b.data;
  const list = decoys(ctx).sort((p, q) => (d[slotKey(p.id)] ?? 99) - (d[slotKey(q.id)] ?? 99) || p.id - q.id);
  list.forEach((e, k) => {
    d[wailKey(e.id)] = k;
  });
  d[DG.wt] = ctx.time;
  d[DG.mode] = MODE.WAIL;
  ctx.stop(b);
  faceAim(ctx);
  ctx.setAnim(b, 'windup');
  yield* hold(ctx, WAIL.windup);
  ctx.setAnim(b, 'attack');
  ctx.pattern(b, { shape: 'ring', proj: 'eb.shard', count: 14, speed: 180, damage: 8 });
  ctx.fx('ink', b.x, b.y - 50, { s: 1.2, n: 6, c: P.inkSoft });
  ctx.fx('sfx', b.x, b.y, { str: 'squawk' });
  yield* hold(ctx, WAIL.gap * list.length + 0.35);
  ctx.setAnim(b, 'idle');
}

/** 통곡(단계 2 무늬): 식은 헛것도 함께 운다. 끝나면 다시 식는다 */
function* tonggok(ctx: BossCtx): Script {
  yield* wail(ctx);
  cool(ctx, 0);
  yield* hold(ctx, 0.4);
}

// ── 무늬 (숨바꼭질 밖) ─────────────────────────────────────────────────────

/** 머리채: 표적 각을 굳히고 머리채 줄(520 × 46)을 0.35초 간격으로 가운데 · +0.5 · −0.5 에. 단계 1–2 는 다섯 줄, 0.28초 */
function* meorichae(ctx: BossCtx): Script {
  const b = ctx.boss;
  const late = ctx.phase >= 1;
  const offs = late ? [0, 0.4, -0.4, 0.8, -0.8] : [0, 0.5, -0.5];
  const gap = late ? 0.28 : 0.35;
  const delay = 0.7;
  ctx.stop(b);
  faceAim(ctx);
  const a0 = ctx.aim(b);
  ctx.setAnim(b, 'windup');
  let laid = 0;
  let struck = 0;
  const total = (offs.length - 1) * gap + delay + 0.3;
  yield* hold(ctx, total, (t) => {
    while (laid < offs.length && t >= laid * gap - 1e-6) {
      ctx.zone(b, { x: b.x, y: b.y, angle: a0 + offs[laid]!, shape: { kind: 'line', len: 520, width: 46 }, visual: 'ink', delay, duration: 0, damage: 16 });
      laid++;
    }
    while (struck < offs.length && t >= struck * gap + delay - 1e-6) {
      const a = a0 + offs[struck]!;
      ctx.setAnim(b, 'attack');
      ctx.fx('ink', b.x + Math.cos(a) * 260, b.y + Math.sin(a) * 260, { s: 1.2, n: 5, c: P.inkSoft });
      ctx.fx('sfx', b.x, b.y, { str: 'swish' });
      struck++;
    }
  });
  ctx.setAnim(b, 'idle');
}

/**
 * 없는 얼굴: 표적 쪽 부채(440 · 1.2 rad · 0.9초 · 피해 12 · 둔화 0.4 2.5초). 각은 전조가 시작될 때 굳는다.
 * 얼굴이 없어서 따라 돌지 못한다. 그 뒤 1.5초 동안 그대로 서서 등을 내준다.
 */
function* eomneuneolgul(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  faceAim(ctx);
  const a = ctx.aim(b);
  ctx.setAnim(b, 'windup');
  ctx.zone(b, {
    x: b.x,
    y: b.y,
    angle: a,
    shape: { kind: 'cone', r: 440, arc: 1.2 },
    visual: 'shadow',
    delay: 0.9,
    duration: 0,
    damage: 12,
    status: [{ id: 'slow', power: 0.4, duration: 2.5 }],
  });
  yield* hold(ctx, 0.9);
  ctx.setAnim(b, 'attack');
  ctx.fx('ink', b.x + Math.cos(a) * 220, b.y + Math.sin(a) * 220, { s: 2, n: 10, c: P.inkSoft });
  ctx.fx('sfx', b.x, b.y, { str: 'hit_soft' });
  yield* hold(ctx, 0.3);
  ctx.setAnim(b, 'idle');
  // 돌아서지 못한다: 등 뒤가 열려 있다
  yield* hold(ctx, 1.5);
}

/**
 * 표적의 등 뒤 110: 달아나는 쪽의 반대, 서 있으면 (ux, uy) 쪽. (ux, uy) 는 가라앉을 때 귀신에서 표적으로 가는 방향이다.
 * 가는 동안 다시 재지 않는다: 표적을 지나치면 방향이 뒤집혀 그 둘레를 맴돌게 된다
 */
function behind(ctx: BossCtx, ux: number, uy: number): { x: number; y: number } {
  const b = ctx.boss;
  const t = ctx.target(b);
  if (t === null) return { x: b.x, y: b.y };
  const sp = Math.hypot(t.vx, t.vy);
  if (sp > 30) {
    ux = -t.vx / sp;
    uy = -t.vy / sp;
  }
  return clampIn(ctx, t.x + ux * 110, t.y + uy * 110, b.radius + 10);
}

/**
 * 뒷덜미: 가라앉는다(burrow 0.5초, 무적 아님) → 흙무덤으로 표적 등 뒤 110 까지(300 속력, 1.8초 안) →
 * 솟으며 circle 130 · 0.6초 · 피해 16 → 0.6초 쉼. 흙무덤은 눈에 보인다. 숨바꼭질에서 좇는 법을 여기서 익힌다.
 */
function* dwitdeolmi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.setAnim(b, 'burrow');
  ctx.fx('dust', b.x, b.y + 10, { s: 1.6, c: P.paperShade });
  yield* hold(ctx, 0.5);
  const t0 = ctx.target(b);
  const dx = t0 !== null ? t0.x - b.x : 0;
  const dy = t0 !== null ? t0.y - b.y : 1;
  const dl = Math.hypot(dx, dy) || 1;
  for (let el = 0; el < 1.8; el += DT) {
    const p = behind(ctx, dx / dl, dy / dl);
    if (Math.hypot(p.x - b.x, p.y - b.y) < 12) break;
    mound(ctx, p.x, p.y, 300);
    if (beat(el, 0.15)) ctx.fx('dust', b.x, b.y + 8, { s: 0.8, c: P.paperShade });
    yield 0;
  }
  ctx.stop(b);
  faceAim(ctx);
  ctx.setAnim(b, 'spawn');
  ctx.zone(b, { x: b.x, y: b.y, shape: { kind: 'circle', r: 130 }, visual: 'slam', delay: 0.6, duration: 0, damage: 16 });
  yield* hold(ctx, 0.6);
  ctx.setAnim(b, 'attack');
  ctx.fx('dust', b.x, b.y + 10, { s: 2.4, c: P.paperShade });
  ctx.fx('sfx', b.x, b.y, { str: 'buk_dung' });
  yield* hold(ctx, 0.3);
  ctx.setAnim(b, 'idle');
  yield* hold(ctx, 0.6);
}

/** 넋 띄우기: 소매를 든다(0.7초) → 혼불 넷을 십자로(140 · 피해 8 · 5초). 단계 2 는 여섯. 느리다, 크게 돌아 벽에 박게 한다 */
function* neoktteugi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  faceAim(ctx);
  ctx.setAnim(b, 'windup');
  yield* hold(ctx, 0.7);
  ctx.setAnim(b, 'attack');
  const count = ctx.phase >= 2 ? 6 : 4;
  const base = ctx.aim(b);
  for (let k = 0; k < count; k++) {
    ctx.shoot(b, { proj: 'eb.wisp', angle: base + (k * Math.PI * 2) / count, speed: 140, damage: 8, life: 5 });
  }
  ctx.fx('ink', b.x, b.y - 50, { s: 1.2, n: 6, c: P.inkSoft });
  yield* hold(ctx, 0.4);
  ctx.setAnim(b, 'idle');
}

// ── 단계 ───────────────────────────────────────────────────────────────────

/** 단계 1 · 2 에 들 때(1.6초): 얼굴을 한 번 쓸어내린다(hurt 0.6초, fx ink). 금이 가늘어진다. 헛것이 모두 식고 함께 움찔한다 */
function* wipe(ctx: BossCtx): Script {
  const b = ctx.boss;
  cool(ctx, 0.6);
  ctx.stop(b);
  ctx.setAnim(b, 'hurt');
  ctx.fx('ink', b.x, b.y - 60, { s: 1.6, n: 10, c: P.inkSoft });
  ctx.fx('sfx', b.x, b.y, { str: 'hit_soft' });
  yield 0.6;
  ctx.setAnim(b, 'idle');
  yield 1.0;
}

/** 쓰러질 때(2.6초): 금이 얼굴 끝까지 간다 → 껍데기가 둘로 갈라져 눕는다(속은 비어 있다) → 식은 헛것이 꺼진다 */
function* hollow(ctx: BossCtx): Script {
  const b = ctx.boss;
  const t0 = ctx.time;
  cool(ctx, 0);
  ctx.stop(b);
  ctx.setAnim(b, 'stun');
  yield 1.1;
  ctx.fx('shell', b.x, b.y - 50, { n: 12, s: 1.8, c: P.henWhite });
  ctx.fx('ink', b.x, b.y - 40, { s: 1.4, n: 8, c: P.inkSoft });
  ctx.fx('sfx', b.x, b.y, { str: 'egg_crack' });
  ctx.setAnim(b, 'burrow');
  yield 0.3;
  // 식은 헛것이 가까운 것부터 차례로 꺼진다(처치도 낟알도 아니다). 손님 쪽에도 같은 틱에 사라진다
  const cold = decoys(ctx).sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y));
  const gap = cold.length > 0 ? Math.min(0.18, 0.9 / cold.length) : 0;
  for (const h of cold) {
    if (h.dead) continue;
    ctx.expire(h);
    yield gap;
  }
  const left = 2.6 - (ctx.time - t0);
  if (left > 0) yield left;
}

// ── 무늬 표 ────────────────────────────────────────────────────────────────

const HIDE_P: BossPattern = { id: 'sumbakkokjil', weight: 2, cooldown: 14, run: sumbakkokjil };
const MEORI: BossPattern = { id: 'meorichae', weight: 3, cooldown: 3, range: [0, 560], run: meorichae };
const EOMNEUN: BossPattern = { id: 'eomneuneolgul', weight: 2, cooldown: 6, range: [0, 460], run: eomneuneolgul };
const DWIT: BossPattern = { id: 'dwitdeolmi', weight: 2, cooldown: 6, range: [200, 700], run: dwitdeolmi };
const NEOK: BossPattern = { id: 'neoktteugi', weight: 2, cooldown: 7, range: [200, 800], run: neoktteugi };
const TONG: BossPattern = { id: 'tonggok', weight: 1, cooldown: 12, run: tonggok };

/** 단계 0 의 첫 무늬로 쓸 것(숨바꼭질은 둘째) */
const OPENERS = [MEORI, EOMNEUN, DWIT];

/** 단계 0 은 둘째 무늬가 숨바꼭질, 단계 1 · 2 는 첫 무늬가 숨바꼭질 */
function lead(ctx: BossCtx): BossPattern | null {
  if (ctx.phase === 0) {
    const d = ctx.boss.data;
    const k = d.dg_np0 ?? 0;
    d.dg_np0 = k + 1;
    // 첫 무늬로 맞는 것이 없어 숨바꼭질이 먼저 나왔으면 두 번 잇지 않는다
    if (k === 1 && (d[DG.sid] ?? 0) === 0) return HIDE_P;
    if (k === 0) {
      const dist = ctx.distToTarget(ctx.boss);
      const ok = OPENERS.filter((p) => p.range === undefined || (dist >= p.range[0] && dist <= p.range[1]));
      if (ok.length > 0) return ctx.rng.weighted(ok, ok.map((p) => p.weight ?? 1));
    }
    return null;
  }
  return first(ctx) ? HIDE_P : null;
}

export default defineBoss({
  id: 'dalgyalgwisin',
  name: GWISIN_NAME,
  title: { ko: '얼굴을 두고 온 이' },
  act: 3,
  look: GWISIN_LOOK,
  overlay: 'dalgyalgwisin',
  hp: 3800,
  speed: 110,
  radius: GWISIN_RADIUS,
  touch: GWISIN_TOUCH,
  resist: GWISIN_RESIST,
  bar: { paper: P.paper, ink: P.inkSoft, seal: '낯', edge: 'shadow' },
  phases: [
    {
      until: 0.66,
      patterns: ahead(lead, [HIDE_P, MEORI, EOMNEUN, DWIT]),
      rest: [1.1, 1.6],
      move: { kind: 'keepRange', min: 260, max: 420, strafe: true },
    },
    {
      until: 0.33,
      enter: wipe,
      patterns: ahead(lead, [HIDE_P, MEORI, EOMNEUN, DWIT, NEOK]),
      rest: [1.0, 1.4],
      move: { kind: 'keepRange', min: 260, max: 420, strafe: true },
    },
    {
      until: 0,
      enter: wipe,
      patterns: ahead(lead, [HIDE_P, MEORI, EOMNEUN, DWIT, NEOK, TONG]),
      rest: [0.8, 1.2],
      move: { kind: 'keepRange', min: 260, max: 420, strafe: true },
      speedMul: 1.15,
    },
  ],
  intro: [{ ko: '얼굴이 있어야 할 자리가 매끈하다.' }, { ko: '이쪽을 보고 있는지도 알 수 없다.' }],
  outro: { ko: '껍데기만 남았다. 속은 원래 없었다.' },
  blurb: GWISIN_BLURB,
  lore: [
    { ko: '헛것 여럿을 세워 두고 그 사이에 숨는다.' },
    { ko: '진짜 얼굴에는 금이 하나 가 있다.' },
    { ko: '맏헛것부터 꺼뜨리면 나머지가 굳는다.' },
  ],
  death: hollow,
  theme: 2,
});

/** 시험이 읽는 수 */
export const GWISIN = Object.freeze({ hide: HIDE, ringR: RING_R, wallIn: WALL_IN, found: FOUND, cover: COVER, gather: GATHER, firstTurn: FIRST_TURN });
