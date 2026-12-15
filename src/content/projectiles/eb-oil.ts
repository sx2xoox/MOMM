import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 떨어진 자리에서 바로 맞는 범위. 던지는 쪽이 이보다 넓은 전조 원을 미리 깔아 둔다 */
export const OIL_BLAST = 44;
/** 떨어진 뒤 남는 불 장판 */
export const OIL_FIRE = Object.freeze({ radius: 56, delay: 0.45, duration: 3.5, tick: 0.5, damage: 4, burn: 3, burnFor: 2 });

/**
 * 기름방울. 던져서 떨어진다(0.85초). 날아가는 동안은 맞지 않는다.
 * 떨어진 자리 둘레를 치고, 그 자리에 불이 3.5초 남는다(불도 0.45초 전조 뒤에 붙는다).
 * 던지는 쪽은 ctx.shoot 에 tx, ty 와 tell(전조 원의 반지름)을 준다: 엔진이 그 자리에 0.85초 동안 차오르는 원을 깐다.
 * damage 가 떨어질 때의 피해다.
 */
export default defineProjectile({
  id: 'eb.oil',
  look: { shape: 'orb', color: P.persimmon, core: P.dawnHot, trail: 'ember', glow: 0.5 },
  radius: 8,
  motion: { kind: 'lob', airtime: 0.85 },
  onExpireEnemy(p, ctx) {
    // 던진 닭이 그사이 쓰러졌으면 주인 없이 남는다
    const owner = ctx.world.getEnemy(p.ownerId);
    ctx.hurtPlayersIn(owner, p.x, p.y, OIL_BLAST, p.damage);
    const f = OIL_FIRE;
    ctx.zone(owner, {
      x: p.x,
      y: p.y,
      shape: { kind: 'circle', r: f.radius },
      visual: 'fire',
      element: 'fire',
      delay: f.delay,
      duration: f.duration,
      tick: f.tick,
      damage: f.damage,
      status: [{ id: 'burn', power: f.burn, duration: f.burnFor }],
    });
    ctx.fx('ember', p.x, p.y, { n: 6, c: P.persimmon });
    ctx.fx('dust', p.x, p.y, { s: 0.8 });
  },
});
