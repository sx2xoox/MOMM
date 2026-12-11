import { angleDiff } from '@/core/math';
import { P } from '@/render/palette';
import { defineWeapon } from '@/sim/registry';
import type { Enemy, PlayerCtx } from '@/sim/types';
import { flockmates, leaderOf } from '../enemies/_flock';
import { ar, clamp, shotMul } from './_lib';

/** 앞쪽 부채꼴: 반지름 120, 조준에서 좌우 0.95 rad */
const REACH = 120;
const ARC = 0.95;
/** 2단계: 세 번째 북은 온 둘레 140 을 치고 탄을 턴다 */
const ROUND = 140;
const ROUND_MUL = 1.2;
/** 3단계: 맞힌 닭마다 보호막 1, 한 번에 4 까지, 보호막은 20 을 넘지 않게 */
const SHIELD_PER = 4;
const SHIELD_CAP = 20;
/** 4단계: 닭의 몸 가장자리까지 40 안이면 +40%, 100 에서 0 */
const NEAR = 40;
const NEAR_END = 100;
const NEAR_BONUS = 0.4;
/** 각성: 메아리는 북 피해의 40%, 한 번에 여섯까지, 대장닭은 700 안 */
const ECHO = 0.4;
/** 무리가 없는 닭과 우두머리가 제 몸에 받는 메아리. 대장닭처럼 여럿에게서 모이지 않으니 크게 받는다 */
const ECHO_SELF = 0.8;
const ECHO_MAX = 6;
const ECHO_REACH = 700;

/** 메아리 한 줄기: 맞은 닭에서 받는 닭으로 */
function echo(ctx: PlayerCtx, from: Enemy, to: Enemy, damage: number): void {
  if (to.dead) return;
  ctx.hit(to, { damage, element: 'phys', noProc: true });
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const d = Math.hypot(dx, dy);
  if (d > 4) ctx.fx('chain', from.x, from.y, { a: Math.atan2(dy, dx), s: d, c: P.celadon });
  else ctx.fx('ring', to.x, to.y, { s: to.radius + 14, c: P.celadon });
}

/**
 * 북. 코앞을 후려친다. 탄이 없다: 맞은 닭을 알아야 하는 단계가 있어 hitCone 대신 손으로 돈다.
 * 2단계 세 번째 북은 온 둘레를 치고 탄을 턴다(덩, 덩, 쿵) · 3단계 맞힌 닭마다 보호막 · 4단계 바짝 붙은 닭일수록 아프다 ·
 * 5단계 북소리(p.boom)가 앞으로 한 번 더 굴러간다.
 * 각성(풍비박산): 무리의 닭을 치면 그 무리의 대장닭이, 대장닭을 치면 그 무리가 메아리를 받는다.
 * 다발 스탯은 피해로 받는다(덤 발 하나에 +15%). 혼자 있는 닭에게 1초에 30.0 → 32.0 → 35.8 → 50.2(바짝 붙어서) → 67.0.
 */
export default defineWeapon({
  id: 'buk',
  name: { ko: '북' },
  desc: { ko: '앞을 크게 친다. 멀리 밀어낸다.' },
  detail: [{ ko: '앞쪽 부채꼴 120에 피해 25' }, { ko: '1초에 1.2번 · 크게 밀어낸다' }],
  element: 'phys',
  icon: { motif: 'buk' },
  held: 'buk',
  rate: 1.2,
  levels: [
    { desc: { ko: '세 번째 북은 온 둘레를 치고 탄을 턴다.' } },
    { desc: { ko: '북에 맞은 닭마다 보호막이 쌓인다.' } },
    { desc: { ko: '바짝 붙은 닭일수록 더 아프게 맞는다.' } },
    { desc: { ko: '북소리가 앞으로 한 번 더 울려 나간다.' } },
  ],
  awaken: {
    requires: 'pungbibaksan',
    name: { ko: '신문고' },
    desc: { ko: '무리의 닭을 치면 대장닭도 같이 맞는다.' },
  },
  fire(ctx, ev) {
    const pl = ctx.player;
    const lv = ctx.level;
    const ms = shotMul(ctx);
    const round = lv >= 2 && ev.shot % 3 === 0;
    const r = ar(ctx, round ? ROUND : REACH);
    const base = (lv >= 3 ? 28 : 25) * ms;
    // 맞히는 동안 다른 enemiesIn 이 같은 그릇을 쓰지 않게 먼저 옮겨 둔다
    const near = ctx.enemiesIn(pl.x, pl.y, r).slice();
    const struck: Enemy[] = [];
    for (const e of near) {
      if (e.dead) continue;
      const dx = e.x - pl.x;
      const dy = e.y - pl.y;
      const d = Math.hypot(dx, dy);
      if (!round && d > 1e-3) {
        // 몸이 부채꼴에 걸쳐 있으면 맞는다
        const off = Math.abs(angleDiff(ev.angle, Math.atan2(dy, dx)));
        if (off > ARC + Math.asin(Math.min(1, e.radius / d))) continue;
      }
      let damage = round ? base * ROUND_MUL : base;
      if (lv >= 4) damage *= 1 + NEAR_BONUS * clamp((NEAR_END - (d - e.radius)) / (NEAR_END - NEAR), 0, 1);
      ctx.hit(e, { damage, element: 'phys', knockback: 420 });
      struck.push(e);
    }
    if (round) {
      ctx.clearBullets(pl.x, pl.y, r);
      ctx.fx('ring', pl.x, pl.y, { s: r, c: P.celadon });
      ctx.fx('shake', pl.x, pl.y, { s: 0.35 });
      ctx.fx('sfx', pl.x, pl.y, { str: 'buk_dung' });
    } else {
      ctx.fx('slash', pl.x, pl.y, { a: ev.angle, s: r });
      ctx.fx('shake', pl.x, pl.y, { s: 0.2 });
    }
    if (lv >= 3 && struck.length > 0) {
      const room = SHIELD_CAP - pl.shield;
      if (room > 0) ctx.addShield(Math.min(room, struck.length, SHIELD_PER));
    }
    if (lv >= 5) {
      const c = Math.cos(ev.angle);
      const s = Math.sin(ev.angle);
      ctx.shoot({ proj: 'p.boom', x: pl.x + c * 96, y: pl.y + s * 96, angle: ev.angle, speed: 520, damage: 14 * ms, range: 260, knockback: 200 });
    }
    if (!ctx.awakened) return;
    const echoDamage = base * ECHO;
    let sent = 0;
    for (const e of struck) {
      if (sent >= ECHO_MAX) break;
      sent++;
      if (e.boss !== null || e.flockId < 0) {
        // 무리가 없는 닭과 우두머리는 제 몸에 한 번 더 받는다
        echo(ctx, e, e, base * ECHO_SELF);
      } else if (e.leader) {
        // 대장닭을 치면 거꾸로 그 무리가 운다
        const mates = flockmates(e, ctx.world, ECHO_REACH);
        for (let i = 0; i < mates.length && i < ECHO_MAX; i++) echo(ctx, e, mates[i], echoDamage);
      } else {
        const lead = leaderOf(e, ctx.world);
        if (lead !== null && Math.hypot(lead.x - e.x, lead.y - e.y) <= ECHO_REACH) echo(ctx, e, lead, echoDamage);
      }
    }
  },
});
