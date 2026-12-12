import { P } from '@/render/palette';
import { defineAlly } from '@/sim/registry';
import type { Ally, Enemy, PlayerCtx, StatusApply } from '@/sim/types';
import { ar, hasStatus } from '../skills/_lib';

const BASE_SPEED = 110;
/** 채찍이나 들이받기로 빨라진 팽이가 기본 빠르기로 돌아오는 정도(초당) */
const SPIN_DOWN = 200;
const RETARGET = 1.1;
const SEEK = 260;
const GRIND_EVERY = 0.25;
const WHIP_REACH = 44;
const WHIP_GAP = 1.5;
const WHIP_SPEED = 300;
const SHARD_EVERY = 0.5;
const CHIEF_REACH = 420;
const CHIEF_FLOOR = 170;
const RAM_GAP = 1.2;
const RAM_BOUNCE = 260;
/** 들이받고 튕겨 나간 뒤 이만큼은 대장닭 쪽으로 꺾지 않는다 */
const RAM_RECOIL = 0.5;

const GRIND: StatusApply[] = [{ id: 'chill', power: 0.1, duration: 3 }];
const SHARD: StatusApply[] = [{ id: 'chill', power: 0.15, duration: 3 }];
const RAM: StatusApply[] = [
  { id: 'stun', power: 1, duration: 0.6 },
  { id: 'chill', power: 0.5, duration: 3 },
];

/** 팽이치기에서 팽이의 기본 수명(초). 4단계부터 7초 */
export function topLife(level: number): number {
  return level >= 4 ? 7 : 6;
}

function head(ally: Ally, a: number): void {
  ally.data.hx = Math.cos(a);
  ally.data.hy = Math.sin(a);
}

/** 팽이 몸에 닿아 있는 닭 가운데 조건에 맞는 것 하나 */
function touching(ctx: PlayerCtx, ally: Ally, r: number, ok: (e: Enemy) => boolean): Enemy | null {
  for (const e of ctx.enemiesIn(ally.x, ally.y, r + 24)) {
    if (e.dead || !ok(e)) continue;
    if (Math.hypot(e.x - ally.x, e.y - ally.y) <= r + e.radius) return e;
  }
  return null;
}

/**
 * 팽이. 팽이치기가 부른다. 제멋대로 돌아다니며(1.1초마다 방향을 다시 잡는다, 65%는 가까운 닭 쪽) 0.25초마다 닿은 닭을 간다.
 * 단계: 2 채찍(밤손님이 곁에 가면 다시 돌고 겨눈 쪽으로 튄다) · 3 언 닭에서 얼음 조각 · 5 쇠팽이(크고 밀어낸다). 비기: 대장닭 들이받기.
 * 기억은 data 에: hx · hy 가는 방향, sp 빠르기, t 방향 다시 잡기까지, g 갈기까지, w 채찍 쉬는 시간, f 조각까지, b 들이받기 쉬는 시간.
 */
export default defineAlly({
  id: 'paengi',
  name: { ko: '팽이' },
  rig: 'paengi',
  radius: 12,
  life: 6,
  brain(ally, ctx) {
    const d = ally.data;
    const dt = ctx.dt;
    const pl = ctx.player;
    const lv = ctx.level;
    if (d.sp === undefined) {
      // 처음: 밤손님이 겨눈 쪽으로 손을 떠난다. 손 곁(40)에서 나오니 채찍은 한 번 쉬었다가 든다
      head(ally, pl.aim);
      d.sp = BASE_SPEED;
      d.t = 0.6;
      d.g = 0;
      d.w = WHIP_GAP;
      d.f = 0;
      d.b = 0;
    }
    d.w -= dt;
    d.f -= dt;
    d.b -= dt;

    // 비기: 둘레 420 안의 대장닭을 늘 찾아간다(들이받고 튕겨 나간 동안만 빼고)
    const chief = ctx.awakened ? ctx.nearestEnemy(ally.x, ally.y, CHIEF_REACH, (e) => e.leader && e.boss === null) : null;
    const floor = chief !== null ? CHIEF_FLOOR : BASE_SPEED;
    d.sp = Math.max(floor, d.sp - SPIN_DOWN * dt);
    d.t -= dt;
    if (chief !== null && d.b <= RAM_GAP - RAM_RECOIL) {
      head(ally, Math.atan2(chief.y - ally.y, chief.x - ally.x));
    } else if (d.t <= 0) {
      d.t = RETARGET;
      const near = ctx.rng.chance(0.65) ? ctx.nearestEnemy(ally.x, ally.y, SEEK) : null;
      head(ally, near !== null ? Math.atan2(near.y - ally.y, near.x - ally.x) + ctx.rng.range(-0.5, 0.5) : ctx.rng.angle());
    }

    // 걸음: 막히면 방향을 뒤집고 그 틱은 서 있는다
    const nx = ally.x + d.hx * d.sp * dt;
    const ny = ally.y + d.hy * d.sp * dt;
    if (ctx.world.blocked(nx, ny, ally.radius)) {
      head(ally, Math.atan2(-d.hy, -d.hx) + ctx.rng.range(-0.6, 0.6));
    } else {
      ally.x = nx;
      ally.y = ny;
    }

    // 2단계: 밤손님이 곁에 가면 채로 쳐서 다시 돌린다
    if (lv >= 2 && d.w <= 0 && Math.hypot(pl.x - ally.x, pl.y - ally.y) <= WHIP_REACH) {
      d.w = WHIP_GAP;
      ally.life = topLife(lv) * ctx.stat('duration');
      head(ally, pl.aim);
      d.sp = WHIP_SPEED;
      d.t = RETARGET;
      ally.anim = 'attack';
      ally.animT = 0;
      ctx.fx('slash', ally.x, ally.y - 8, { a: pl.aim, s: 30, c: P.ice });
    }

    // 갈기
    const iron = lv >= 5;
    const r = ar(ctx, iron ? 42 : 30);
    d.g -= dt;
    if (d.g <= 0) {
      d.g += GRIND_EVERY;
      const n = ctx.hitCircle(ally.x, ally.y, r, { damage: iron ? 4 : 3, element: 'frost', knockback: iron ? 150 : 30, status: GRIND });
      if (n > 0) ctx.fx('snow', ally.x, ally.y, { n: 2, s: 0.4 });
    }

    // 3단계: 언 닭을 갈면 얼음 조각이 튄다
    if (lv >= 3 && d.f <= 0) {
      const ice = touching(ctx, ally, r, (e) => hasStatus(e, 'freeze'));
      if (ice !== null) {
        d.f = SHARD_EVERY;
        for (let k = 0; k < 3; k++) {
          const a = ctx.rng.angle();
          // 그 닭 몸 밖에서 튀어 나간다: 제 조각에 제가 맞지 않게
          const off = ice.radius + 6;
          ctx.shoot({
            proj: 'p.iceshard',
            x: ice.x + Math.cos(a) * off,
            y: ice.y + Math.sin(a) * off,
            angle: a,
            speed: 380,
            range: 220,
            damage: 6,
            element: 'frost',
            pierce: 1,
            status: SHARD,
          });
        }
        ctx.fx('shell', ice.x, ice.y, { c: P.ice });
      }
    }

    // 비기: 대장닭을 들이받는다
    if (chief !== null && d.b <= 0) {
      const hit = touching(ctx, ally, ally.radius + 4, (e) => e === chief);
      if (hit !== null) {
        d.b = RAM_GAP;
        const a = Math.atan2(hit.y - ally.y, hit.x - ally.x);
        ctx.hit(hit, { damage: 24, element: 'frost', knockback: 260, dirX: Math.cos(a), dirY: Math.sin(a), status: RAM });
        head(ally, a + Math.PI + ctx.rng.range(-0.4, 0.4));
        d.sp = RAM_BOUNCE;
        ally.anim = 'attack';
        ally.animT = 0;
        ctx.fx('ring', hit.x, hit.y, { s: 34, c: P.ice });
        ctx.fx('spark', ally.x, ally.y, { n: 6, c: P.ice, a });
      }
    }
  },
});
