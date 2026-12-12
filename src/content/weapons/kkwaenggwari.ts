import { angleDiff } from '@/core/math';
import { P } from '@/render/palette';
import { defineWeapon } from '@/sim/registry';
import type { Enemy, PlayerCtx } from '@/sim/types';
import { alive, crowing, due, later, shotMul } from './_lib';

/** 첫 닭: 겨눈 쪽 ±0.6 rad, 300(사거리 스탯) 안. 없으면 둘레 160 */
const AIM_ARC = 0.6;
const AIM_REACH = 300;
const NEAR = 160;
/** 2단계: 이 안에 우는 닭이 있으면 그 닭부터 */
const CROW_REACH = 420;
const CROW_MUL = 1.5;
/** 건너뛰는 거리 · 걸음 사이 · 걸음마다 줄어드는 배율 */
const LEAP = 170;
const STEP = 0.06;
const FALLOFF = 0.85;
/** 4단계: 건너뛸 닭이 없을 때 남은 걸음 하나에 기본 피해의 이만큼 */
const LEFTOVER = 0.12;
/** 5단계: 둘째 갈래는 피해 60% 로 시작한다 */
const FORK = 0.6;
/** 각성: 표가 남는 시간 · 한 채에 벼락을 내는 닭의 수 · 그 피해(기본의 40%) */
const ROD_TIME = 2;
const ROD_MAX = 5;
const ROD_MUL = 0.4;

interface Mem {
  /** 각성: 닭 id → 표가 사라지는 시각 */
  rod?: Record<number, number>;
}

/** 한 채의 벼락. 맞은 닭 목록은 갈래끼리 같이 쓴다 */
interface Strike {
  hit: Set<number>;
  /** 첫 걸음의 기본 피해(다발 배율 포함) */
  base: number;
}

const crowMul = (ctx: PlayerCtx, e: Enemy): number => (ctx.level >= 2 && crowing(e) ? CROW_MUL : 1);

function tag(ctx: PlayerCtx, e: Enemy): void {
  if (!ctx.awakened) return;
  ((ctx.mem as Mem).rod ??= {})[e.id] = ctx.time + ROD_TIME;
}

function chainFx(ctx: PlayerCtx, x: number, y: number, e: Enemy): void {
  const dx = e.x - x;
  const dy = e.y - y;
  ctx.fx('chain', x, y, { a: Math.atan2(dy, dx), s: Math.hypot(dx, dy), c: P.violet });
}

/** 꽹과리를 칠 때 벼락을 받을 첫 닭 */
function first(ctx: PlayerCtx, angle: number): Enemy | null {
  const pl = ctx.player;
  if (ctx.level >= 2) {
    const c = ctx.nearestEnemy(pl.x, pl.y, CROW_REACH, crowing);
    if (c !== null) return c;
  }
  const aimed = ctx.nearestEnemy(pl.x, pl.y, AIM_REACH * ctx.stat('range'), (e) => Math.abs(angleDiff(angle, Math.atan2(e.y - pl.y, e.x - pl.x))) <= AIM_ARC);
  return aimed ?? ctx.nearestEnemy(pl.x, pl.y, NEAR);
}

/** (x, y) 에서 170 안, 이번 채에 아직 안 맞은 닭 가운데 가까운 것부터 n 마리. 2단계부터는 우는 닭이 먼저다 */
function nextOf(ctx: PlayerCtx, x: number, y: number, hit: Set<number>, n: number): Enemy[] {
  const crowFirst = ctx.level >= 2;
  const key = (e: Enemy): number => Math.hypot(e.x - x, e.y - y) - (crowFirst && crowing(e) ? 1e6 : 0);
  return ctx
    .enemiesIn(x, y, LEAP)
    .filter((e) => !e.dead && !hit.has(e.id))
    .sort((a, b) => key(a) - key(b))
    .slice(0, n);
}

/**
 * 벼락 한 걸음: e 를 치고, 걸음이 남았으면 0.06초 뒤 다음 닭으로 건너뛴다.
 * left = 남은 건너뛰기 수, fork = 이 걸음 다음에 두 갈래로 갈라지는가(5단계, 첫 닭에서 한 번).
 */
function strike(ctx: PlayerCtx, s: Strike, fromX: number, fromY: number, e: Enemy, damage: number, left: number, fork: boolean): void {
  s.hit.add(e.id);
  chainFx(ctx, fromX, fromY, e);
  ctx.hit(e, { damage: damage * crowMul(ctx, e), element: 'shock', knockback: 20 });
  tag(ctx, e);
  if (left <= 0) return;
  const id = e.id;
  let x = e.x;
  let y = e.y;
  later(ctx, STEP, (c) => {
    const at = alive(c, id);
    if (at !== null) {
      x = at.x;
      y = at.y;
    }
    const next = nextOf(c, x, y, s.hit, fork ? 2 : 1);
    if (next.length === 0) {
      // 4단계: 건너뛸 닭이 없으면 남은 걸음을 묶어 그 닭을 다시 친다
      if (c.level >= 4 && at !== null) {
        c.hit(at, { damage: s.base * LEFTOVER * left * crowMul(c, at), element: 'shock', noProc: true });
        c.fx('spark', at.x, at.y, { n: 4 + left, c: P.violet });
      }
      return;
    }
    const d = damage * FALLOFF;
    strike(c, s, x, y, next[0]!, d, left - 1, false);
    const twin = next[1];
    if (twin !== undefined) strike(c, s, x, y, twin, d * FORK, left - 1, false);
  });
}

/** 각성: 표가 남은 닭(다섯까지, 이번 첫 닭은 빼고)마다 가까운 닭에게 벼락을 낸다. 둘레에 닭이 없으면 제 몸에 친다 */
function rods(ctx: PlayerCtx, skip: number, damage: number): void {
  const rod = (ctx.mem as Mem).rod;
  if (rod === undefined) return;
  let n = 0;
  for (const key of Object.keys(rod)) {
    const id = Number(key);
    const e = (rod[id] ?? 0) > ctx.time ? alive(ctx, id) : null;
    if (e === null) {
      delete rod[id];
      continue;
    }
    if (id === skip || n >= ROD_MAX) continue;
    n++;
    const o = ctx.nearestEnemy(e.x, e.y, LEAP, (x) => x !== e) ?? e;
    if (o !== e) chainFx(ctx, e.x, e.y, o);
    else ctx.fx('spark', e.x, e.y, { n: 4, c: P.violet });
    ctx.hit(o, { damage, element: 'shock', noProc: true });
    rod[o.id] = ctx.time + ROD_TIME;
  }
}

/**
 * 꽹과리. 탄이 없다. 칠 때마다 겨눈 쪽의 가까운 닭에서 벼락이 일어 170 안의 닭으로 건너뛴다(걸음마다 0.06초, 피해 85%).
 * 겨누지 않아도 건너뛰니, 닭이 모여 있을수록 한 채가 세다.
 * 2단계 우는 닭부터 · 3단계 두 번 더 건너뛴다 · 4단계 건너뛸 닭이 없으면 그 닭을 다시 친다 · 5단계 첫 닭에서 두 갈래.
 * 각성(날벼락): 벼락 맞은 닭에 2초 동안 표가 남고, 채를 칠 때마다 표가 남은 닭이 저마다 벼락을 낸다.
 * 다발 스탯은 피해로 받는다(덤 발 하나에 +15%). 혼자 있는 닭에게 1초에 20.8 → 20.8(우는 닭 31.2) → 24.0 → 38.4 → 46.1.
 */
export default defineWeapon({
  id: 'kkwaenggwari',
  name: { ko: '꽹과리' },
  desc: { ko: '칠 때마다 벼락이 닭 사이를 건너뛴다.' },
  detail: [{ ko: '첫 닭에 피해 13 · 셋을 더 건너뛴다' }, { ko: '건너뛸 때마다 피해 85%' }, { ko: '1초에 1.6번 · 겨눈 쪽 300 안' }],
  element: 'shock',
  icon: { motif: 'kkwaenggwari' },
  held: 'kkwaenggwari',
  rate: 1.6,
  levels: [
    { desc: { ko: '우는 닭이 있으면 그 닭부터 친다.' } },
    { desc: { ko: '두 번 더 건너뛴다.' } },
    { desc: { ko: '건너뛸 닭이 없으면 그 닭을 다시 친다.' } },
    { desc: { ko: '첫 닭에서 벼락이 두 갈래로 갈라진다.' } },
  ],
  awaken: {
    requires: 'nalbyeorak',
    name: { ko: '상쇠' },
    desc: { ko: '벼락 맞은 닭마다 다음 채에 벼락을 낸다.' },
  },
  unlock: 'ach.nuntteugi',
  update(ctx) {
    due(ctx);
  },
  fire(ctx, ev) {
    const lv = ctx.level;
    const base = (lv >= 5 ? 18 : lv >= 3 ? 15 : 13) * shotMul(ctx);
    const head = first(ctx, ev.angle);
    if (ctx.awakened) rods(ctx, head !== null ? head.id : -1, base * ROD_MUL);
    if (head === null) {
      // 헛친다
      ctx.fx('spark', ev.x, ev.y, { n: 3, c: P.violet });
      return;
    }
    strike(ctx, { hit: new Set(), base }, ev.x, ev.y, head, base, lv >= 3 ? 5 : 3, lv >= 5);
  },
});
