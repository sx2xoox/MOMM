import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { Enemy, PlayerCtx } from '@/sim/types';
import { ar, lead } from '../skills/_lib';

/** 제기차기가 ctx.mem 에 적는 것 */
export interface JegiMem {
  /** 비기: 이 길목에서 다섯째 발마다 얻은 엽전(8닢까지) */
  coins?: number;
}

/** 떨어진 자리에서 다음 닭을 찾는 거리: 34 밖, 200(2단계 260) 안 */
const SKIP = 34;
/** 제기가 닿는 둘레 */
const HEAD = 16;
/** 3단계: 내 곁(110 안)에 떨어지면 받아서 320 안의 닭에게 다시 찬다 */
const CATCH = 110;
const RECATCH = 320;
/** 비기: 길목마다 엽전 8닢까지 · 발마다 느는 피해는 열다섯째 발에서 멈춘다(비기 한도 12 로는 닿지 않지만, 한도가 늘어도 넘지 않게 둔다) */
const COIN_CAP = 8;
const RAMP_CAP = 15;

/** 다음 발. 제기는 떨어질 자리(닭이 0.4초 뒤에 있을 자리)로 날아간다 */
function kick(ctx: PlayerCtx, x: number, y: number, t: Enemy, k: number, lim: number): void {
  const at = lead(t, 0.4);
  ctx.shoot({ proj: 'p.jegi', x, y, angle: Math.atan2(at.y - y, at.x - x), speed: 0, damage: 0, tx: at.x, ty: at.y, args: [k, lim] });
}

/** 엽전을 준다. 비기면 길목마다 8닢까지만 */
function pay(ctx: PlayerCtx, n: number, x: number, y: number): void {
  let give = n;
  if (ctx.awakened) {
    const m = ctx.mem as JegiMem;
    give = Math.min(n, COIN_CAP - (m.coins ?? 0));
    if (give <= 0) return;
    m.coins = (m.coins ?? 0) + give;
  }
  ctx.addCoins(give);
  ctx.fx('pickupCoin', x, y);
}

/** 땅에 닿았다. 3단계면 내 곁에 떨어진 제기를 받아 같은 발로 다시 찬다 */
function drop(ctx: PlayerCtx, x: number, y: number, k: number, lim: number): void {
  const pl = ctx.player;
  if (ctx.level >= 3 && Math.hypot(x - pl.x, y - pl.y) <= CATCH) {
    const t = ctx.nearestEnemy(pl.x, pl.y, RECATCH);
    if (t !== null) {
      kick(ctx, pl.x, pl.y, t, k, lim);
      return;
    }
  }
  ctx.fx('dust', x, y, { s: 0.4 });
}

/**
 * 제기차기의 제기. 0.4초 날아가 떨어지며 닭 머리를 찬다. args = [몇 번째 발 k, 한도].
 * 맞으면 숫자 k 를 띄우고 가까운 다른 닭에게 다음 발이 건너간다(발마다 새 탄이라 손님 화면에도 그대로 보인다).
 * 한도째 발이 맞으면 다 찬 것(엽전), 못 맞으면 땅에 닿은 것이다.
 */
export default defineProjectile({
  id: 'p.jegi',
  look: { shape: 'feather', color: P.celadon, core: P.white, trail: 'dots' },
  radius: 7,
  motion: { kind: 'lob', airtime: 0.4 },
  ghost: true,
  onExpire(p, ctx) {
    const k = p.args[0] ?? 1;
    const lim = p.args[1] ?? 5;
    const lv = ctx.level;
    // 머리 하나만 찬다: 어깨를 붙인 옆 닭(사이 32)까지 닿지 않는 둘레
    const r = ar(ctx, HEAD);
    // 맞은 닭을 떠 둔다: 건너갈 닭이 없으면 방금 맞은 닭에게 다시 찬다
    const struck = ctx.enemiesIn(p.x, p.y, r).slice();
    const n = ctx.hitCircle(p.x, p.y, r, { damage: 5 + 1.5 * (Math.min(k, RAMP_CAP) - 1), element: 'phys', knockback: 40 });
    if (n === 0) {
      drop(ctx, p.x, p.y, k, lim);
      return;
    }
    // 찬 수는 도깨비불 빛: 피해 숫자(청자) · 치명(흰) · 회복(옥) · 머리 위 말(소색)과 갈려야 센 수로 읽힌다
    ctx.fx('text', p.x, p.y - 18, { str: String(k), c: P.wisp });
    const full = lim > 0 && k >= lim;
    // 4단계: 한도째 발(비기면 아홉째 발마다도)은 세게 차서 터진다
    if (lv >= 4 && (full || (ctx.awakened && k % 9 === 0))) {
      const rr = ar(ctx, 64);
      ctx.hitCircle(p.x, p.y, rr, { damage: 18, element: 'phys', knockback: 180 });
      ctx.fx('ring', p.x, p.y, { s: rr, c: P.celadon });
      ctx.fx('dust', p.x, p.y, { s: rr / 50 });
    }
    if (ctx.awakened && k % 5 === 0) pay(ctx, 1, p.x, p.y);
    if (full) {
      pay(ctx, lv >= 5 ? 2 : 1, p.x, p.y);
      ctx.fx('sfx', p.x, p.y, { str: 'pickup_coin' });
      return;
    }
    const reach = lv >= 2 ? 260 : 200;
    let t = ctx.nearestEnemy(p.x, p.y, reach, (e) => Math.hypot(e.x - p.x, e.y - p.y) > SKIP);
    if (t === null) {
      let best = Infinity;
      for (const e of struck) {
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (!e.dead && d < best) {
          best = d;
          t = e;
        }
      }
    }
    if (t === null) {
      drop(ctx, p.x, p.y, k + 1, lim);
      return;
    }
    kick(ctx, p.x, p.y, t, k + 1, lim);
  },
});
