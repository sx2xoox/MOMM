import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { Enemy, PlayerCtx, StatusApply } from '@/sim/types';
import { alive, ar, biggest, clamp, densest, due, flockMates, later, massOf, soon } from './_lib';

interface Mem {
  /** 3단계: 내리 이긴 판 */
  wins?: number;
  /** 비기: 다음 되치기를 할 수 있는 때 */
  rcd?: number;
}

/** 잡을 닭을 찾는 거리 · 되치기의 거리 */
const GRAB = 150;
const COUNTER = 90;
/** 잡고 메치기까지 · 메치고 떨어지기까지 · 5단계 둘째 판까지 */
const HOLD_T = 0.35;
const FLY_T = 0.45;
const SECOND_T = 0.5;
/** 떨어뜨릴 곳: 닭 떼(밤손님 둘레 320 안, 제 둘레 70 에 닭이 가장 많은 닭) · 없으면 겨눈 쪽 220 */
const AIM_FAR = 220;
const MIN_THROW = 120;
const MAX_THROW = 260;
/** 넉백은 초당 e⁻⁸ 로 준다: 거리 × 8 × 무게의 힘이면 그 거리만큼 간다 */
const KNOCK_DECAY = 8;
const WIN_AT = 3;
const BULL_COINS = 4;
const HOLD: StatusApply = { id: 'stun', power: 1, duration: 0.9 };
const DOWN: StatusApply = { id: 'stun', power: 1, duration: 0.8 };
const LIFT_HEAVY: StatusApply[] = [{ id: 'stun', power: 1, duration: 0.5 }];
const DAZE: StatusApply = { id: 'stun', power: 1, duration: 1 };

/** 들 수 없는 닭: 정예와 우두머리 */
const heavy = (e: Enemy): boolean => e.boss !== null || e.elite || e.def.tier === 'elite';

/**
 * 떨어졌다: 그 자리 둘레 70 에 피해 8 + 던진 닭 최대 체력의 12%(50 까지), 던진 닭은 0.8초 넘어진다.
 * 3단계: 떨어짐으로 하나라도 쓰러지면 이긴 판. 세 판을 내리 이기면 엽전 4(황소).
 */
function fall(ctx: PlayerCtx, id: number, ex: number, ey: number, maxHp: number): void {
  const t = alive(ctx, id);
  const x = t !== null ? t.x : ex;
  const y = t !== null ? t.y : ey;
  const r = ar(ctx, 70);
  const inside = ctx.level >= 3 ? ctx.enemiesIn(x, y, r).slice() : [];
  ctx.hitCircle(x, y, r, { damage: 8 + Math.min(50, 0.12 * maxHp), element: 'phys', knockback: 160 });
  if (t !== null && !t.dead) ctx.applyStatus(t, DOWN);
  ctx.fx('dust', x, y, { s: r / 40 });
  ctx.fx('ring', x, y, { s: r, c: P.celadon });
  ctx.fx('shake', x, y, { s: 0.3 });
  ctx.fx('sfx', x, y, { str: 'hit_hard' });
  if (ctx.level < 3) return;
  const m = ctx.mem as Mem;
  if (!inside.some((e) => e.dead)) {
    m.wins = 0;
    return;
  }
  m.wins = (m.wins ?? 0) + 1;
  if (m.wins < WIN_AT) return;
  m.wins = 0;
  ctx.addCoins(BULL_COINS);
  ctx.say({ ko: '황소.' });
  ctx.fx('pickupCoin', x, y);
}

/** 메친다: 닭 떼 쪽(없으면 겨눈 쪽)으로 120~260 날린다. 2단계는 날아가는 길을, 4단계는 대장닭이면 그 무리를 친다 */
function toss(ctx: PlayerCtx, id: number): void {
  const t = alive(ctx, id);
  if (t === null) return;
  const pl = ctx.player;
  const d = densest(ctx, 320, 70, (e) => e.id === id);
  let dx = d !== null ? d.x - t.x : Math.cos(pl.aim) * AIM_FAR;
  let dy = d !== null ? d.y - t.y : Math.sin(pl.aim) * AIM_FAR;
  let len = Math.hypot(dx, dy);
  if (len < 1e-3) {
    dx = Math.cos(pl.aim);
    dy = Math.sin(pl.aim);
    len = 1;
  }
  const ux = dx / len;
  const uy = dy / len;
  const dist = clamp(len, MIN_THROW, MAX_THROW);
  const a = Math.atan2(uy, ux);
  const sx = t.x;
  const sy = t.y;
  const maxHp = t.maxHp;
  const leader = t.leader;
  const flockId = t.flockId;
  ctx.knock(t, ux, uy, dist * KNOCK_DECAY * massOf(t));
  ctx.fx('slash', sx, sy, { a, s: 30, c: P.celadon });
  ctx.fx('sfx', sx, sy, { str: 'swish' });
  if (ctx.level >= 2) ctx.hitLine(sx, sy, a, dist, 40, { damage: 8, element: 'phys', knockback: 100 });
  if (ctx.level >= 4 && leader) {
    // 대장닭을 메쳤다: 둘레 260 의 무리가 1초 넋을 놓는다
    for (const e of flockMates(ctx, flockId, sx, sy, 260)) if (e.id !== id) ctx.applyStatus(e, DAZE);
    ctx.fx('ring', sx, sy, { s: 260, c: P.white });
  }
  later(ctx, FLY_T, (c) => fall(c, id, sx + ux * dist, sy + uy * dist, maxHp));
}

/** 샅바를 잡는다: 0.9초 기절시키고 delay 뒤 메친다(0 이면 다음 update 에서. 되치기는 맞는 훅 안이라 거기서 치면 패의 onHit 이 돌지 않는다) */
function grab(ctx: PlayerCtx, t: Enemy, delay: number): void {
  const id = t.id;
  ctx.applyStatus(t, HOLD);
  ctx.fx('dust', t.x, t.y, { s: 0.5 });
  later(ctx, delay, (c) => toss(c, id));
}

/** 곁(150 안)에서 들 수 있는 가장 큰 닭. skip 은 뺄 닭의 id */
function pick(ctx: PlayerCtx, skip = -1): Enemy | null {
  const pl = ctx.player;
  return biggest(ctx, pl.x, pl.y, GRAB, (e) => !heavy(e) && e.id !== skip && Math.hypot(e.x - pl.x, e.y - pl.y) <= GRAB);
}

/**
 * 씨름. 곁의 가장 큰 닭을 샅바째 잡아 닭 떼 쪽으로 메친다. 떨어진 자리가 던진 닭의 체력만큼 아프다.
 * 정예와 우두머리는 못 들어서 들배지기로 그 자리에 넘어뜨리기만 한다.
 */
export default defineSkill({
  id: 'ssireum',
  name: { ko: '씨름' },
  desc: { ko: '곁의 가장 큰 닭을 잡아 닭 떼에 메친다.' },
  detail: [
    { ko: '떨어진 자리 둘레 70에 피해 8' },
    { ko: '던진 닭 체력의 12%만큼 더 아프다' },
    { ko: '우두머리는 못 든다 · 재사용 8초' },
  ],
  element: 'phys',
  suit: 'luck',
  icon: { motif: 'ssireum', tint: P.gardenia },
  cooldown: 8,
  unlock: 'ach.bujeok',
  levels: [
    { desc: { ko: '던진 닭이 날아가는 길의 닭도 친다.' } },
    { desc: { ko: '세 판을 내리 이기면 황소 값으로 엽전을 받는다.' } },
    { desc: { ko: '대장닭을 메치면 무리가 넋을 놓는다.' } },
    { desc: { ko: '한 판에 둘을 메친다. 큰 닭부터.' } },
  ],
  awaken: {
    requires: 'pungbibaksan',
    name: { ko: '되치기' },
    desc: { ko: '맞으면 때린 닭을 그 자리에서 메친다.' },
  },
  cast(ctx) {
    const t = pick(ctx);
    if (t === null) {
      // 들배지기: 정예나 우두머리는 들지 못하고 그 자리에 넘어뜨린다
      const pl = ctx.player;
      const big = ctx.nearestEnemy(pl.x, pl.y, GRAB, heavy);
      if (big !== null) {
        ctx.hit(big, { damage: 16, element: 'phys', status: LIFT_HEAVY });
        ctx.fx('dust', big.x, big.y, { s: 0.8 });
        ctx.fx('sfx', big.x, big.y, { str: 'hit_hard' });
        return;
      }
      soon(ctx, 0.5);
      return;
    }
    const first = t.id;
    grab(ctx, t, HOLD_T);
    if (ctx.level >= 5) {
      later(ctx, SECOND_T, (c) => {
        const t2 = pick(c, first);
        if (t2 !== null) grab(c, t2, HOLD_T);
      });
    }
  },
  update(ctx) {
    due(ctx);
  },
  hooks: {
    onHurt(ctx, ev) {
      if (!ctx.awakened) return;
      const m = ctx.mem as Mem;
      if ((m.rcd ?? -Infinity) > ctx.time) return;
      const pl = ctx.player;
      // 때린 닭이 곁에 있으면 그 닭을, 아니면 90 안의 가장 가까운 닭(우두머리 빼고)을 메친다
      const hitter = ev.attackerId >= 0 ? alive(ctx, ev.attackerId) : null;
      const near = (e: Enemy): boolean => e.boss === null && Math.hypot(e.x - pl.x, e.y - pl.y) <= COUNTER;
      const t = hitter !== null && near(hitter) ? hitter : ctx.nearestEnemy(pl.x, pl.y, COUNTER, (e) => e.boss === null);
      if (t === null) return;
      m.rcd = ctx.time + 3;
      ctx.addIframes(0.3);
      grab(ctx, t, 0);
    },
  },
});
