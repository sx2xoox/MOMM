import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import { DT } from '@/sim/types';
import type { BossCtx, Enemy, WorldView } from '@/sim/types';
import { bossOf } from '../bosses/_kit';

/**
 * 곁알 — 큰 알에 붙어 껍질 노릇을 하는 빈 알 (docs/plan/bosses.md 7장 「곁닭 — 곁알」, 14.3). 무정란과 첫닭이 쓴다.
 * 고리(ring) 하나에 여덟 칸(i = 0..7)이 있고, 칸 i 의 자리는 가운데 + 115 × (cos, sin)(i × π/4 + φ) 다.
 * φ = phi0 + ω × (time − t0). 우두머리가 ω 를 바꿀 때마다 spin() 으로 phi0 · t0 를 다시 적는다.
 * 가운데는 우두머리 b.data 의 ga_ax:<ring> · ga_ay:<ring> 이 있으면 그 점, 없으면 우두머리 자리다(첫닭은 홰마다 적는다).
 * 깨지면 b.data['ga_open:' + (ring × 8 + i)] 에 그때를 적는다. 다시 굳히는 셈은 우두머리가 한다.
 * 세울 때는 sprout() 를 쓴다: 칸 번호를 우두머리 b.data 에 잠깐 적어 두면 onSpawn 이 제 data 로 옮겨 간다.
 * 엔진은 곁알을 무게 10만으로 둔다(밀리지 않는다). 밤손님의 탄은 곁알에서 멈춘다(엔진이 맞는 닭에서 탄을 거둔다).
 */

/** 알 중심에서 곁알까지 */
export const SHELL_R = 115;
/** 한 고리의 칸 수와 한 칸의 너비 */
export const SLOTS = 8;
export const SLOT_ARC = (Math.PI * 2) / SLOTS;

export const GA = {
  phi0: (ring: number): string => `ga_phi0:${ring}`,
  w: (ring: number): string => `ga_w:${ring}`,
  t0: (ring: number): string => `ga_t0:${ring}`,
  ax: (ring: number): string => `ga_ax:${ring}`,
  ay: (ring: number): string => `ga_ay:${ring}`,
  open: (ring: number, i: number): string => `ga_open:${ring * SLOTS + i}`,
  /** sprout 가 잠깐 적어 두는 칸 */
  nextI: 'ga_next_i',
  nextRing: 'ga_next_ring',
} as const;

/** 곁알을 거느린 우두머리 */
export function shellOwner(world: WorldView): Enemy | null {
  return bossOf(world);
}

/** 고리의 지금 φ */
export function phiOf(d: Record<string, number>, ring: number, t: number): number {
  return (d[GA.phi0(ring)] ?? 0) + (d[GA.w(ring)] ?? 0) * (t - (d[GA.t0(ring)] ?? t));
}

/** 고리의 가운데 */
export function centerOf(b: Enemy, ring: number): { x: number; y: number } {
  const ax = b.data[GA.ax(ring)];
  const ay = b.data[GA.ay(ring)];
  return ax !== undefined && ay !== undefined ? { x: ax, y: ay } : { x: b.x, y: b.y };
}

/** 칸 i 의 t 때 자리 */
export function spotOf(b: Enemy, ring: number, i: number, t: number): { x: number; y: number } {
  const c = centerOf(b, ring);
  const a = i * SLOT_ARC + phiOf(b.data, ring, t);
  return { x: c.x + Math.cos(a) * SHELL_R, y: c.y + Math.sin(a) * SHELL_R };
}

/** 고리의 ω 를 바꾼다. 지금 φ 를 이어 받으므로 곁알이 튀지 않는다 */
export function spin(b: Enemy, ring: number, w: number, t: number): void {
  const d = b.data;
  d[GA.phi0(ring)] = phiOf(d, ring, t);
  d[GA.t0(ring)] = t;
  d[GA.w(ring)] = w;
}

/** 칸 i 에 곁알을 세운다(spawnT 동안 돋는다). 세워졌으면 그 곁알 */
export function sprout(ctx: BossCtx, ring: number, i: number, spawnT: number): Enemy | null {
  const b = ctx.boss;
  const p = spotOf(b, ring, i, ctx.time + spawnT);
  b.data[GA.nextI] = i;
  b.data[GA.nextRing] = ring;
  const g = ctx.spawn('gyeotal', p.x, p.y, { spawnT });
  delete b.data[GA.nextI];
  delete b.data[GA.nextRing];
  return g;
}

/** 고리의 곁알을 칸 번호로(없는 칸은 null). 돋는 중인 곁알도 넣는다 */
export function shellOf(world: WorldView, ring: number): Array<Enemy | null> {
  const out: Array<Enemy | null> = new Array<Enemy | null>(SLOTS).fill(null);
  for (const e of world.enemies) {
    if (e.dead || e.defId !== 'gyeotal' || (e.data.ga_ring ?? 0) !== ring) continue;
    const i = e.data.ga_i;
    if (i !== undefined && i >= 0 && i < SLOTS) out[i] = e;
  }
  return out;
}

export default defineEnemy({
  id: 'gyeotal',
  name: { ko: '곁알' },
  blurb: { ko: '큰 알에 붙어 껍질 노릇을 하는 빈 알이다.' },
  lore: [{ ko: '하나를 깨면 그쪽이 열린다. 열린 쪽에서 뭔가가 쏜다.' }, { ko: '깨도 얼마 뒤에 다시 붙는다. 어디서 나는지는 모른다.' }],
  tier: 'grunt',
  look: {
    body: 'egg',
    size: 76,
    palette: { body: P.bone, mark: P.ash },
    pattern: 'speckled',
    extras: [{ kind: 'crack', amount: 0.5 }],
  },
  hp: 68,
  speed: 60,
  radius: 44,
  mass: 100000,
  touch: 8,
  xp: 0,
  move: { kind: 'static' },
  noLeader: true,
  quietDeath: true,
  onSpawn(e, ctx) {
    const b = shellOwner(ctx.world);
    let i = b?.data[GA.nextI];
    const ring = b?.data[GA.nextRing] ?? 0;
    if (b !== null && i === undefined) {
      // sprout 를 거치지 않고 섰다: 우두머리 둘레에서 가장 가까운 칸을 제 칸으로 친다
      const c = centerOf(b, ring);
      const a = Math.atan2(e.y - c.y, e.x - c.x) - phiOf(b.data, ring, ctx.time);
      i = ((Math.round(a / SLOT_ARC) % SLOTS) + SLOTS) % SLOTS;
    }
    e.data.ga_i = i ?? 0;
    e.data.ga_ring = ring;
  },
  onTick(e, ctx) {
    const b = shellOwner(ctx.world);
    if (b === null || b.hp <= 0) {
      ctx.stop(e);
      return;
    }
    const p = spotOf(b, e.data.ga_ring ?? 0, e.data.ga_i ?? 0, ctx.time);
    const dist = Math.hypot(p.x - e.x, p.y - e.y);
    if (dist < 1) {
      ctx.stop(e);
      return;
    }
    // 고리를 따라간다. 밀렸거나 돋는 사이에 고리가 돌았으면 조금 서둘러 제자리로
    const v = Math.min(dist / DT, e.def.speed * (dist > 20 ? 2.5 : 1));
    ctx.moveToward(e, p.x, p.y, v / e.def.speed);
  },
  onDeath(e, ctx) {
    const b = shellOwner(ctx.world);
    if (b === null || b.hp <= 0) {
      // 알이 쓰러진 뒤 엔진이 걷을 때: 먼지만 인다
      ctx.fx('dust', e.x, e.y + 10, { s: 1.2, c: P.paperShade });
      return;
    }
    ctx.fx('shell', e.x, e.y - 20, { n: 10, s: 1.6, c: P.bone });
    ctx.fx('sfx', e.x, e.y, { str: 'egg_crack' });
    b.data[GA.open(e.data.ga_ring ?? 0, e.data.ga_i ?? 0)] = ctx.time;
  },
});
