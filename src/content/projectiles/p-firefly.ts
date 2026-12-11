import { turnToward } from '@/core/math';
import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { Enemy, Player, PlayerCtx, Projectile, StatusApply, WorldView } from '@/sim/types';
import { ar, bonus, crowing, gate } from '../weapons/_lib';

const FIREFLY = 'p.firefly';
/** 주인에게서 이 안의 닭에게 달려든다. 3단계부터 우는 닭은 900 안이면 먼저다 */
const NEAR = 300;
const CROW_NEAR = 900;
const DART_TURN = 9;
const DART_SPEED = 520;
/** 맴돌기: 주인 둘레 46~62 의 원 위, 1초에 2.2 rad 씩 돈다 */
const ORBIT_MIN = 46;
const ORBIT_SPREAD = 17;
const ORBIT_SPIN = 2.2;
const ORBIT_SPEED = 600;
/** 각성: 문 불빛이 닭을 쫓지 않고 곁으로 돌아와 맴도는 시간. 같은 닭을 다시 무는 간격도 이만큼이다 */
export const REST = 2.4;
const STUN: StatusApply = { id: 'stun', power: 1, duration: 0.6 };

/** 반딧불 호롱의 단계별 기본 피해(스탯 적용 전) */
export const fireflyBase = (level: number): number => (level >= 5 ? 10 : level >= 4 ? 8 : level >= 2 ? 7 : 6);

/**
 * 한 틱에 주인 하나마다 한 번만 닭을 훑는다(불빛이 열여섯이어도 훑기는 한 번).
 * world 와 엔티티만 읽어 정하니 손님 기기의 복제본에서도 같은 답이 나온다.
 */
interface Seen {
  world: WorldView | null;
  tick: number;
  owner: number;
  near: Enemy[];
  crow: Enemy[];
}
const seen: Seen = { world: null, tick: -1, owner: -1, near: [], crow: [] };

function look(world: WorldView, owner: Player): Seen {
  if (seen.world === world && seen.tick === world.tick && seen.owner === owner.slot) return seen;
  seen.world = world;
  seen.tick = world.tick;
  seen.owner = owner.slot;
  world.enemiesInCircle(owner.x, owner.y, NEAR, seen.near);
  seen.crow.length = 0;
  const r2 = CROW_NEAR * CROW_NEAR;
  for (const e of world.enemies) {
    if (e.dead || e.spawnT > 0 || !crowing(e)) continue;
    if ((e.x - owner.x) * (e.x - owner.x) + (e.y - owner.y) * (e.y - owner.y) <= r2) seen.crow.push(e);
  }
  return seen;
}

/** 이 불빛에게 가장 가까운 닭. 꺼질 불빛은 이미 맞힌 닭을 빼고(꿰뚫고 간 닭을 다시 쫓아 맴돌지 않게), 각성한 불빛은 쉬고 나면 다시 문다 */
function closest(p: Projectile, list: readonly Enemy[]): Enemy | null {
  const fresh = p.args[2] !== 1;
  let best: Enemy | null = null;
  let bd = Infinity;
  for (const e of list) {
    if (e.dead || (fresh && p.hitIds.indexOf(e.id) >= 0)) continue;
    const d = (e.x - p.x) * (e.x - p.x) + (e.y - p.y) * (e.y - p.y);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

/** 5단계: 닭마다 2초 안에 문 수를 세어 다섯째에 잠깐 멈춰 세운다(같은 닭은 3초에 한 번) */
function bite(ctx: PlayerCtx, e: Enemy): void {
  const m = ctx.mem as { bite?: Record<number, number[]> };
  const all = (m.bite ??= {});
  const list = (all[e.id] ??= []);
  while (list.length > 0 && (list[0] ?? 0) <= ctx.time - 2) list.shift();
  list.push(ctx.time);
  if (list.length < 5) return;
  list.length = 0;
  if (gate(ctx, 'st', e.id, 3)) ctx.applyStatus(e, STUN);
}

/**
 * 반딧불 호롱의 불빛. 주인 둘레 300 에 닭이 있으면 달려들고, 없으면 주인 곁을 맴돈다. 벽과 소품을 넘어 다닌다.
 * args = [맴도는 각, 단계, 각성(1/0), 쉬는 시간]. 쉬는 시간이 남은 동안은 닭이 있어도 맴돌기만 한다.
 * 각성한 불빛은 물어도 꺼지지 않는다(onHit 이 false). 쫓던 닭에 닿으면 update 가 쉬는 시간을 건다:
 * 어느 기기의 복제본에서나 같은 모습이 되고, 새 탄을 내지 않으니 떼의 한도(16)도 그대로다.
 */
export default defineProjectile({
  id: FIREFLY,
  look: { shape: 'bead', scale: 0.7, color: P.moon, core: P.white, trail: 'dots', glow: 0.9 },
  radius: 4,
  motion: { kind: 'linear' },
  // 주인 곁을 맴도는 탄이라 담벼락 옆에 서 있어도 꺼지지 않게 넘어 다닌다
  ghost: true,
  // 각성한 불빛은 같은 닭을 쉬는 시간에 한 번만 문다
  rehit: REST,
  update(p, world, dt) {
    const owner = world.getPlayer(p.ownerId);
    if (owner === null) return;
    let rest = p.args[3] ?? 0;
    if (rest > 0) {
      rest = Math.max(0, rest - dt);
      p.args[3] = rest;
    }
    if (rest <= 0 && owner.alive && !owner.downed) {
      const s = look(world, owner);
      const t = ((p.args[1] ?? 1) >= 3 ? closest(p, s.crow) : null) ?? closest(p, s.near);
      if (t !== null) {
        // 각성: 쫓던 닭에 닿은 틱(이 틱에 물린다)부터 쉬며 곁으로 돌아간다
        if (p.args[2] === 1 && Math.hypot(t.x - p.x, t.y - p.y) <= t.radius + p.radius) {
          p.args[3] = REST;
        } else {
          p.angle = turnToward(p.angle, Math.atan2(t.y - p.y, t.x - p.x), DART_TURN * dt);
          p.speed = DART_SPEED;
          return;
        }
      }
    }
    const a = (p.args[0] ?? 0) + world.time * ORBIT_SPIN;
    const r = ORBIT_MIN + (p.seed % ORBIT_SPREAD);
    const hx = owner.x + Math.cos(a) * r - p.x;
    const hy = owner.y + Math.sin(a) * r - p.y;
    p.angle = Math.atan2(hy, hx);
    p.speed = Math.min(ORBIT_SPEED, Math.hypot(hx, hy) * 8);
  },
  onHit(p, target, ctx) {
    const lv = p.args[1] ?? 1;
    if (lv >= 3 && crowing(target)) bonus(ctx, target, p.damage * 0.5, 'moon');
    if (lv >= 4) ctx.hitCircle(target.x, target.y, ar(ctx, 40), { damage: 3, element: 'moon', noProc: true });
    if (lv >= 5 && !target.dead) bite(ctx, target);
    // 각성: 물어도 꺼지지 않는다
    if (p.args[2] === 1) return false;
  },
});
