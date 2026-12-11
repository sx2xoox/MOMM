import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';

/** 기름방울이 날아가는 시간과 같다: 전조 원이 다 차는 때에 떨어진다 */
const FALL = 0.85;
/** 표적이 걷는 쪽으로 이만큼(초) 앞을 노린다 */
const LEAD = 0.4;
const MARK = 60;
const MARGIN = 30;

/** 별똥: 표적이 0.4초 뒤에 있을 자리에 전조 원을 깔고 기름방울 한 알을 떨군다. 떨어진 자리에 불이 남는다 */
function* starfall(e: Enemy, ctx: EnemyCtx): Script {
  const t = ctx.target(e);
  if (t === null) return;
  const hw = ctx.world.arena.w / 2 - MARGIN;
  const hh = ctx.world.arena.h / 2 - MARGIN;
  const tx = Math.max(-hw, Math.min(hw, t.x + t.vx * LEAD));
  const ty = Math.max(-hh, Math.min(hh, t.y + t.vy * LEAD));
  ctx.zone(e, { x: tx, y: ty, shape: { kind: 'circle', r: MARK }, visual: 'telegraph', delay: FALL, duration: 0, damage: 0 });
  const dx = tx - e.x;
  const dy = ty - e.y;
  ctx.shoot(e, { proj: 'eb.oil', angle: Math.atan2(dy, dx), speed: Math.hypot(dx, dy) / FALL, damage: 10, tx, ty });
  ctx.fx('ember', e.x, e.y, { n: 3, c: P.dawn });
}

/** 샛별. 둘레를 날며 별똥(기름방울)을 떨군다. 소품을 날아 넘는다. */
export default defineEnemy({
  id: 'saetbyeol',
  name: { ko: '샛별' },
  blurb: { ko: '해보다 먼저 뜬다. 날면서 별똥을 떨군다.' },
  lore: [{ ko: '새벽이 온다는 소식을 맨 먼저 들고 온다.' }, { ko: '반가운 소식은 아니다.' }],
  tier: 'grunt',
  look: {
    body: 'hen',
    size: 24,
    palette: { body: P.henWhite, eye: P.dawn },
    comb: 'spike',
    tail: 'fan',
    eye: 'glow',
    beak: 'short',
    pattern: 'solid',
    extras: [{ kind: 'halo', color: P.dawn, amount: 0.5 }],
    aura: { kind: 'glow', color: P.dawn },
    gait: 0.9,
  },
  hp: 26,
  speed: 100,
  radius: 12,
  mass: 0.6,
  touch: 6,
  xp: 3,
  move: { kind: 'orbit', radius: 260 },
  attacks: [{ kind: 'script', cooldown: 3.6, warmup: 1.5, range: [0, 420], windup: 0.5, recover: 0.3, run: starfall }],
  flying: true,
});
