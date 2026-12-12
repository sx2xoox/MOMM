import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';
import { flockmates, free } from './_flock';

/** 헛기침이 닿는 거리 · 날려 보내는 닭 수 · 선이 터지기까지 · 날려 보내는 힘(초당 e⁻⁵ 로 줄어 360 을 간다) */
const REACH = 520;
const MOST = 10;
const FUSE = 0.7;
const FLING = 1800;

/**
 * 헛기침. 둘레의 같은 무리 가운데 걷거나 선 닭 열까지(표적에 가까운 순), 그 닭에서 표적이 선 자리로 선 장판을 깔고
 * 0.7초 뒤 선을 따라 날려 보낸다. 맞는 판정은 선 장판이 하고, 날아가는 닭은 그 그림이다.
 * 선은 전부 표적이 서 있던 한 점으로 모이니 옆으로 비켜서면 다 빗나간다.
 */
function* cough(e: Enemy, ctx: EnemyCtx): Script {
  const t = ctx.target(e);
  if (t === null) return;
  const tx = t.x;
  const ty = t.y;
  const near = flockmates(e, ctx.world, REACH)
    .filter(free)
    .sort((a, b) => Math.hypot(a.x - tx, a.y - ty) - Math.hypot(b.x - tx, b.y - ty))
    .slice(0, MOST);
  if (near.length === 0) return;
  // 닭은 틱을 넘겨 쥐지 않는다: id 와 방향만 적어 두고 0.7초 뒤에 다시 찾는다
  const fly: Array<{ id: number; a: number }> = [];
  for (const m of near) {
    const a = Math.atan2(ty - m.y, tx - m.x);
    ctx.zone(e, { x: m.x, y: m.y, angle: a, shape: { kind: 'line', len: 380, width: 26 }, visual: 'slam', delay: FUSE, duration: 0, damage: 10 });
    fly.push({ id: m.id, a });
  }
  ctx.fx('ring', e.x, e.y, { s: 60, c: P.dawn });
  yield FUSE;
  for (const f of fly) {
    const m = ctx.world.getEnemy(f.id);
    if (m === null || m.dead) continue;
    // 굳은 닭(기절 · 빙결)은 날아가지 않는다
    if ((m.statuses.stun?.t ?? 0) > 0 || (m.statuses.freeze?.t ?? 0) > 0) continue;
    ctx.impulse(m, Math.cos(f.a), Math.sin(f.a), FLING);
    ctx.fx('dust', m.x, m.y);
  }
}

/**
 * 양반닭. 직접 치지 않고 무리 뒤에서 헛기침으로 무리를 표적에게 날려 보낸다.
 * 경의 무리 표에서 대장으로만 나온다. 앞에는 호위가 막아서고, 곁에는 학동이 쌓여 있다.
 */
export default defineEnemy({
  id: 'yangbandak',
  name: { ko: '양반닭' },
  blurb: { ko: '직접 하는 일이 없다. 헛기침은 한다.' },
  lore: [{ ko: '헛기침 한 번에 무리가 한꺼번에 달려든다.' }, { ko: '양반닭이 쓰러지면 달려들 까닭도 없어진다.' }],
  tier: 'heavy',
  look: {
    body: 'rooster',
    size: 40,
    palette: { body: P.henWhite, tail: P.henGrey },
    comb: 'single',
    wattle: true,
    tail: 'long',
    eye: 'closed',
    beak: 'long',
    pattern: 'solid',
    extras: [
      { kind: 'gat', color: P.henBlack, amount: 0.7 },
      { kind: 'scarf', color: P.paperAged },
    ],
    gait: 0.1,
  },
  hp: 70,
  speed: 46,
  radius: 16,
  mass: 1.8,
  touch: 8,
  xp: 7,
  move: { kind: 'keepRange', min: 320, max: 460 },
  attacks: [{ kind: 'script', cooldown: 6.5, warmup: 2.5, range: [0, 640], windup: 0.9, run: cough }],
});
