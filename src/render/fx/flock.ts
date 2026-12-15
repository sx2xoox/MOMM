/**
 * 무리의 연출: 대장이 쓰러지고, 다음 서열이 올라서고, 닭이 운다.
 * 울음은 이 게임의 큰 위협이다 — 모으는 것(빨려드는 볕)과 터지는 것(거짓 새벽)이 멀리서도 읽혀야 한다.
 */
import { TAU } from '@/core/math';
import type { Color } from '../look';
import { P } from '../palette';
import type { BurstSpec } from '../particles';
import { clamp, embers, leaderMark, puff, sparks, type Range } from './_kit';
import { defineFx, type FxApi } from './registry';

const STAR: BurstSpec = { size: [20, 24], z: [14, 14], life: [0.2, 0.24] };

// ── 대장이 쓰러진다 ──
defineFx(
  'leaderDown',
  (ev, fx) => {
    const s = clamp(ev.s ?? 1.6, 0.8, 5);
    const mark = fx.mem('leaderDown', leaderMark);
    mark.id = ev.id ?? -1;
    mark.at = fx.time;
    fx.ring(ev.x, ev.y, 66 + 34 * s, P.vermilion, { hard: true, life: 0.34, width: 6 + 2 * s, from: 12 });
    fx.ring(ev.x, ev.y, 104 + 52 * s, P.paper, { dry: true, life: 0.5, width: 3, delay: 0.05 });
    // 표식이 벗겨져 날아간다: 무리가 머리를 잃었다
    fx.crown(ev.x, ev.y, 24 * s, fx.rng.range(-80, 80), fx.rng.range(-40, 10), 290 + 40 * s);
    fx.burst('star', ev.x, ev.y - 10 * s, 1, STAR, P.white);
    sparks(fx, ev.x, ev.y - 10 * s, 14, P.vermilion, 1.5);
    fx.light(ev.x, ev.y, 200 * s, P.persimmon, 0.85, 0.3);
    fx.freeze(0.07);
    fx.shake(0.42);
  },
  { always: true, max: 4 },
);

// ── 다음 서열이 대장이 된다 ──
const PROMOTE_TONES: readonly Color[] = [P.vermilion, P.vermilion, P.persimmon];

defineFx(
  'promote',
  (ev, fx) => {
    const s = clamp(ev.s ?? 1.2, 0.8, 5);
    const id = ev.id ?? -1;
    fx.flare(ev.x, ev.y, 76 * s, P.vermilion, { life: 0.55, width: 12 * s });
    fx.flare(ev.x, ev.y, 54 * s, P.persimmon, { life: 0.4, width: 5 * s, delay: 0.08 });
    fx.ring(ev.x, ev.y, 34 * s, P.vermilion, { hard: true, life: 0.3, width: 4 });
    fx.light(ev.x, ev.y, 120 * s, P.vermilion, 0.6, 0.4);
    // 불티는 새 대장을 따라 오른다
    let acc = 0;
    fx.run(0.5, (_t, dt, f) => {
      const e = f.world.getEnemy(id);
      const x = e ? e.x : ev.x;
      const y = e ? e.y : ev.y;
      acc += dt * 26;
      const n = Math.floor(acc);
      if (n > 0) {
        acc -= n;
        embers(f, x, y - 8 * s, n, PROMOTE_TONES, 0.5, 9 * s);
      }
    });
  },
  { always: true, max: 4 },
);

// ── 울음 ──
interface Crow {
  x: number;
  y: number;
  r: number;
  /** 모인 정도 0..1 */
  p: number;
  live: boolean;
}
const newCrows = (): Map<number, Crow> => new Map<number, Crow>();

const DAWN_TONES: readonly Color[] = [P.dawn, P.dawn, P.persimmon, P.dawnHot];
const moteSpeed: Range = [0, 0];
const moteLife: Range = [0, 0];
const PULL = 2.4;
const MOTE_IN: BurstSpec = { speed: moteSpeed, life: moteLife, angle: 0, spread: 0, drag: -PULL, z: [15, 15], color: DAWN_TONES };

/** 볕 한 줄기가 닭의 부리로 빨려든다: 갈수록 빨라진다 */
function inhale(fx: FxApi, c: Crow): void {
  const th = fx.rng.angle();
  const d = c.r * fx.rng.range(0.35, 0.9);
  const ox = Math.cos(th) * d;
  const oy = Math.sin(th) * d * 0.8;
  const life = fx.rng.range(0.42, 0.66);
  // 속도가 초당 PULL 배로 불어날 때, life 뒤에 부리에 닿는 처음 속도
  const v = (Math.hypot(ox, oy) * PULL) / (Math.exp(PULL * life) - 1);
  moteSpeed[0] = moteSpeed[1] = v;
  moteLife[0] = moteLife[1] = life;
  MOTE_IN.angle = Math.atan2(-oy, -ox);
  // 줄기 셋에 점 하나: 줄기가 방향을 말하고 점이 빛을 남긴다
  fx.burst(fx.rng.chance(0.25) ? 'mote' : 'spark', c.x + ox, c.y + oy, 1, MOTE_IN);
}

defineFx(
  'crowCharge',
  (ev, fx) => {
    const id = ev.id ?? -1;
    const crows = fx.mem('crows', newCrows);
    const old = crows.get(id);
    if (old) old.live = false;
    const c: Crow = { x: ev.x, y: ev.y, r: clamp(ev.s ?? 160, 60, 520), p: 0, live: true };
    crows.set(id, c);
    let acc = 3;
    let breath = 0;
    fx.run(12, (_t, dt, f) => {
      if (!c.live) return false;
      const e = f.world.getEnemy(id);
      if (!e || e.crow <= 0) {
        // 끊겼다는 말도 없이 사라졌다(화면 밖에서 치워진 닭)
        c.live = false;
        crows.delete(id);
        return false;
      }
      c.x = e.x;
      c.y = e.y;
      c.p = e.crow;
      if (!f.onScreen(c.x, c.y, c.r)) return;
      // 다 모일수록 숨이 가빠진다
      breath -= dt;
      if (breath <= 0) {
        breath = 0.62 - 0.3 * c.p;
        f.ring(c.x, c.y - 8, 14, P.dawn, { from: c.r * (0.34 + 0.2 * c.p), life: 0.42, dry: true, width: 2.5 });
      }
      acc += dt * (22 + 44 * c.p) * (f.load > 0.7 ? 0.35 : 1);
      while (acc >= 1) {
        acc -= 1;
        inhale(f, c);
      }
    });
  },
  { always: true, max: 16 },
);

defineFx(
  'crowRelease',
  (ev, fx) => {
    const id = ev.id ?? -1;
    const crows = fx.mem('crows', newCrows);
    const c = crows.get(id);
    if (c) {
      c.live = false;
      crows.delete(id);
    }
    const r = clamp(ev.s ?? 200, 60, 640);
    const x = ev.x;
    const y = ev.y;
    fx.ring(x, y, r, P.dawn, { hard: true, life: 0.42, width: Math.max(6, r * 0.07), from: 14 });
    fx.ring(x, y, r * 1.22, P.dawnHot, { life: 0.52, width: 3, delay: 0.07 });
    // 햇살: 거짓 새벽이 닭에게서 뻗는다
    const rays = fx.settings.reduceFlash ? 6 : 10;
    const turn = fx.rng.angle();
    for (let i = 0; i < rays; i++) {
      const a = turn + (i / rays) * TAU + fx.rng.range(-0.12, 0.12);
      fx.beam(x, y - 10, a, r * fx.rng.range(0.55, 0.9), i & 1 ? P.dawn : P.dawnHot, { width: i & 1 ? 5 : 3, life: 0.24 + 0.08 * fx.rng.next() });
    }
    embers(fx, x, y, fx.count(18, 6), DAWN_TONES, r / 50, r * 0.3);
    fx.flash(P.dawn, 0.42, 0.5);
    fx.light(x, y, r * 1.4, P.dawn, 1, 0.5);
    fx.shake(0.4);
  },
  { always: true, max: 6 },
);

const ASH_FALL: BurstSpec = { speed: [10, 60], up: [20, 90], z: [14, 40], color: [P.ash, P.ashDark, P.paperShade] };

defineFx(
  'crowCut',
  (ev, fx) => {
    const id = ev.id ?? -1;
    const crows = fx.mem('crows', newCrows);
    const c = crows.get(id);
    const x = c ? c.x : ev.x;
    const y = c ? c.y : ev.y;
    const r = clamp((c ? c.r : 160) * (0.24 + 0.14 * (c ? c.p : 0.5)), 34, 120);
    if (c) {
      c.live = false;
      crows.delete(id);
    }
    // 모이던 볕의 고리가 깨져 재로 떨어진다
    const parts = 9;
    const turn = fx.rng.angle();
    for (let i = 0; i < parts; i++) {
      const span = (TAU / parts) * fx.rng.range(0.5, 0.82);
      fx.shard(x, y - 8, r, turn + (i / parts) * TAU, span, P.dawn, P.ashDark, 4.5, fx.rng.range(0.55, 0.9));
    }
    ASH_FALL.scatter = r;
    fx.burst('ash', x, y, fx.count(12, 4), ASH_FALL);
    // 끊은 손의 자국
    fx.slash(x, y - 10, fx.rng.angle(), r * 0.9, P.celadon, { life: 0.16, width: 7 });
    puff(fx, x, y, 2, 1);
    fx.shake(0.14);
  },
  { always: true, max: 8 },
);
