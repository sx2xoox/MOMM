import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Anim } from '@/render/look';
import type { Enemy } from '@/sim/types';
import { bossOf } from '../bosses/_kit';

/**
 * 똬리 — 계룡의 몸 한 마디 (docs/plan/bosses.md 10장 「고유 규칙 — 똬리」). 스물넷이 머리의 발자취를 따라온다.
 *  마디 k(e.data.tt_k)는 머리에서 길을 따라 76 + 62k 뒤에 선다. 머리가 서면 몸도 선다.
 *  땅에 엎드린 몸이다(나는 닭이 아니다): 그림이 뜨지 않고 그림자 위에 앉는다. 머리가 소품을 비켜 간 길을 그대로 밟으므로
 *  (머리 반지름 40 > 마디 30) 소품에 걸릴 일이 드물고, 걸리면 엔진이 밀어낸다.
 *  알 몸은 폭이 지름(60)과 같게 키워서 62 간격의 마디가 맞닿아 한 몸으로 보인다.
 *  비늘 비: 계룡이 b.data[`gy_sc${k}`] 에 적은 시각 0.5초 전부터 windup, 그 시각에 eb.scale 한 발.
 *  꼬리 채찍: 계룡이 b.data.gy_wk 에 적은 마디가 gy_wAt 까지 windup, 그 뒤 잠깐 attack(채찍 선은 계룡이 깐다).
 *  계룡이 쓰러지는 중이면 엔진이 붙들어 stun 으로 내려앉힌다. 그 밖에 쓰러지면 비늘이 튄다(onDeath 의 fx).
 *
 * 발자취는 이 파일의 고리(400 칸, 8 마다 한 칸)에 둔다. 도우미(_kit)의 자취와 같은 셈이되, 계룡이 처음 똬리를 틀 때
 * 둘레 길을 "이미 돌아온 길"로 깔아 둘 수 있게(seedPath) 따로 뒀다. 그래야 마디가 머리 뒤 길 위에서 돋는다.
 * 계룡의 스크립트가 틱마다 track(b) 를 부른다(스크립트는 방장에서만 돈다).
 */

/** 계룡 ↔ 똬리가 계룡의 b.data 로 주고받는 칸 */
export const GY = Object.freeze({
  /** 비늘 비: 마디 k 가 쏘는 시각은 `${scale}${k}` */
  scale: 'gy_sc',
  /** 0 = 마당 한가운데로 · 1 = 표적을 겨눈다(±0.15 흩음) */
  scaleMode: 'gy_scMode',
  /** 꼬리 채찍: 휘두르는 마디 번호와 그 시각 */
  whipK: 'gy_wk',
  whipAt: 'gy_wAt',
});

/** 똬리의 e.data 칸: 번호 · 마지막으로 쏜 비늘의 시각 · 쏜 때(attack 동작) */
export const TT = Object.freeze({ k: 'tt_k', fired: 'tt_fired', shotT: 'tt_shotT' });

/** 몸: 마디 수 · 머리에서 첫 마디까지 · 마디 사이 */
export const BODY = Object.freeze({ count: 24, lead: 76, gap: 62 });
/** 따라가기: 이보다 멀면 ×3, 그 안에서는 ×1.4 까지(자리에 꼭 맞춰 선다), 이 안이면 선다 */
const FOLLOW = Object.freeze({ far: 120, farMul: 3, nearMul: 1.4, still: 4 });
/** 비늘 */
export const SCALE = Object.freeze({ windup: 0.5, speed: 190, damage: 8, spread: 0.15 });

/** 마디 k 가 머리에서 길을 따라 서는 거리 */
export function segDist(k: number): number {
  return BODY.lead + BODY.gap * k;
}

// ── 발자취 ─────────────────────────────────────────────────────────────────

const PATH_SIZE = 400;
const PATH_GAP = 8;

interface Ring {
  xs: Float64Array;
  ys: Float64Array;
  /** 가장 최근에 적은 칸 */
  head: number;
  /** 적힌 칸 수 */
  n: number;
}

const rings = new WeakMap<Enemy, Ring>();

function fresh(): Ring {
  return { xs: new Float64Array(PATH_SIZE), ys: new Float64Array(PATH_SIZE), head: -1, n: 0 };
}

function push(r: Ring, x: number, y: number): void {
  r.head = (r.head + 1) % PATH_SIZE;
  r.xs[r.head] = x;
  r.ys[r.head] = y;
  if (r.n < PATH_SIZE) r.n++;
}

/** 머리가 8 을 움직일 때마다 자리를 적는다. 틱마다 부른다 */
export function track(b: Enemy): void {
  let r = rings.get(b);
  if (r === undefined) {
    r = fresh();
    rings.set(b, r);
  }
  if (r.n > 0) {
    const lx = r.xs[r.head] ?? b.x;
    const ly = r.ys[r.head] ?? b.y;
    if (Math.hypot(b.x - lx, b.y - ly) < PATH_GAP) return;
  }
  push(r, b.x, b.y);
}

/** 발자취를 pts(오래된 것부터)로 새로 깐다. 머리 자리도 맨 끝에 적는다 */
export function seedPath(b: Enemy, pts: ReadonlyArray<{ x: number; y: number }>): void {
  const r = fresh();
  for (const p of pts) push(r, p.x, p.y);
  push(r, b.x, b.y);
  rings.set(b, r);
}

/** 머리에서 지나온 길을 따라 d 뒤의 점. 길이 d 보다 짧으면 가장 오래된 점, 아직 아무것도 없으면 머리 자리 */
export function pathAt(b: Enemy, d: number): { x: number; y: number } {
  const r = rings.get(b);
  if (r === undefined || r.n === 0) return { x: b.x, y: b.y };
  let px = b.x;
  let py = b.y;
  let left = d;
  for (let k = 0; k < r.n; k++) {
    const i = (r.head - k + PATH_SIZE) % PATH_SIZE;
    const qx = r.xs[i] ?? px;
    const qy = r.ys[i] ?? py;
    const seg = Math.hypot(qx - px, qy - py);
    if (seg >= left && seg > 0) {
      const t = left / seg;
      return { x: px + (qx - px) * t, y: py + (qy - py) * t };
    }
    left -= seg;
    px = qx;
    py = qy;
  }
  return { x: px, y: py };
}

// ── 마디 ───────────────────────────────────────────────────────────────────

export default defineEnemy({
  id: 'ttari',
  name: { ko: '똬리' },
  blurb: { ko: '계룡의 몸 한 마디다. 끊으면 틈이 난다.' },
  lore: [{ ko: '마디마다 비늘이 한 장씩 박혀 있다. 비늘을 쏜다.' }, { ko: '끊긴 마디는 계룡이 다시 조일 때 돋는다.' }],
  tier: 'heavy',
  look: {
    body: 'egg',
    // 폭(0.62 × 크기)이 마디 사이 62 에 맞닿는다
    size: 96,
    palette: { body: P.henRust, mark: P.persimmon },
    pattern: 'laced',
    gait: 0,
  },
  hp: 60,
  speed: 360,
  radius: 30,
  mass: 1000000,
  touch: 12,
  xp: 0,
  move: { kind: 'static' },
  noLeader: true,
  immune: ['stun', 'slow', 'freeze'],
  quietDeath: true,
  onTick(e, ctx) {
    const b = bossOf(ctx.world);
    const k = e.data[TT.k];
    if (b === null || b.defId !== 'gyeryong' || k === undefined) {
      ctx.stop(e);
      return;
    }
    if (b.hp <= 0) {
      ctx.stop(e);
      ctx.setAnim(e, 'stun');
      return;
    }
    // 제 자리로: 머리에서 길을 따라 76 + 62k 뒤
    const p = pathAt(b, segDist(k));
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    if (d <= FOLLOW.still) ctx.stop(e);
    else {
      const step = Math.max(1, e.def.speed * ctx.dt);
      ctx.moveToward(e, p.x, p.y, d > FOLLOW.far ? FOLLOW.farMul : Math.min(FOLLOW.nearMul, d / step));
    }
    const bd = b.data;
    const ed = e.data;
    const now = ctx.time;
    let anim: Anim | null = null;
    // 꼬리 채찍
    const wAt = bd[GY.whipAt];
    if (bd[GY.whipK] === k && wAt !== undefined && now < wAt + 0.3) anim = now < wAt ? 'windup' : 'attack';
    // 비늘 비
    const at = bd[`${GY.scale}${k}`];
    if (at !== undefined && (ed[TT.fired] ?? -1) < at) {
      if (now >= at - 1e-6) {
        ed[TT.fired] = at;
        ed[TT.shotT] = now;
        const t = ctx.target(e);
        const a =
          bd[GY.scaleMode] === 1 && t !== null
            ? Math.atan2(t.y - e.y, t.x - e.x) + ctx.rng.range(-SCALE.spread, SCALE.spread)
            : Math.atan2(-e.y, -e.x);
        ctx.shoot(e, { proj: 'eb.scale', angle: a, speed: SCALE.speed, damage: SCALE.damage });
      } else if (now >= at - SCALE.windup) anim = 'windup';
    }
    const shot = ed[TT.shotT];
    if (anim === null && shot !== undefined && now - shot < 0.25) anim = 'attack';
    // 몸 마디는 걷지 않는다: 미끄러지듯 따라온다(엔진의 걸음 동작은 onTick 이 몰기 전에 정해져 늘 idle 이 된다)
    ctx.setAnim(e, anim ?? 'idle');
  },
  onDeath(e, ctx) {
    const b = bossOf(ctx.world);
    if (b === null || b.hp <= 0) return;
    ctx.fx('dust', e.x, e.y, { s: 1.2 });
    ctx.fx('feathers', e.x, e.y, { n: 8, c: P.henRust });
    ctx.fx('sfx', e.x, e.y, { str: 'buk_tak' });
  },
});
