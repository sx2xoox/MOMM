/**
 * 밤손님의 연출. 찬 색만 쓴다.
 * 맞았을 때 화면을 붉게 물들이지 않는다 — 붉은색은 닭의 색이다. 대신 화면 가장자리가 종이처럼 뜯긴다.
 */
import type { Color } from '../look';
import type { FloatTextOpts } from '../numbers';
import { P } from '../palette';
import type { BurstSpec } from '../particles';
import { clamp, DUST, puff, sparks, splat, type Range } from './_kit';
import { defineFx, type FxApi } from './registry';

/** 이 기기의 밤손님에게 난 일인가 (자리 번호가 없으면 그렇다고 본다) */
function isLocal(fx: FxApi, slot: number | undefined): boolean {
  if (slot === undefined) return true;
  const p = fx.world.getPlayer(slot);
  return !p || p.local;
}

// ── 구르기 ──
const DASH_DUST: BurstSpec = { speed: [30, 90], size: [4, 7], life: [0.24, 0.4], angle: 0, spread: 1.2, scatter: 5 };
const DASH_STREAK: BurstSpec = { speed: [60, 150], angle: 0, spread: 0.5, z: [6, 16], scatter: 7 };

defineFx(
  'dash',
  (ev, fx) => {
    const back = (ev.a ?? 0) + Math.PI;
    DASH_DUST.angle = back;
    DASH_STREAK.angle = back;
    fx.burst('dust', ev.x, ev.y + 6, 4, DASH_DUST, DUST);
    fx.burst('spark', ev.x, ev.y, 4, DASH_STREAK, P.celadon);
  },
  { max: 8 },
);

defineFx('dashEnd', (ev, fx) => puff(fx, ev.x, ev.y + 6, 2, 0.7), { max: 8 });

// ── 맞았다 ──
const HURT_STAR: BurstSpec = { size: [15, 18], z: [16, 16] };
const HURT_BITS: BurstSpec = { speed: [40, 130], up: [60, 160], z: [10, 20], angle: 0, spread: 1.6, color: [P.paper, P.paperLit, P.celadon] };

defineFx(
  'hurt',
  (ev, fx) => {
    const n = ev.n ?? 0;
    if (n > 0) fx.number(ev.x, ev.y - 26, n, 'hurt', 9000 + (ev.id ?? 0));
    fx.burst('star', ev.x, ev.y, 1, HURT_STAR, P.white);
    // 맞은 반대쪽으로 종이 부스러기가 튄다
    HURT_BITS.angle = ev.a ?? 0;
    fx.burst('ash', ev.x, ev.y, 4, HURT_BITS);
    if (!isLocal(fx, ev.id)) return;
    const k = clamp(0.4 + n / 36, 0.4, 1);
    // 때린 쪽의 가장자리가 가장 깊이 뜯긴다 (a = 때린 쪽에서 나를 향한 방향)
    fx.edge(k, 0.26 + 0.14 * k, ev.a === undefined ? undefined : ev.a + Math.PI, P.white);
    fx.shake(0.22 + 0.3 * k);
  },
  { always: true, max: 8 },
);

// ── 회복 ──
const riseUp: Range = [30, 70];
const RISE: BurstSpec = { speed: [4, 22], up: riseUp, z: [2, 24], scatter: 12, life: [0.5, 0.85] };

function rise(fx: FxApi, x: number, y: number, n: number, color: Color | readonly Color[], scatter = 12): void {
  RISE.scatter = scatter;
  RISE.color = color;
  fx.burst('mote', x, y, n, RISE);
}

defineFx(
  'heal',
  (ev, fx) => {
    if ((ev.n ?? 0) >= 1) fx.number(ev.x, ev.y - 26, ev.n ?? 0, 'heal', 9100 + (ev.id ?? 0));
    rise(fx, ev.x, ev.y, 5, P.jade);
  },
  { merge: 40, gap: 0.3, max: 8 },
);

// ── 보호막이 깨진다 ──
const ICE_SHARDS: BurstSpec = { speed: [80, 220], up: [60, 200], z: [10, 24], scatter: 10, color: [P.ice, P.moon, P.celadon] };

defineFx(
  'shieldBreak',
  (ev, fx) => {
    fx.ring(ev.x, ev.y - 8, 46, P.ice, { hard: true, life: 0.26, width: 4 });
    fx.burst('shell', ev.x, ev.y, 9, ICE_SHARDS);
    sparks(fx, ev.x, ev.y - 10, 6, P.ice, 0.9);
    fx.light(ev.x, ev.y, 90, P.ice, 0.5, 0.18);
    if (isLocal(fx, ev.id)) fx.shake(0.18);
  },
  { always: true, max: 4 },
);

// ── 쓰러지고, 일어난다 ──
defineFx(
  'downed',
  (ev, fx) => {
    fx.ring(ev.x, ev.y, 78, P.paper, { dry: true, life: 0.5, width: 4 });
    fx.ring(ev.x, ev.y, 40, P.celadon, { hard: true, life: 0.3, width: 4 });
    puff(fx, ev.x, ev.y + 4, 6, 1.6);
    splat(fx, ev.x, ev.y, 20, 6);
    if (isLocal(fx, ev.id)) {
      fx.edge(1, 0.6);
      fx.freeze(0.09);
    }
    fx.shake(0.5);
  },
  { always: true, max: 4 },
);

defineFx(
  'revive',
  (ev, fx) => {
    fx.flare(ev.x, ev.y, 84, P.jade, { life: 0.5, width: 10 });
    fx.ring(ev.x, ev.y, 60, P.celadon, { life: 0.4, width: 4 });
    rise(fx, ev.x, ev.y, 12, [P.jade, P.celadon], 18);
    fx.light(ev.x, ev.y, 130, P.jade, 0.6, 0.4);
  },
  { always: true, max: 4 },
);

// ── 단계가 오른다 ──
defineFx(
  'levelUp',
  (ev, fx) => {
    fx.ring(ev.x, ev.y, 92, P.celadon, { life: 0.42, width: 5, from: 16 });
    fx.ring(ev.x, ev.y, 130, P.moon, { dry: true, life: 0.55, width: 2.5, delay: 0.06 });
    fx.flare(ev.x, ev.y, 70, P.celadon, { life: 0.42, width: 7 });
    rise(fx, ev.x, ev.y, 10, [P.celadon, P.moon], 20);
    fx.light(ev.x, ev.y, 170, P.celadon, 0.55, 0.35);
  },
  { always: true, max: 4 },
);

// ── 머리 위의 짧은 글 ──
/** 글 크기 배율(s)의 한계: 작아도 읽히고, 커도 화면을 덮지 않게 */
export const TEXT_SCALE: readonly [number, number] = [0.6, 2.2];
const TEXT_SIZE = 15;
const textOpts: FloatTextOpts = {};

/** s = 글 크기 배율(기본 1, 0.6~2.2), c = 색, id = 따라다닐 밤손님의 자리 */
defineFx(
  'text',
  (ev, fx) => {
    if (!ev.str) return;
    textOpts.size = ev.s === undefined ? undefined : TEXT_SIZE * clamp(ev.s, TEXT_SCALE[0], TEXT_SCALE[1]);
    textOpts.color = ev.c;
    textOpts.follow = ev.id;
    fx.text(ev.x, ev.y, ev.str, textOpts);
  },
  { always: true, max: 8 },
);
