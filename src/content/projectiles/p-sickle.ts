import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import { bonus } from '../weapons/_lib';

/** 나가는 시간(초). 이만큼 날며 느려지다 돌아선다 */
export const SICKLE_OUT = 0.64;
/** 4단계: 돌아오는 낫에 걸린 닭을 주인 쪽으로 끄는 힘 */
const DRAG = 300;
/** 각성: 이 체력 비율 아래의 닭을 거둔다(정예는 절반). 한 낫이 다섯을 거두면 더 세지지 않는다 */
const REAP_AT = 0.18;
const REAP_ELITE = 0.09;
const REAP_MAX = 5;

/**
 * 같은 닭을 다시 벨 수 있는 틈(초). 엔진 값(0.25)이면 낫이 느려지는 끝자리에서도 두 번에 그친다.
 * 0.14 라야 끝(낫이 서는 자리)에 걸친 닭이 두세 번 베인다. 지나가는 길의 닭은 오갈 때 한 번씩이다
 * (설계서 §8 의 1단계 22: 한 번 던져 2.5번).
 */
const REHIT = 0.14;

/**
 * 낫. 330쯤 나가며 느려지고 돌아온다(boomerang). 닭을 모두 지나가며(onHit 은 늘 false) 같은 닭을 0.14초마다 다시 벤다.
 * args = [끝에서 머무는 시간(3단계 0.35), 낫 단계, 각성이면 1, 이 낫이 거둔 수].
 * 머무는 동안은 update 가 낫을 제자리에 붙잡는다(엔진의 돌아오기는 그동안에도 돌고, 그 걸음을 되돌린다).
 * 돌아오는 중(나간 시간 + 머문 시간 뒤)의 타격만 2단계 덤 · 4단계 끌기 · 각성 거두기를 받는다.
 */
export default defineProjectile({
  id: 'p.sickle',
  look: { shape: 'blade', color: P.jade, core: P.white, trail: 'line', spin: 18 },
  radius: 16,
  rehit: REHIT,
  motion: { kind: 'boomerang', out: SICKLE_OUT },
  update(p) {
    const hold = p.args[0] ?? 0;
    if (hold > 0 && p.age >= SICKLE_OUT && p.age < SICKLE_OUT + hold) {
      p.x = p.px;
      p.y = p.py;
    }
  },
  onHit(p, target, ctx) {
    if (target.dead || p.age < SICKLE_OUT + (p.args[0] ?? 0)) return false;
    const lv = ctx.level;
    if (ctx.awakened && target.boss === null && target.hp <= target.maxHp * (target.elite ? REAP_ELITE : REAP_AT)) {
      ctx.hit(target, { damage: target.hp + 1, element: 'shadow', raw: true });
      ctx.fx('slash', target.x, target.y, { a: p.angle, s: target.radius + 26, c: P.shade });
      const reaped = p.args[3] ?? 0;
      if (reaped < REAP_MAX) {
        p.args[3] = reaped + 1;
        p.damage *= 1.1;
      }
      return false;
    }
    if (lv >= 2) bonus(ctx, target, p.damage * 0.6, 'wind');
    // 각성: 우두머리는 거둘 수 없는 대신 돌아오는 낫을 한 번 더 맞는다
    if (ctx.awakened && target.boss !== null) bonus(ctx, target, p.damage * 0.6, 'wind');
    if (lv >= 4 && target.boss === null && !target.dead) {
      const pl = ctx.player;
      const dx = pl.x - target.x;
      const dy = pl.y - target.y;
      const d = Math.hypot(dx, dy);
      if (d > 1) ctx.knock(target, dx / d, dy / d, DRAG);
    }
    return false;
  },
});
