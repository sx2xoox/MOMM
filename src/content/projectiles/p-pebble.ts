import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import { bonus } from '../weapons/_lib';

/** 같은 닭을 거푸 맞힐 때 한 번에 더하는 덤(탄의 피해에 곱한다)과 그 끝 */
const STREAK_STEP = 0.1;
const STREAK_MAX = 3;

interface StreakMem {
  last?: number;
  streak?: number;
}

/**
 * 새총의 조약돌. 곧고 빠르다. args = [이미 센 탄이면 1, 굵은 돌이면 1].
 * 4단계부터 같은 닭을 거푸 맞히면 탄마다 +10%씩 더 아프다(셋째부터 +30% 로 굳는다).
 * 꿰뚫는 탄은 첫 타격만 센다. 딴 닭을 맞히면 처음부터 센다. 기억은 새총의 mem 에 둔다.
 */
export default defineProjectile({
  id: 'p.pebble',
  look: { shape: 'stone', color: P.celadon, core: P.white, trail: 'line' },
  radius: 5,
  motion: { kind: 'linear' },
  onHit(p, target, ctx) {
    if (p.args[1] === 1) ctx.fx('dust', target.x, target.y, { s: 0.8 });
    // 새총이 쏜 것만 센다(다른 출처가 조약돌을 빌려 쏘아도 새총의 기억을 건드리지 않게)
    if (ctx.source.id !== 'saechong' || ctx.level < 4 || p.args[0] === 1) return;
    p.args[0] = 1;
    const m = ctx.mem as StreakMem;
    if (m.last === target.id) {
      m.streak = Math.min(STREAK_MAX, (m.streak ?? 0) + 1);
    } else {
      m.last = target.id;
      m.streak = 0;
    }
    if (m.streak > 0) bonus(ctx, target, p.damage * STREAK_STEP * m.streak, p.element);
  },
});
