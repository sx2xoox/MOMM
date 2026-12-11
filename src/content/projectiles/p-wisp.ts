import { turnToward } from '@/core/math';
import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { Enemy, Projectile, WorldView } from '@/sim/types';
import { bonus, crowing } from '../weapons/_lib';

/** 쫓기: 0.1초 뒤부터 420 안의 가장 가까운 닭 쪽으로 1초에 3.2 rad. 과녁은 0.2초마다 다시 고른다 */
const DELAY = 0.1;
const SEEK = 420;
const TURN = 3.2;
const RETARGET = 0.2;
/** 4단계: 700 안에 우는 닭이 있으면 그 닭이 먼저고, 1초에 4.5 rad 로 돈다 */
const CROW_SEEK = 700;
const CROW_TURN = 4.5;
/** 5단계: 쓰러뜨리고 커져서 또 가는 횟수 */
const GROW_MAX = 3;

/** 이 불덩이가 아직 맞히지 않은 닭 가운데서 고른다(꿰뚫고 지나간 닭을 다시 쫓아 맴돌지 않게) */
function pickTarget(p: Projectile, world: WorldView): Enemy | null {
  const fresh = (e: Enemy): boolean => p.hitIds.indexOf(e.id) < 0;
  if ((p.args[0] ?? 1) >= 4) {
    const c = world.nearestEnemy(p.x, p.y, CROW_SEEK, (e) => crowing(e) && fresh(e));
    if (c !== null) return c;
  }
  return world.nearestEnemy(p.x, p.y, SEEK, fresh);
}

/**
 * 도깨비불 등의 불덩이. 느리게 날며 닭을 쫓고, 벽과 소품을 지나간다(ghost).
 * args = [단계, 각성(1/0), 커진 횟수, 쫓는 닭 id(-1 = 없음)].
 * 쫓기는 엔진의 homing 과 같은 수를 update 가 직접 한다: homing 은 가장 가까운 닭 쪽으로 늘 되돌려 틀어서,
 * 4단계의 "우는 닭부터"를 얹으면 둘이 서로 당긴다.
 */
export default defineProjectile({
  id: 'p.wisp',
  look: { shape: 'wisp', color: P.wisp, core: P.white, trail: 'ember', glow: 0.8 },
  radius: 9,
  motion: { kind: 'linear' },
  ghost: true,
  update(p, world, dt) {
    if (p.age < DELAY) return;
    const id = p.args[3] ?? -1;
    let t = id >= 0 ? world.getEnemy(id) : null;
    const due = Math.floor(p.age / RETARGET) !== Math.floor((p.age - dt) / RETARGET);
    if (t === null || t.dead || due) {
      t = pickTarget(p, world);
      p.args[3] = t !== null ? t.id : -1;
    }
    if (t === null) return;
    const hot = (p.args[0] ?? 1) >= 4 && crowing(t);
    p.angle = turnToward(p.angle, Math.atan2(t.y - p.y, t.x - p.x), (hot ? CROW_TURN : TURN) * dt);
  },
  onHit(p, target, ctx) {
    const lv = p.args[0] ?? 1;
    if (lv >= 4 && crowing(target)) bonus(ctx, target, p.damage * 0.5, 'fire');
    // 맞힌 닭은 다시 쫓지 않는다
    p.args[3] = -1;
    const grown = p.args[2] ?? 0;
    if (lv >= 5 && target.dead && grown < GROW_MAX) {
      p.damage *= 1.4;
      p.radius *= 1.2;
      p.life += 1;
      p.args[2] = grown + 1;
      ctx.fx('ember', target.x, target.y, { n: 8 });
      return false;
    }
  },
});
