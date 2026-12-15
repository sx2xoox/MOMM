import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import { bonus } from '../weapons/_lib';

/** 꿰뚫을 때마다 피해 ×1.2, 네 번까지 */
const RAMP = 1.2;
const RAMP_MAX = 4;
/** 각성: 100 을 날 때마다 덤 +15%, 끝 +90%. 600 을 날면 두 배로 굵어진다 */
const FAR_STEP = 0.15;
const FAR_MAX = 0.9;
const FAR_THICK = 600;

/**
 * 활의 화살. 곧게 빨리 난다.
 * args = [꿰뚫을수록 세지는가(3단계), 멀리 날수록 굵고 아픈가(각성의 다 모은 화살), 세진 횟수, 처음 반지름].
 * onHit 에서 p.damage 를 고치면 그 화살의 다음 타격부터 듣는다.
 */
export default defineProjectile({
  id: 'p.arrow',
  look: { shape: 'arrow', scale: 1.3, color: P.celadon, core: P.white, trail: 'line' },
  radius: 5,
  motion: { kind: 'linear' },
  update(p) {
    if (p.args[1] !== 1) return;
    // 처음 반지름(범위 스탯이 곱해진 값)을 적어 두고 그 위에 키운다. 복제본도 같은 셈을 한다
    if (!((p.args[3] ?? 0) > 0)) p.args[3] = p.radius;
    p.radius = p.args[3] * (1 + Math.min(1, (p.age * p.speed) / FAR_THICK));
  },
  onHit(p, target, ctx) {
    if (p.args[1] === 1) {
      const flown = p.age * p.speed;
      bonus(ctx, target, p.damage * Math.min(FAR_MAX, (FAR_STEP * flown) / 100), p.element);
    }
    if (p.args[0] === 1 && (p.args[2] ?? 0) < RAMP_MAX) {
      p.damage *= RAMP;
      p.args[2] = (p.args[2] ?? 0) + 1;
    }
  },
});
