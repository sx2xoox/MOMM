import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';
import { bonus, hasStatus } from '../weapons/_lib';

const ICICLE = 'p.icicle';
/** 한 번 맞을 때 쌓이는 서리. 세 번 맞으면 언다 */
export const CHILL: StatusApply[] = [{ id: 'chill', power: 0.34, duration: 3 }];
const WALL_CHILL: StatusApply[] = [{ id: 'chill', power: 0.15, duration: 3 }];
/** 4단계: 언 닭을 꿰뚫은 창이 갈라지는 각 */
const SPLIT = 0.35;

/** 고드름의 단계별 기본 피해(스탯 적용 전). 갈라진 창은 이 값의 60% 다 */
export const icicleBase = (level: number): number => (level >= 5 ? 13 : level >= 3 ? 16 : 14);

/**
 * 고드름의 창. 곧고 빠르게 닭을 꿰뚫는다. args = [단계, 갈라졌나(1/0)].
 * onHit: 언 닭에게 덤(2단계) · 언 닭을 꿰뚫으면 한 번 셋으로 갈라진다(4단계).
 * onExpire: 벽에 박히면 그 자리에 서리를 남긴다(3단계).
 */
export default defineProjectile({
  id: ICICLE,
  look: { shape: 'shard', scale: 1.4, color: P.ice, core: P.white, trail: 'frost', glow: 0.3 },
  radius: 5,
  motion: { kind: 'linear' },
  onHit(p, target, ctx) {
    const lv = p.args[0] ?? 1;
    if (lv < 2 || !hasStatus(target, 'freeze')) return;
    // 얼린 그 창부터 듣는다: 서리는 피해와 함께 이미 걸렸다
    bonus(ctx, target, p.damage * 0.8, 'frost');
    if (lv < 4 || p.args[1] === 1) return;
    p.args[1] = 1;
    const off = target.radius + 6;
    const x = target.x + Math.cos(p.angle) * off;
    const y = target.y + Math.sin(p.angle) * off;
    for (const side of [-SPLIT, SPLIT]) {
      ctx.shoot({
        proj: ICICLE,
        x,
        y,
        angle: p.angle + side,
        speed: 900,
        damage: icicleBase(lv) * 0.6,
        element: 'frost',
        range: 300,
        pierce: 2,
        knockback: 40,
        status: CHILL,
        args: [lv, 1],
      });
    }
    ctx.fx('snow', x, y, { n: 6 });
  },
  onExpire(p, ctx) {
    if ((p.args[0] ?? 1) < 3) return;
    if (!ctx.world.blocked(p.x + Math.cos(p.angle) * 10, p.y + Math.sin(p.angle) * 10, 1)) return;
    ctx.zone({
      x: p.x,
      y: p.y,
      shape: { kind: 'circle', r: 46 },
      visual: 'frost',
      color: P.ice,
      duration: 2,
      tick: 0.5,
      damage: 2,
      element: 'frost',
      slow: 0.4,
      status: WALL_CHILL,
    });
  },
});
