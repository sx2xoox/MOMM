/**
 * 줍는 연출. 치자색만 쓴다.
 * 낟알은 한 판에 수천 번 주우므로 거의 보이지 않을 만큼 조용해야 한다 — 겹치면 하나로 합친다.
 */
import { P } from '../palette';
import type { BurstSpec } from '../particles';
import { clamp, sparks } from './_kit';
import { defineFx } from './registry';

const XP: BurstSpec = { speed: [6, 26], up: [34, 70], z: [8, 20], scatter: 8, life: [0.3, 0.5], size: [1.5, 2.2] };

defineFx('pickupXp', (ev, fx, times) => fx.burst('mote', ev.x, ev.y, Math.min(3, 1 + (times >> 2)), XP, P.gardenia), {
  merge: 46,
  gap: 0.12,
  max: 6,
});

const COIN_STAR: BurstSpec = { size: [8, 10], z: [18, 18] };

defineFx(
  'pickupCoin',
  (ev, fx, times) => {
    fx.burst('star', ev.x, ev.y, 1, COIN_STAR, P.gardeniaLit);
    fx.burst('mote', ev.x, ev.y, Math.min(4, 1 + (times >> 1)), XP, P.gardeniaLit);
  },
  { merge: 46, gap: 0.14, max: 6 },
);

const ITEM: BurstSpec = { speed: [20, 70], up: [40, 110], z: [6, 20], scatter: 10, life: [0.4, 0.7], color: [P.gardenia, P.gardeniaLit] };

defineFx(
  'pickupItem',
  (ev, fx) => {
    fx.ring(ev.x, ev.y, 38, P.gardenia, { life: 0.3, width: 3.5 });
    fx.burst('mote', ev.x, ev.y, 7, ITEM);
    fx.light(ev.x, ev.y, 80, P.gardenia, 0.4, 0.2);
  },
  { max: 6 },
);

const CHEST_BITS: BurstSpec = { speed: [40, 150], up: [120, 280], z: [10, 22], scatter: 10, color: [P.paperAged, P.gardenia, P.paperShade] };

defineFx(
  'chest',
  (ev, fx) => {
    fx.flare(ev.x, ev.y, 80, P.gardenia, { life: 0.5, width: 12 });
    fx.ring(ev.x, ev.y, 64, P.gardeniaLit, { hard: true, life: 0.34, width: 4.5 });
    fx.burst('ash', ev.x, ev.y, 10, CHEST_BITS);
    fx.burst('mote', ev.x, ev.y, 12, ITEM);
    sparks(fx, ev.x, ev.y - 10, 8, P.gardeniaLit, 1);
    fx.light(ev.x, ev.y, 150, P.gardenia, 0.7, 0.35);
    fx.shake(0.14);
  },
  { always: true, max: 4 },
);

// ── 길목의 목표를 이뤘다 ──
defineFx(
  'objective',
  (ev, fx) => {
    const r = clamp(Math.max(fx.world.arena.w, fx.world.arena.h) * 0.2, 220, 420);
    fx.ring(ev.x, ev.y, r, P.moon, { dry: true, life: 0.7, width: 4, from: 24 });
    fx.ring(ev.x, ev.y, r * 0.6, P.celadon, { life: 0.5, width: 5, from: 12 });
    fx.light(ev.x, ev.y, r, P.moon, 0.5, 0.6);
  },
  { always: true, max: 2 },
);
