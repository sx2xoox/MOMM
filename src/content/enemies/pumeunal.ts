import type { Color } from '@/render/look';
import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { AttackSpec, Enemy, EnemyCtx, SpawnOpts, WorldView } from '@/sim/types';
import { enemyEvery } from '../_lib/clock';
import { bossOf } from '../bosses/_kit';

// ── 알 셋(품은알 · 맏이알 · 왕란)이 함께 쓰는 것 ─────────────────────────────
// docs/plan/bosses.md 3장 「알은 깨지 않으면 깬다」. 맏이알 · 왕란 파일과 알할멈이 여기서 가져다 쓴다.

/** 깨어나기 직전에 알이 떠는 시간(burst 의 fuse). 엔진이 까는 전조 원은 windup + fuse 동안 차오른다: 부화 시계다 */
export const EGG_FUSE = 1.5;

/** 우두머리가 낳는 알의 id */
export const EGG_IDS: readonly string[] = ['pumeunal', 'majial', 'wangnan'];

/** 싸움터에 산 알의 수 */
export function eggsAlive(world: WorldView): number {
  let n = 0;
  for (const e of world.enemies) if (!e.dead && EGG_IDS.includes(e.defId)) n++;
  return n;
}

/**
 * 깨어나기 시계. 닭이 스스로 쓰러지는 길은 burst 하나뿐이라 피해 0 의 자폭으로 만든다.
 * 사거리를 싸움터 전부로 열고 warmup 을 0 으로 두어, 놓이자마자 시계가 간다. 한 번 쓰면 다시 쓸 일이 없다(cooldown 99).
 */
export function hatchClock(windup: number, radius: number): AttackSpec {
  return { kind: 'burst', cooldown: 99, range: [0, 99999], windup, fuse: EGG_FUSE, radius, damage: 0, warmup: 0 };
}

/**
 * onTick: 시계가 도는 동안 알은 가만히 있는다. 엔진은 windup 내내 떠는 몸짓을 주니 idle 로 덮고,
 * 마지막 fuse 동안만 떨게 둔다(그때는 엔진이 몸짓을 새로 건다). windup 이 시작된 때는 e.data.egg_w0.
 */
export function eggStill(e: Enemy, ctx: EnemyCtx, windup: number): void {
  if (e.anim !== 'windup') return;
  const d = e.data;
  if (d.egg_w0 === undefined) d.egg_w0 = ctx.time;
  if (ctx.time < d.egg_w0 + windup - 1e-6) ctx.setAnim(e, 'idle');
}

/** onHurt: 맞아서 깨졌으면 적어 두고 true (시간이 차서 터진 것과 가른다) */
export function eggBroken(e: Enemy): boolean {
  if (e.hp > 0 || e.data.egg_broken === 1) return false;
  e.data.egg_broken = 1;
  return true;
}

/**
 * onDeath: 껍데기를 흩고, 새끼가 나와도 되면 true.
 * 맞아서 깨졌거나 곯았거나, 우두머리가 없거나 쓰러지는 중(hp ≤ 0)이면 아무것도 나오지 않는다
 * (우두머리가 쓰러지면 엔진이 남은 알을 전부 깬다. 그때 깨어나면 안 된다).
 */
export function eggHatches(e: Enemy, ctx: EnemyCtx, shell: Color): boolean {
  const s = e.def.look.size / 24;
  ctx.fx('shell', e.x, e.y, { n: Math.round(4 + 3 * s), s, c: shell });
  if (e.data.egg_rot === 1) {
    ctx.fx('dust', e.x, e.y, { s: 0.9, c: P.ashDark });
    return false;
  }
  if (e.data.egg_broken === 1) return false;
  const b = bossOf(ctx.world);
  return b !== null && b.hp > 0;
}

/** 새끼가 나올 무리(알이 무리에 있었으면 그 무리, 아니면 없음) */
export function brood(e: Enemy): SpawnOpts {
  return e.flockId >= 0 ? { flockId: e.flockId, spawnT: 0.3 } : { spawnT: 0.3 };
}

// ── 품은알 ─────────────────────────────────────────────────────────────────

const HATCH = 7.5;

/** 제 무리에 산 맏이알이나 산 암탉이 있는가. 없으면 이 배는 곯는다 */
function sitting(e: Enemy, world: WorldView): boolean {
  for (const o of world.enemies) {
    if (!o.dead && o.flockId === e.flockId && (o.defId === 'majial' || o.defId === 'amtak')) return true;
  }
  return false;
}

/**
 * 품은알 (docs/plan/bosses.md 3장, 곁닭). 알할멈이 한 배로 낳는 알이다. 7.5 + 1.5초 동안 두면 병아리가 나온다.
 * 서열: 0.2초마다 제 무리를 본다. 산 맏이알도 산 암탉도 없으면 곯는다(e.data.egg_rot):
 * 곯은 알은 0.6초마다 잿빛 먼지를 내고, 시간이 차도 아무것도 낳지 않는다. 무리 없이 떨어진 알(알비)은 곯지 않는다.
 * 기절 · 빙결을 받지 않는다(무리가 굳어도 시계는 간다).
 */
export default defineEnemy({
  id: 'pumeunal',
  name: { ko: '품은알' },
  blurb: { ko: '깨지 않고 두면 병아리가 나온다.' },
  lore: [{ ko: '맏이알이 깨지면 곯아서 빈 껍데기만 남는다.' }, { ko: '할멈은 알마다 이름을 붙였다. 다 같은 이름이다.' }],
  tier: 'fodder',
  look: {
    body: 'egg',
    size: 24,
    palette: { body: P.henCream, mark: P.henBrown },
    pattern: 'speckled',
    gait: 0,
  },
  hp: 12,
  speed: 0,
  radius: 12,
  mass: 6,
  touch: 0,
  xp: 0,
  move: { kind: 'static' },
  noLeader: true,
  quietDeath: true,
  immune: ['stun', 'freeze'],
  attacks: [hatchClock(HATCH, 28)],
  onTick(e, ctx) {
    eggStill(e, ctx, HATCH);
    const d = e.data;
    if (d.egg_rot !== 1 && e.flockId >= 0 && enemyEvery(e, ctx, 'pumeunal', 0.2) && !sitting(e, ctx.world)) d.egg_rot = 1;
    if (d.egg_rot === 1 && enemyEvery(e, ctx, 'pumeunal_rot', 0.6)) ctx.fx('dust', e.x, e.y - 6, { s: 0.6, c: P.ashDark });
  },
  onHurt(e) {
    eggBroken(e);
  },
  onDeath(e, ctx) {
    if (eggHatches(e, ctx, P.henCream)) ctx.spawn('byeongari', e.x, e.y, brood(e));
  },
});
