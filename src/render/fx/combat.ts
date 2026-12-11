/**
 * 싸움의 연출: 쏘고, 맞히고, 잡는다.
 * 닭이 쓰러지면 깃털이 날린다 — 이 게임에서 "잡았다"는 깃털로 읽힌다. 피는 없고 먹이 튄다.
 */
import { muzzleShift, nearSimMuzzle, type Offset } from '../muzzle';
import { P } from '../palette';
import type { BurstSpec } from '../particles';
import { clamp, DUST, embers, feathers, frameCounter, leaderMark, puff, sparks, splat, type Range } from './_kit';
import { defineFx } from './registry';

// ── 쏘기 ──
const tip: Offset = { x: 0, y: 0 };

defineFx(
  'muzzle',
  (ev, fx) => {
    const a = ev.a ?? 0;
    // 불꽃은 그림의 연장 끝에서 튄다. 누가 쐈는지 모르거나 다른 자리에서 낸 것이면 어림한 손 높이에서
    const who = ev.id !== undefined ? fx.world.getPlayer(ev.id) : null;
    let x = ev.x + Math.cos(a) * 12;
    let y = ev.y + Math.sin(a) * 12;
    let lift = 10;
    if (who && nearSimMuzzle(who, ev.x, ev.y, 8) && muzzleShift(who, tip)) {
      x = ev.x + tip.x + Math.cos(a) * 3;
      y = ev.y + tip.y + Math.sin(a) * 3;
      lift = 0;
    }
    sparks(fx, x, y - lift, 3, P.celadon, 0.8, a, 0.7);
    fx.light(x, y, 54, P.wisp, 0.3, 0.07);
  },
  { max: 8 },
);

// ── 맞히기 ──
const hitNo = frameCounter();
const killNo = frameCounter();
const STAR_SMALL: BurstSpec = { size: [9, 12], z: [0, 0] };
const STAR_BIG: BurstSpec = { size: [13, 16], z: [12, 12] };

defineFx(
  'hit',
  (ev, fx) => {
    if (ev.n) fx.number(ev.x, ev.y - 18, ev.n, 'hit', ev.id);
    // 한 프레임에 여럿이 맞으면 앞의 몇만 불똥을 튀긴다(숫자는 다 뜬다)
    if (hitNo(fx) > 10 || fx.load > 0.8) return;
    sparks(fx, ev.x, ev.y - 8, 2, P.celadon, 0.7, ev.a, 1.5);
    if (ev.c && fx.rng.chance(0.3)) feathers(fx, ev.x, ev.y, 1, ev.c, 0.8, 0.8, ev.a);
  },
  { max: 72 },
);

defineFx(
  'crit',
  (ev, fx) => {
    if (ev.n) fx.number(ev.x, ev.y - 20, ev.n, 'crit', ev.id);
    if (hitNo(fx) > 14) return;
    fx.burst('star', ev.x, ev.y, 1, STAR_BIG, P.white);
    sparks(fx, ev.x, ev.y - 8, 5, P.white, 1.1, ev.a, 1.8);
    if (ev.c) feathers(fx, ev.x, ev.y, 2, ev.c, 0.8, 1, ev.a);
  },
  { max: 48 },
);

// ── 잡기 ──
defineFx(
  'kill',
  (ev, fx) => {
    const s = ev.s ?? 1;
    const body = ev.c ?? P.henWhite;
    const n = fx.count(clamp(Math.round(5 + s * 3 + fx.rng.next() * 3), 6, 14), 6);
    feathers(fx, ev.x, ev.y, n, body, s, 1, ev.a);
    // 볏 조각 하나: 깃 사이에 붉은 점이 섞여야 닭이다
    if (fx.rng.chance(0.45)) feathers(fx, ev.x, ev.y, 1, P.comb, s * 0.5, 1.2);
    splat(fx, ev.x, ev.y, 5 + 3 * s + fx.rng.next() * 3, fx.load < 0.6 ? 2 : 0);
    // 잡는 순간의 한 점: 어둠 위에 찍혀서 멀리서 잡아도 보인다
    if (killNo(fx) < 12) fx.burst('star', ev.x, ev.y - 8 * s, 1, STAR_SMALL, P.white);
    // 어두운 데서 잡아도 깃이 보이게 잠깐 밝힌다 (한 프레임에 몇 번만)
    if (killNo(fx) < 4 && fx.load < 0.5) fx.light(ev.x, ev.y, 110 + 30 * s, P.paperLit, 0.85, 0.26);
  },
  { max: 40 },
);

defineFx(
  'killBig',
  (ev, fx) => {
    const s = ev.s ?? 1.6;
    const body = ev.c ?? P.henBrown;
    const mark = fx.mem('leaderDown', leaderMark);
    const leader = mark.id === ev.id && fx.time - mark.at < 0.25;
    feathers(fx, ev.x, ev.y, fx.count(clamp(Math.round(12 + s * 4), 14, 26), 6), body, s, 1.35);
    feathers(fx, ev.x, ev.y, 2, P.comb, s * 0.6, 1.4);
    puff(fx, ev.x, ev.y, fx.count(6, 2), s * 1.5);
    splat(fx, ev.x, ev.y, 10 + 5 * s, 5);
    fx.light(ev.x, ev.y, 110 * s, P.paperLit, 0.5, 0.16);
    if (leader) return;
    fx.ring(ev.x, ev.y, 44 + 22 * s, P.paper, { hard: true, life: 0.3 });
    fx.freeze(0.04);
    fx.shake(0.2);
  },
  { max: 10 },
);

// ── 터짐 ──
const smokeSpeed: Range = [0, 0];
const smokeSize: Range = [0, 0];
const SMOKE: BurstSpec = { speed: smokeSpeed, size: smokeSize, life: [0.5, 0.95], z: [4, 16], drag: 1.5, color: [P.inkSoft, P.inkSoft, P.ashDark] };

defineFx(
  'explode',
  (ev, fx) => {
    // s = 터지는 반지름(월드 단위)
    const r = clamp(ev.s ?? 60, 16, 420);
    const c = ev.c ?? P.white;
    fx.ring(ev.x, ev.y, r, c, { hard: true, life: 0.28, width: Math.max(4, r * 0.1), from: r * 0.25 });
    fx.ring(ev.x, ev.y, r * 0.7, P.paperLit, { life: 0.2, width: Math.max(2, r * 0.05) });
    smokeSpeed[0] = r * 0.5;
    smokeSpeed[1] = r * 1.8;
    smokeSize[0] = clamp(r * 0.07, 4, 12);
    smokeSize[1] = clamp(r * 0.15, 7, 20);
    SMOKE.scatter = r * 0.35;
    fx.burst('smoke', ev.x, ev.y, fx.count(clamp(Math.round(r / 11), 5, 14), 3), SMOKE);
    sparks(fx, ev.x, ev.y, fx.count(clamp(Math.round(r / 8), 6, 22), 3), c, clamp(r / 60, 0.8, 2.6));
    embers(fx, ev.x, ev.y, fx.count(clamp(Math.round(r / 14), 3, 14), 2), ev.c ?? P.paperLit, r / 40, r * 0.4);
    // n = 0: 잦은 작은 터짐은 그을음을 남기지 않는다 (바닥이 검은 구멍투성이가 된다)
    if (ev.n !== 0) fx.decal(ev.x, ev.y, 'scorch', { size: clamp(r * 0.5, 14, 120) });
    fx.light(ev.x, ev.y, r * 1.5, ev.c ?? P.moon, 0.8, 0.22);
    fx.shake(clamp(r / 260, 0.12, 0.7));
  },
  { max: 8, always: true },
);

// ── 벽·물건 ──
defineFx(
  'wallHit',
  (ev, fx) => {
    const back = (ev.a ?? 0) + Math.PI;
    sparks(fx, ev.x, ev.y, (ev.s ?? 1) >= 1 ? 3 : 2, P.paper, 0.6, back, 1.6);
    if ((ev.s ?? 1) >= 1) puff(fx, ev.x, ev.y, 1, 0.6);
  },
  { merge: 18, max: 12 },
);

const SHARDS: BurstSpec = {
  speed: [50, 190],
  up: [90, 240],
  z: [6, 20],
  scatter: 8,
  color: [P.ochre, P.paperShade, P.henBrown, P.inkSoft],
};

defineFx(
  'propBreak',
  (ev, fx) => {
    const s = ev.s ?? 1;
    SHARDS.scatter = 8 * s;
    fx.burst('shell', ev.x, ev.y, fx.count(Math.round(5 + s * 3), 3), SHARDS);
    puff(fx, ev.x, ev.y, fx.count(4, 2), s * 1.3);
    fx.decal(ev.x, ev.y, 'shell', { size: 10 * s, color: P.paperShade });
    fx.shake(0.07);
  },
  { max: 10 },
);

// ── 벼락이 옮겨 붙는다 ──
defineFx(
  'chain',
  (ev, fx) => {
    const len = ev.s ?? 60;
    const a = ev.a ?? 0;
    const c = ev.c ?? P.violet;
    fx.bolt(ev.x, ev.y - 10, a, len, c);
    sparks(fx, ev.x + Math.cos(a) * len, ev.y + Math.sin(a) * len - 10, 3, c, 0.7);
  },
  { max: 24, always: true },
);

// ── 닭이 나타난다 ──
const POOF_RING: BurstSpec = { speed: [40, 76], size: [5, 8], life: [0.3, 0.46], squash: 0.6 };

defineFx(
  'spawnPoof',
  (ev, fx, times) => {
    const s = clamp(ev.s ?? 1, 0.5, 6);
    POOF_RING.scatter = 6 * s;
    fx.burst('dust', ev.x, ev.y + 4 * s, fx.count(Math.min(9, 3 + times + Math.round(s)), 2), POOF_RING, DUST);
    if (s >= 2.5) {
      fx.ring(ev.x, ev.y, 30 * s, P.paper, { dry: true, life: 0.36 });
      fx.shake(0.12);
    }
  },
  { merge: 34, max: 20 },
);
