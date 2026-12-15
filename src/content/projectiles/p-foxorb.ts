import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import { bonus, clamp } from '../weapons/_lib';

/** 나가 있는 동안 겨눈 곳을 따라가는 가장 빠른 걸음과, 그 자리까지 거리에 곱하는 수(가까울수록 천천히 붙는다) */
const FOLLOW = 300;
const EASE = 6;
/** 겨눈 곳까지의 거리를 이 안으로 자른다 */
const NEAR = 60;
const FAR = 360;
/** 이만큼 나가 있으면 알아서 돌아온다 */
const OUT_TIME = 2.6;
const BACK = 620;
/** 주인에게서 이 안에 들면 받는다 */
const CATCH = 20;

/**
 * 여우구슬. 누르는 동안 겨눈 곳을 따라다니고, 놓거나 2.6초가 지나면 주인에게 돌아온다.
 * args = [0 나가 있음 · 1 돌아옴, 쓰지 않음, 여우구슬 단계, 각성이면 1]. 자리는 update 가 정한다(움직임 꼴을 적지 않는다).
 * 0.25초마다 같은 닭을 다시 친다. 돌아오는 동안에는 두 배로 아프다. 닳지 않는다.
 * 벽과 소품 위를 떠서 지나간다. 싸움터 밖으로는 나가지 않는다.
 * 함께하기: 다른 기기의 복제본(auth 아님)은 주인의 누름과 겨눈 거리를 받지 못한다(주인 상태에 없다).
 * 그래서 복제본은 누르고 있다고 보고 2.6초를 채우며, 거리는 그 기기에 남은 처음 값(200)을 쓴다. 피해는 주인 기기만 본다.
 */
export default defineProjectile({
  id: 'p.foxorb',
  look: { shape: 'orb', color: P.shade, core: P.white, trail: 'ink', glow: 0.9 },
  radius: 22,
  rehit: 0.25,
  ghost: true,
  update(p, world, dt) {
    const o = world.getPlayer(p.ownerId);
    if (o === null) {
      p.life = 0;
      return;
    }
    const held = p.auth ? o.input.fire : true;
    if (p.args[0] !== 1 && (!held || p.age >= OUT_TIME || !o.alive || o.downed)) p.args[0] = 1;
    const out = p.args[0] !== 1;
    let tx = o.x;
    let ty = o.y;
    if (out) {
      const d = clamp(o.aimDist, NEAR, FAR);
      const hw = world.arena.w / 2 - p.radius;
      const hh = world.arena.h / 2 - p.radius;
      tx = clamp(o.x + Math.cos(o.aim) * d, -hw, hw);
      ty = clamp(o.y + Math.sin(o.aim) * d, -hh, hh);
    }
    // 엔진이 이번 틱에 옮긴 것은 버리고 지난 자리(px, py)에서 다시 옮긴다
    const dx = tx - p.px;
    const dy = ty - p.py;
    const dist = Math.hypot(dx, dy);
    const speed = out ? Math.min(FOLLOW, dist * EASE) : BACK;
    const step = Math.min(dist, speed * dt);
    if (dist > 1e-6) {
      p.x = p.px + (dx / dist) * step;
      p.y = p.py + (dy / dist) * step;
      p.angle = Math.atan2(dy, dx);
    } else {
      p.x = p.px;
      p.y = p.py;
    }
    p.speed = step / dt;
    if (!out && Math.hypot(o.x - p.x, o.y - p.y) <= CATCH) p.life = 0;
  },
  onHit(p, target, ctx) {
    if (p.args[0] === 1) bonus(ctx, target, p.damage, p.element);
    return false;
  },
  onExpire(p, ctx) {
    // 2단계: 받으면 재주가 당겨진다
    if ((p.args[2] ?? 1) < 2) return;
    const pl = ctx.player;
    if (Math.hypot(pl.x - p.x, pl.y - p.y) > CATCH + 4) return;
    for (const s of pl.skills) ctx.refund(0.5, s.defId);
    ctx.fx('spark', p.x, p.y, { n: 6, c: P.shade });
  },
});
