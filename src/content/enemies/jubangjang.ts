import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';

/** 기름이 떨어지기까지(eb.oil 의 airtime). 전조 원도 이만큼 뜬다 */
const OIL_AIR = 0.85;

/** 표적이 선 자리(눈길을 끄는 아군이면 그 자리). 표적이 없으면 제자리 */
function spot(e: Enemy, ctx: EnemyCtx): { x: number; y: number } {
  const d = ctx.distToTarget(e);
  if (!Number.isFinite(d)) return { x: e.x, y: e.y };
  const a = ctx.aim(e);
  return { x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d };
}

/**
 * 기름 끼얹기. 떨어질 자리 셋: A 표적이 선 자리 · B 표적이 가는 쪽으로 0.6초 앞(A 에서 140 안) · C A 에서 110 떨어진 아무 쪽.
 * 자리마다 전조 원을 깔고 기름방울을 던진다(0.2초 간격). 불 장판 셋이 3.5초 남는다.
 */
function* splashOil(e: Enemy, ctx: EnemyCtx): Script {
  const A = spot(e, ctx);
  const t = ctx.target(e);
  let bx = 0;
  let by = 0;
  // 눈길을 끄는 아군을 겨누고 있으면 앞질러 보지 않는다
  if (t !== null && Math.hypot(t.x - A.x, t.y - A.y) < 1) {
    bx = t.vx * 0.6;
    by = t.vy * 0.6;
    const L = Math.hypot(bx, by);
    if (L > 140) {
      bx = (bx / L) * 140;
      by = (by / L) * 140;
    }
  }
  const c = ctx.rng.angle();
  const drops = [A, { x: A.x + bx, y: A.y + by }, { x: A.x + Math.cos(c) * 110, y: A.y + Math.sin(c) * 110 }];
  for (let i = 0; i < drops.length; i++) {
    const p = drops[i]!;
    ctx.zone(e, { x: p.x, y: p.y, shape: { kind: 'circle', r: 56 }, visual: 'telegraph', delay: OIL_AIR, duration: 0, damage: 0 });
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    const dist = Math.hypot(p.x - e.x, p.y - e.y);
    ctx.shoot(e, { proj: 'eb.oil', angle: a, speed: Math.max(60, dist / OIL_AIR), damage: 8, tx: p.x, ty: p.y });
    if (i < drops.length - 1) yield 0.2;
  }
}

/** 칼금 하나: 주방장 → 표적 방향(u)에 수직으로 360 길게 긋는다 */
function cut(e: Enemy, ctx: EnemyCtx, cx: number, cy: number, a: number, along: number, delay: number): void {
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  const nx = -uy;
  const ny = ux;
  ctx.zone(e, {
    x: cx + ux * along - nx * 180,
    y: cy + uy * along - ny * 180,
    angle: a + Math.PI / 2,
    shape: { kind: 'line', len: 360, width: 30 },
    visual: 'slam',
    delay,
    duration: 0,
    damage: 12,
  });
}

/**
 * 도마질. 칼금 다섯을 한꺼번에 깔고 주방장 쪽부터 차례로 터뜨린다. 다섯째가 터지는 틱에 그 사이사이를 넷으로 다시 썬다.
 * 칼금 사이 빈 띠는 54 다. 첫 판에서 띠에 서 있었다면 둘째 판에서는 그 자리가 칼금이니 반 칸(42) 옮긴다. 주방장은 서 있는다.
 */
function* chop(e: Enemy, ctx: EnemyCtx): Script {
  const a = ctx.aim(e);
  const C = spot(e, ctx);
  for (let i = 0; i < 5; i++) cut(e, ctx, C.x, C.y, a, -168 + 84 * i, 0.6 + 0.16 * i);
  yield 1.24;
  for (let j = 0; j < 4; j++) cut(e, ctx, C.x, C.y, a, -126 + 84 * j, 0.5 + 0.16 * j);
  yield 0.98;
}

/** 주방장. 이경의 사냥감. 바닥을 도마 삼아 썬다. 칼금 사이에 서면 산다. */
export default defineEnemy({
  id: 'jubangjang',
  name: { ko: '주방장' },
  blurb: { ko: '칼질이 빠르다. 도마가 누구인지는 곧 안다.' },
  lore: [{ ko: '골목의 솥은 전부 이 닭이 불을 넣었다.' }, { ko: '동족을 튀긴다는 말에는 대꾸하지 않는다.' }],
  tier: 'elite',
  look: {
    body: 'fat',
    size: 60,
    palette: { body: P.henWhite },
    comb: 'droop',
    wattle: true,
    tail: 'stub',
    eye: 'angry',
    beak: 'hook',
    pattern: 'solid',
    extras: [
      { kind: 'bandana', color: P.paperLit },
      { kind: 'wingBlade', color: P.ash, amount: 0.9 },
      { kind: 'scarf', color: P.paperAged },
    ],
    gait: 0.2,
  },
  hp: 520,
  speed: 56,
  radius: 26,
  mass: 5,
  touch: 13,
  xp: 40,
  move: { kind: 'chase' },
  attacks: [
    // 꼬치 꿰기
    {
      kind: 'shoot',
      cooldown: 3.6,
      range: [200, 520],
      windup: 0.5,
      recover: 0.3,
      pattern: { shape: 'aimed', proj: 'eb.skewer', count: 3, spread: 0.24, speed: 400, damage: 9, repeat: 2, interval: 0.35 },
    },
    // 기름 끼얹기
    { kind: 'script', cooldown: 6, warmup: 2, range: [120, 480], windup: 0.6, recover: 0.4, run: splashOil },
    // 도마질 (글로 읽는 공격)
    { kind: 'script', cooldown: 8, warmup: 3, range: [0, 520], windup: 0.8, recover: 0.9, run: chop },
  ],
});
