import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import { ar } from '../weapons/_lib';

/** 한 주인이 깔아 둘 수 있는 덫 */
const KEEP = 3;
/** 덫이 물 때 둘레의 닭도 놀라 굳는다 */
const STARTLE_R = 50;

/**
 * 너구리의 덫. 회피한 자리에 놓여 가만히 있다가, 닭이 밟으면 물고 사라진다(피해 · 기절 · 저주는 쏠 때 실었다).
 * 꿰뚫기 스탯이 붙으면 그만큼 더 문다. 같은 주인의 더 새 덫이 셋이면 스스로 거둔다(넷째 덫부터 오래된 것이 빠진다).
 */
export default defineProjectile({
  id: 'p.trap',
  look: { shape: 'star', color: P.celadon, trail: 'none', glow: 0.2 },
  radius: 14,
  motion: { kind: 'drag', drag: 6 },
  update(p, world, dt) {
    // 탄 전부를 훑는 일은 0.1초에 한 번만 한다
    if (Math.floor(p.age * 10) === Math.floor((p.age - dt) * 10)) return;
    let newer = 0;
    for (const q of world.projectiles) {
      if (q.dead || q.id <= p.id || q.defId !== p.defId || q.team !== p.team || q.ownerId !== p.ownerId) continue;
      if (++newer >= KEEP) {
        p.life = 0;
        return;
      }
    }
  },
  onHit(p, target, ctx) {
    const near = ctx.enemiesIn(p.x, p.y, ar(ctx, STARTLE_R)).slice();
    for (const o of near) {
      if (o === target || o.dead) continue;
      ctx.applyStatus(o, { id: 'stun', power: 1, duration: 0.6 });
    }
    ctx.fx('dust', p.x, p.y, { s: 0.9 });
    ctx.fx('sfx', p.x, p.y, { str: 'bak' });
  },
});
