import { clamp } from '@/content/_lib/common';
import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';

/** 가는 길을 내다보는 시간 · 그 자리가 선 자리에서 벗어날 수 있는 거리 */
const LEAD = 0.8;
const LEAD_MAX = 160;
/** 떨어질 자리의 전조 원. 양념 덩이가 떨어지는 때(0.9초)에 맞춰 끝난다 */
const MARK_R = 44;
const FALL = 0.9;
/** 떨어질 자리가 벽 밖으로 나가지 않게 */
const EDGE = 24;

/**
 * 양념 던지기. 떨어질 자리 둘: A = 표적이 선 자리, B = A + 표적 속도 × 0.8초(A 에서 160 안으로 자른다).
 * 두 자리에 전조 원을 깔고 같은 순간 양념 덩이를 하나씩 던진다. 하나는 선 자리에, 하나는 가는 길에 떨어진다.
 */
function* fling(e: Enemy, ctx: EnemyCtx): Script {
  const t = ctx.target(e);
  if (t === null) return;
  let dx = t.vx * LEAD;
  let dy = t.vy * LEAD;
  const d = Math.hypot(dx, dy);
  if (d > LEAD_MAX) {
    dx = (dx / d) * LEAD_MAX;
    dy = (dy / d) * LEAD_MAX;
  }
  const hw = ctx.world.arena.w / 2 - EDGE;
  const hh = ctx.world.arena.h / 2 - EDGE;
  const spots = [
    { x: t.x, y: t.y },
    { x: clamp(t.x + dx, -hw, hw), y: clamp(t.y + dy, -hh, hh) },
  ];
  for (const s of spots) {
    ctx.zone(e, { x: s.x, y: s.y, shape: { kind: 'circle', r: MARK_R }, visual: 'telegraph', delay: FALL, duration: 0, damage: 0 });
    const far = Math.hypot(s.x - e.x, s.y - e.y);
    ctx.shoot(e, { proj: 'eb.sauce', angle: Math.atan2(s.y - e.y, s.x - e.x), speed: far / FALL, damage: 6, tx: s.x, ty: s.y });
  }
}

/** 양념. 거리를 두고 양념 두 덩이를 던진다. 떨어진 자리는 피해 없이 5초 동안 발을 붙든다 */
export default defineEnemy({
  id: 'yangnyeom',
  name: { ko: '양념' },
  blurb: { ko: '양념을 던진다. 밟으면 발이 안 떨어진다.' },
  lore: [{ ko: '후라이드와는 한 솥에서 나왔다.' }, { ko: '사이가 좋은지는 반반이다.' }],
  tier: 'grunt',
  look: {
    body: 'hen',
    size: 30,
    palette: { body: P.glaze, mark: P.persimmon },
    comb: 'single',
    tail: 'fan',
    eye: 'angry',
    beak: 'short',
    pattern: 'glaze',
    gait: 0.4,
  },
  hp: 32,
  speed: 66,
  radius: 13,
  mass: 1,
  touch: 8,
  xp: 3,
  move: { kind: 'keepRange', min: 260, max: 400 },
  attacks: [{ kind: 'script', cooldown: 3.8, warmup: 1.5, range: [180, 480], windup: 0.6, recover: 0.4, run: fling }],
});
