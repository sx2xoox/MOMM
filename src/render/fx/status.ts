/**
 * 상태 이상이 걸리는 순간의 연출. 밤손님이 건 것이므로 기운의 찬 색을 쓴다.
 * 걸린 뒤 이어지는 표시는 닭의 그림 쪽 일이다. 여기는 "방금 걸렸다" 한 번만.
 */
import { ELEMENT_COLOR, P } from '../palette';
import type { BurstSpec } from '../particles';
import { embers, sparks } from './_kit';
import { defineFx, type FxOptions } from './registry';

const OPTS: FxOptions = { merge: 30, gap: 0.16, max: 8 };

defineFx(
  'statusBurn',
  (ev, fx) => {
    embers(fx, ev.x, ev.y - 6, 4, [ELEMENT_COLOR.fire, P.moon], 0.5, 8);
    fx.flare(ev.x, ev.y, 26, ELEMENT_COLOR.fire, { life: 0.3, width: 6 });
  },
  OPTS,
);

const FROST: BurstSpec = { speed: [10, 46], z: [8, 26], up: [10, 50], scatter: 10 };

defineFx('statusFrost', (ev, fx) => fx.burst('snow', ev.x, ev.y, 5, FROST, ELEMENT_COLOR.frost), OPTS);

const ICE: BurstSpec = { speed: [50, 150], up: [60, 170], z: [8, 20], scatter: 8, color: [P.ice, P.moon] };

defineFx(
  'statusFreeze',
  (ev, fx) => {
    fx.ring(ev.x, ev.y - 6, 30, P.ice, { hard: true, life: 0.24, width: 3.5 });
    fx.burst('shell', ev.x, ev.y, 5, ICE);
    fx.decal(ev.x, ev.y, 'frost', { size: 16 });
  },
  OPTS,
);

defineFx(
  'statusShock',
  (ev, fx) => {
    fx.bolt(ev.x - 10, ev.y - 30, 1.2 + fx.rng.range(-0.3, 0.3), 30, ELEMENT_COLOR.shock, { width: 2.4, life: 0.14 });
    sparks(fx, ev.x, ev.y - 10, 3, ELEMENT_COLOR.shock, 0.7);
  },
  OPTS,
);

const BUBBLE: BurstSpec = { speed: [4, 22], up: [24, 56], z: [6, 20], scatter: 10, life: [0.4, 0.7], size: [2, 3.4] };

defineFx('statusPoison', (ev, fx) => fx.burst('mote', ev.x, ev.y, 4, BUBBLE, ELEMENT_COLOR.poison), OPTS);

const CURSE: BurstSpec = { speed: [6, 26], size: [5, 8], life: [0.5, 0.8], z: [10, 22], scatter: 8 };

defineFx(
  'statusCurse',
  (ev, fx) => {
    fx.burst('smoke', ev.x, ev.y, 3, CURSE, ELEMENT_COLOR.shadow);
    fx.ring(ev.x, ev.y - 6, 12, ELEMENT_COLOR.shadow, { from: 34, life: 0.3, width: 2.5, dry: true });
  },
  OPTS,
);
