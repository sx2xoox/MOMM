import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Zone } from '@/sim/types';
import { bossOf, mates } from '../bosses/_kit';
import { LID_AIRTIME, LID_BLAST } from '../projectiles/eb-lid';

/**
 * 뚜껑잡이 — 가마솥(과 첫닭)의 곁닭 (docs/plan/bosses.md 5장 · 12장). 제 몸보다 큰 솥뚜껑을 들고 우두머리 앞에 선다.
 * 우두머리가 b.data[LID.key] 에 적은 자세를 onTick 이 읽는다:
 *  front  θ 를 "우두머리 → 가장 가까운 밤손님" 쪽으로 초당 1.5 rad 씩 돌리고, 우두머리 + 108·(cos θ, sin θ) 에 선다.
 *         뚜껑잡이가 여럿이면 θ 를 조금씩 벌려 나란히 선다.
 *  duck   우두머리 뒤(θ + π)로 솥전을 따라 돌아간다(국자를 휘두를 때).
 *  lag    서 있던 자리 쪽으로 따라가기만 한다(솥이 구르면 못 따라온다).
 *  flung  뚜껑이 들썩였다: 우두머리에게서 튕겨 나 LID.until 까지 stun 동작으로 서 있는다. 그 뒤로는 front.
 *  orbit  θ 를 초당 0.9 rad 씩 돌린다(첫닭의 뚜껑 받기).
 * 쓰러지면 뚜껑이 우두머리 반대쪽 280 으로 날아간다(전조 원 70). 떨어진 자리를 우두머리의 data 에 적고 바닥에 표식을 둔다.
 * 우두머리가 없으면 혼자 밤손님을 쫓는다.
 */

/** 우두머리 data 의 칸과 자세 번호 (숫자만 담는다) */
export const LID = Object.freeze({
  /** 자세: LID_FRONT … */
  key: 'lid',
  /** flung 이 끝나는 때 */
  until: 'lidUntil',
  /** 1 = 뚜껑이 바닥에 있다 */
  off: 'lidOff',
  /** 뚜껑이 떨어진 자리와 때 */
  atX: 'lidAtX',
  atY: 'lidAtY',
  offT: 'lidOffT',
  /** 다음 표식을 깔 때 */
  mark: 'lidMark',
  /** 바닥에 깐 표식 장판의 id: 마지막 것 · 그 앞의 것 (뚜껑을 다시 들면 걷는다) */
  markZ: 'lidMarkZ',
  markZPrev: 'lidMarkZPrev',
});

/** 바닥 뚜껑 표식 장판을 적어 둔다. 이어 깔면 앞의 것과 잠깐 겹치므로 둘까지 쥔다 */
export function noteLidMark(b: Enemy, z: Zone): void {
  const d = b.data;
  if (d[LID.markZ] !== undefined) d[LID.markZPrev] = d[LID.markZ];
  d[LID.markZ] = z.id;
}

/** 뚜껑을 다시 들었다: 바닥에 남은 표식을 걷는다(제 수명까지 두면 주운 뒤에도 몇 초 남는다) */
export function endLidMarks(b: Enemy, ctx: { endZone(z: number): void }): void {
  const d = b.data;
  for (const k of [LID.markZ, LID.markZPrev]) {
    const id = d[k];
    if (id !== undefined) ctx.endZone(id);
    delete d[k];
  }
}

export const LID_FRONT = 0;
export const LID_DUCK = 1;
export const LID_LAG = 2;
export const LID_FLUNG = 3;
export const LID_ORBIT = 4;

/** 우두머리 중심에서 선 자리까지 */
export const LID_REACH = 108;
/** 뚜껑이 날아가는 거리(우두머리에게서) */
export const LID_THROW = 280;
/** 뚜껑에 맞으면 */
export const LID_DAMAGE = 14;
/** 바닥에 놓인 뚜껑 표식 */
export const LID_MARK = Object.freeze({ r: 30, duration: 6 });

const TURN_FRONT = 1.5;
const TURN_ORBIT = 0.9;
/** duck: 솥전을 따라 도는 빠르기(260 / 108) */
const TURN_DUCK = 2.4;
/** 여럿일 때 서로 벌리는 각 */
const SPREAD = 0.55;

function wrap(a: number): number {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
}

/** a 에서 b 쪽으로 최대 step 만큼 */
function turn(a: number, b: number, step: number): number {
  const d = wrap(b - a);
  return Math.abs(d) <= step ? b : a + Math.sign(d) * step;
}

/** 우두머리 둘레에서 가장 가까운 산 밤손님 쪽 각. 없으면 null */
function towardNearest(b: Enemy, ctx: EnemyCtx): number | null {
  let best: number | null = null;
  let bd = Infinity;
  for (const p of ctx.world.players) {
    if (!p.alive || p.downed) continue;
    const d = Math.hypot(p.x - b.x, p.y - b.y);
    if (d < bd) {
      bd = d;
      best = Math.atan2(p.y - b.y, p.x - b.x);
    }
  }
  return best;
}

/** 같은 우두머리를 지키는 뚜껑잡이 가운데 몇 번째인가와 모두 몇인가 */
function rank(e: Enemy, ctx: EnemyCtx): { i: number; n: number } {
  const all = mates(ctx.world, 'ttukkeongjabi').sort((p, q) => p.id - q.id);
  return { i: Math.max(0, all.indexOf(e)), n: all.length };
}

function goTo(e: Enemy, ctx: EnemyCtx, x: number, y: number): void {
  if (Math.hypot(x - e.x, y - e.y) <= 6) {
    ctx.stop(e);
    ctx.setAnim(e, 'idle');
  } else {
    ctx.moveToward(e, x, y, 1);
  }
}

export default defineEnemy({
  id: 'ttukkeongjabi',
  name: { ko: '뚜껑잡이' },
  blurb: { ko: '솥뚜껑을 들고 솥 앞에 선다. 그게 일이다.' },
  lore: [{ ko: '뚜껑이 제 몸보다 크다. 불평은 안 한다.' }, { ko: '쓰러지면 뚜껑이 날아간다. 솥이 주우러 온다.' }],
  tier: 'grunt',
  look: {
    body: 'chick',
    size: 44,
    palette: { body: P.henCream, mark: P.henBrown },
    comb: 'single',
    tail: 'stub',
    eye: 'dot',
    beak: 'short',
    pattern: 'solid',
    // 설계서의 1.8 은 "있는 대로 크게"다. 그림은 1 에서 멈춘다
    extras: [
      { kind: 'lidShield', color: P.henBlack, amount: 1 },
      { kind: 'bandana', color: P.paperAged },
    ],
    gait: 0.9,
  },
  hp: 120,
  speed: 260,
  // 몸이 아니라 뚜껑의 크기다
  radius: 44,
  mass: 40,
  touch: 6,
  xp: 0,
  // 걸음은 onTick 이 정한다. chase 로 두는 까닭: 엔진이 걷는 동안의 동작(walk)을 끊김 없이 돌려 준다
  move: { kind: 'chase' },
  noLeader: true,
  resist: { phys: 0.8 },
  onTick(e, ctx) {
    const b = bossOf(ctx.world);
    if (b === null || b.hp <= 0) return;
    const d = e.data;
    if (d.tk_th === undefined) d.tk_th = Math.atan2(e.y - b.y, e.x - b.x);
    let th = d.tk_th;
    const pose = b.data[LID.key] ?? LID_FRONT;
    const until = b.data[LID.until] ?? 0;
    const dt = ctx.dt;

    if (pose === LID_FLUNG && ctx.time < until) {
      if (d.tk_fl !== until) {
        // 뚜껑이 들썩였다: 솥에서 튕겨 난다
        d.tk_fl = until;
        ctx.impulse(e, e.x - b.x, e.y - b.y, 320);
        ctx.fx('dust', e.x, e.y + 6, { s: 1.2, c: P.ash });
        ctx.fx('sfx', e.x, e.y, { str: 'kk_gaet' });
      }
      ctx.stop(e);
      ctx.setAnim(e, 'stun');
      return;
    }

    if (pose === LID_LAG) {
      goTo(e, ctx, b.x + Math.cos(th) * LID_REACH, b.y + Math.sin(th) * LID_REACH);
      return;
    }
    if (pose === LID_ORBIT) {
      th += TURN_ORBIT * dt;
    } else {
      const face = towardNearest(b, ctx);
      if (face !== null) {
        const { i, n } = rank(e, ctx);
        // 0, +1, −1, +2 … 칸씩 벌린다
        const k = i === 0 ? 0 : (i % 2 === 1 ? 1 : -1) * Math.ceil(i / 2);
        const want = face + (n > 1 ? k * SPREAD : 0);
        th = pose === LID_DUCK ? turn(th, want + Math.PI, TURN_DUCK * dt) : turn(th, want, TURN_FRONT * dt);
      }
    }
    d.tk_th = wrap(th);
    goTo(e, ctx, b.x + Math.cos(th) * LID_REACH, b.y + Math.sin(th) * LID_REACH);
  },
  onDeath(e, ctx) {
    const b = bossOf(ctx.world);
    // 우두머리가 없거나 쓰러지는 중이면 뚜껑도 날지 않는다
    if (b === null || b.hp <= 0) return;
    const w = ctx.world.arena.w / 2 - 80;
    const h = ctx.world.arena.h / 2 - 80;
    let ax = e.x - b.x;
    let ay = e.y - b.y;
    const len = Math.hypot(ax, ay);
    if (len < 1) {
      ax = b.facing;
      ay = 0;
    } else {
      ax /= len;
      ay /= len;
    }
    // 솥에서 멀어지는 쪽으로 280. 싸움터 안으로 당기고, 막힌 자리면 솥 쪽으로 당겨 온다
    let lx = b.x;
    let ly = b.y;
    for (let r = LID_THROW; r >= 120; r -= 40) {
      lx = Math.max(-w, Math.min(w, b.x + ax * r));
      ly = Math.max(-h, Math.min(h, b.y + ay * r));
      if (!ctx.world.blocked(lx, ly, LID_MARK.r)) break;
    }
    const far = Math.hypot(lx - e.x, ly - e.y);
    ctx.shoot(e, { proj: 'eb.lid', x: e.x, y: e.y, angle: Math.atan2(ly - e.y, lx - e.x), speed: Math.max(60, far / LID_AIRTIME), damage: LID_DAMAGE, tx: lx, ty: ly, tell: LID_BLAST });
    const mark = ctx.zone(null, {
      x: lx,
      y: ly,
      shape: { kind: 'circle', r: LID_MARK.r },
      visual: 'slam',
      color: P.henBlack,
      delay: LID_AIRTIME,
      duration: LID_MARK.duration,
      damage: 0,
    });
    noteLidMark(b, mark);
    ctx.fx('sfx', e.x, e.y, { str: 'kk_gaeng' });
    b.data[LID.off] = 1;
    b.data[LID.atX] = lx;
    b.data[LID.atY] = ly;
    b.data[LID.offT] = ctx.time;
    // 표식은 우두머리가 이어 깐다: 첫 장이 꺼지기 조금 전부터
    b.data[LID.mark] = ctx.time + LID_AIRTIME + LID_MARK.duration - 1;
  },
});
