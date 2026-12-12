/**
 * 콘텐츠가 직접 부르는 기본 꼴. ctx.fx('ring', x, y, { s: 80, c: P.vermilion }) 처럼 쓴다.
 *
 *   n = 개수 · s = 크기(고리·호·광선은 월드 단위 길이, 나머지는 배율) · a = 방향 · c = 색
 *   방향(a)을 받는 것: feathers · dust · spark · ember · slash · beam (생략하면 사방)
 *
 * 색을 주지 않으면 밤손님 쪽(찬 색)으로 그린다. 닭의 공격에서 부를 때는 더운 색을 넘긴다.
 */
import { P } from '../palette';
import type { BurstSpec } from '../particles';
import { clamp, DUST, embers, feathers, puff, sparks, splat, type Range } from './_kit';
import { defineFx } from './registry';

defineFx('shake', (ev, fx) => fx.shake(clamp(ev.s ?? 0.3, 0, 1)), { always: true, max: 4 });

defineFx('flash', (ev, fx) => fx.flash(ev.c ?? P.white, clamp(ev.s ?? 0.4, 0, 1)), { always: true, max: 2 });

/** 소리만 내는 일. 그릴 것이 없다(소리 쪽이 같은 배열에서 읽는다) */
defineFx('sfx', () => {}, { always: true, max: 64 });

defineFx(
  'feathers',
  (ev, fx) => feathers(fx, ev.x, ev.y, fx.count(clamp(Math.round(ev.n ?? 6), 1, 40), 2), ev.c ?? P.henWhite, ev.s ?? 1, 1, ev.a),
  { max: 16 },
);

const SHELL_ALL: BurstSpec = { speed: [50, 180], up: [90, 230], z: [4, 16], scatter: 6 };

defineFx(
  'shell',
  (ev, fx) => {
    const c = ev.c ?? P.bone;
    fx.burst('shell', ev.x, ev.y, fx.count(clamp(Math.round(ev.n ?? 6), 1, 24), 2), SHELL_ALL, c);
    fx.decal(ev.x, ev.y, 'shell', { size: 9 * (ev.s ?? 1), color: c });
  },
  { max: 16 },
);

const DUST_DIR: BurstSpec = { speed: [30, 100], size: [4.5, 8], life: [0.26, 0.46], angle: 0, spread: 1.1, scatter: 5 };

defineFx(
  'dust',
  (ev, fx) => {
    const s = ev.s ?? 1;
    const n = fx.count(clamp(Math.round(ev.n ?? 2 + s * 2), 1, 14), 1);
    if (ev.a === undefined) {
      puff(fx, ev.x, ev.y, n, s, ev.c);
    } else {
      DUST_DIR.angle = ev.a;
      fx.burst('dust', ev.x, ev.y, n, DUST_DIR, ev.c ?? DUST);
    }
  },
  { merge: 22, max: 16 },
);

defineFx(
  'ring',
  (ev, fx) => {
    const r = ev.s ?? 48;
    fx.ring(ev.x, ev.y, r, ev.c ?? P.celadon, { hard: r >= 90, life: clamp(0.22 + r / 900, 0.24, 0.6) });
  },
  { max: 16, always: true },
);

defineFx('slash', (ev, fx) => fx.slash(ev.x, ev.y, ev.a ?? 0, ev.s ?? 44, ev.c ?? P.celadon), { max: 24 });

defineFx(
  'beam',
  (ev, fx) => {
    const c = ev.c ?? P.wisp;
    fx.beam(ev.x, ev.y, ev.a ?? 0, ev.s ?? 320, c, ev.n === undefined ? undefined : { width: ev.n });
    fx.light(ev.x, ev.y, 80, c, 0.4, 0.14);
  },
  { max: 16, always: true },
);

defineFx(
  'spark',
  (ev, fx) => sparks(fx, ev.x, ev.y, fx.count(clamp(Math.round(ev.n ?? 5), 1, 24), 1), ev.c ?? P.celadon, ev.s ?? 1, ev.a),
  { max: 24 },
);

defineFx('ink', (ev, fx) => splat(fx, ev.x, ev.y, 12 * (ev.s ?? 1), clamp(Math.round(ev.n ?? 4), 0, 16), ev.c ?? P.ink), { max: 12 });

defineFx(
  'ember',
  (ev, fx) => embers(fx, ev.x, ev.y, fx.count(clamp(Math.round(ev.n ?? 6), 1, 30), 1), ev.c ?? P.wisp, ev.s ?? 1, 8 * (ev.s ?? 1), ev.a),
  { max: 16 },
);

const fallSize: Range = [0, 0];
const SNOW: BurstSpec = { speed: [4, 30], up: [-30, 0], z: [40, 130], life: [1, 1.8] };
const LEAF: BurstSpec = { speed: [8, 60], up: [-20, 40], z: [30, 120], size: fallSize };

defineFx(
  'snow',
  (ev, fx) => {
    SNOW.scatter = 60 * (ev.s ?? 1);
    fx.burst('snow', ev.x, ev.y, fx.count(clamp(Math.round(ev.n ?? 8), 1, 40), 2), SNOW, ev.c ?? P.ice);
  },
  { max: 12 },
);

defineFx(
  'leaf',
  (ev, fx) => {
    const s = ev.s ?? 1;
    LEAF.scatter = 50 * s;
    fallSize[0] = 7 * s;
    fallSize[1] = 11 * s;
    fx.burst('leaf', ev.x, ev.y, fx.count(clamp(Math.round(ev.n ?? 6), 1, 30), 2), LEAF, ev.c ?? P.ochre);
  },
  { max: 12 },
);
