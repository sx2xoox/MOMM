import { P } from '@/render/palette';
import { defineWeapon } from '@/sim/registry';
import type { PlayerCtx, Projectile } from '@/sim/types';
import { ar, capped, shotMul } from './_lib';

/** 3단계: 0.3초마다 구슬이 30 넘게 움직였으면 그 자리에 여우불 */
const TRAIL_EVERY = 0.3;
const TRAIL_STEP = 30;
/**
 * 4단계: 놓는 순간 터지는 범위. 그림은 단단한 고리와 그림자 불티다.
 * explode 는 터진 자리에 불탄 그을음을 남겨, 15초 싸우면 바닥에 검은 구멍이 너덧 앉았다(그림자 구슬에는 맞지 않는다).
 */
const POP = 90;
/** 각성: 재주가 나갈 때 구슬 자리에서 번쩍 터지는 범위(1초에 다섯까지) */
const FLARE = 110;

interface OrbMem {
  orb?: Projectile;
  orbId?: number;
  /** 구슬이 돌아오기 시작했는가(4단계가 바뀌는 틱을 본다) */
  back?: boolean;
  trailAt?: number;
  lx?: number;
  ly?: number;
}

/** 나가 있는 내 구슬. 탄은 풀에서 다시 쓰이니 번호까지 맞아야 같은 구슬이다 */
function liveOrb(ctx: PlayerCtx): Projectile | null {
  const m = ctx.mem as OrbMem;
  const o = m.orb;
  if (o === undefined) return null;
  if (o.dead || o.id !== m.orbId) {
    m.orb = undefined;
    return null;
  }
  return o;
}

/**
 * 여우구슬. 누르면 구슬이 나가 겨눈 곳을 따라다니고, 놓으면 돌아온다. 구슬은 하나뿐이다(p.foxorb).
 * 닭 위에 구슬을 올려 두면 1초에 20, 일찍 놓아 닭을 가로질러 돌아오게 하면 한 번에 굵게 긋는다.
 * 2단계 받으면 재주가 당겨진다(p.foxorb) · 3단계 지나간 자리에 여우불 · 4단계 놓는 순간 터진다 · 5단계 짝 구슬(p.foxtwin).
 * 각성(달맞이): 재주가 나갈 때마다 구슬 자리에서 번쩍 터진다.
 * 다발 스탯은 피해로 받는다(덤 발 하나에 +15%). 혼자 있는 닭에게(구슬을 올려 둘 때) 1초에 21.7 → 21.7 → 26 → 32 → 47.
 */
export default defineWeapon({
  id: 'yeouguseul',
  name: { ko: '여우구슬' },
  desc: { ko: '누르면 구슬이 나가고, 놓으면 돌아온다.' },
  detail: [{ ko: '구슬은 겨눈 곳을 따라다닌다' }, { ko: '스칠 때마다 피해 5 · 돌아올 때 2배' }, { ko: '2.6초 뒤에는 알아서 돌아온다' }],
  element: 'shadow',
  icon: { motif: 'yeouguseul' },
  held: 'yeouguseul',
  rate: 0.7,
  levels: [
    { desc: { ko: '돌아온 구슬을 받으면 재주가 당겨진다.' } },
    { desc: { ko: '구슬이 지나간 자리에 여우불이 남는다.' } },
    { desc: { ko: '놓는 순간 구슬이 그 자리에서 터진다.' } },
    { desc: { ko: '구슬이 둘이 된다. 하나는 곁을 맴돈다.' } },
  ],
  awaken: {
    requires: 'dalmaji',
    name: { ko: '보름 구슬' },
    desc: { ko: '재주가 나갈 때마다 구슬이 번쩍 터진다.' },
  },
  update(ctx) {
    const orb = liveOrb(ctx);
    if (orb === null) return;
    const m = ctx.mem as OrbMem;
    const lv = ctx.level;
    if (m.back !== true && orb.args[0] === 1) {
      m.back = true;
      if (lv >= 4) {
        const r = ar(ctx, POP);
        ctx.hitCircle(orb.x, orb.y, r, { damage: 18, element: 'shadow', knockback: 140 });
        ctx.fx('ring', orb.x, orb.y, { s: r, c: P.shade });
        ctx.fx('spark', orb.x, orb.y, { n: 12, s: 1.4, c: P.shade });
        ctx.fx('shake', orb.x, orb.y, { s: 0.15 });
      }
    }
    if (lv < 3 || ctx.time < (m.trailAt ?? 0)) return;
    m.trailAt = ctx.time + TRAIL_EVERY;
    if (Math.hypot(orb.x - (m.lx ?? orb.x), orb.y - (m.ly ?? orb.y)) <= TRAIL_STEP) return;
    m.lx = orb.x;
    m.ly = orb.y;
    ctx.zone({ x: orb.x, y: orb.y, shape: { kind: 'circle', r: 30 }, visual: 'shadow', color: P.shade, duration: 1.6, tick: 0.4, damage: 2, element: 'shadow' });
  },
  fire(ctx, ev) {
    // 구슬이 나가 있는 동안은 쏘지 않은 것으로 친다 (소리 · 발 수 · onFire 없음)
    if (liveOrb(ctx) !== null) return false;
    const lv = ctx.level;
    const damage = (lv >= 3 ? 6 : 5) * shotMul(ctx);
    const orb = ctx.shoot({
      proj: 'p.foxorb',
      angle: ev.angle,
      speed: 300,
      damage,
      element: 'shadow',
      life: 30,
      knockback: 15,
      args: [0, 0, lv, ctx.awakened ? 1 : 0],
    });
    if (orb === null) return;
    const m = ctx.mem as OrbMem;
    m.orb = orb;
    m.orbId = orb.id;
    m.back = false;
    m.lx = orb.x;
    m.ly = orb.y;
    if (lv < 5) return;
    ctx.shoot({
      proj: 'p.foxtwin',
      x: orb.x,
      y: orb.y,
      angle: ev.angle,
      speed: 0,
      damage: damage * 0.6,
      element: 'shadow',
      life: 30,
      knockback: 10,
      args: [orb.id, 0, ev.angle, 0],
    });
  },
  hooks: {
    onSkill(ctx) {
      if (!ctx.awakened) return;
      const orb = liveOrb(ctx);
      if (orb === null || !capped(ctx, 'moon', 5)) return;
      const r = ar(ctx, FLARE);
      ctx.hitCircle(orb.x, orb.y, r, { damage: 22, element: 'shadow' });
      ctx.fx('ring', orb.x, orb.y, { s: r, c: P.moon });
    },
  },
});
