/**
 * 알 셋(품은알 · 맏이알 · 왕란)이 함께 쓰는 것. docs/plan/bosses.md 3장 「알은 깨지 않으면 깬다」.
 * 이름이 밑줄로 시작해서 자동 등록에서 빠진다. 알 파일 셋과 알할멈이 여기서 가져다 쓴다.
 */
import type { Color } from '@/render/look';
import { P } from '@/render/palette';
import type { AttackSpec, Enemy, EnemyCtx, SpawnOpts, WorldView } from '@/sim/types';
import { bossOf } from '../bosses/_kit';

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
 * 깨어나기 시계. 자폭(burst)의 전조 원만 빌려 쓴다: quiet 라서 다 차도 치지 않고 터지지도 않고 쓰러지기만 한다.
 * 사거리를 싸움터 전부로 열고 warmup 을 0 으로 두어, 놓이자마자 시계가 간다. 한 번 쓰면 다시 쓸 일이 없다(cooldown 99).
 */
export function hatchClock(windup: number, radius: number): AttackSpec {
  return { kind: 'burst', cooldown: 99, range: [0, 99999], windup, fuse: EGG_FUSE, radius, damage: 0, warmup: 0, quiet: true };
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

/**
 * 산 알을 처치 없이 모두 거둔다(ctx.expire). 우두머리가 쓰러지는 연출 끝에 부른다: 엔진이 남은 닭을 쓰러뜨릴 때
 * 알이 처치 · 낟알로 세지 않게. 껍데기는 알의 onDeath 가 흩고, 우두머리가 쓰러지는 중이라 새끼는 나오지 않는다
 */
export function expireEggs(ctx: EnemyCtx): void {
  for (const e of ctx.world.enemies) if (!e.dead && EGG_IDS.includes(e.defId)) ctx.expire(e);
}

/** 새끼가 나올 무리(알이 무리에 있었으면 그 무리, 아니면 없음) */
export function brood(e: Enemy): SpawnOpts {
  return e.flockId >= 0 ? { flockId: e.flockId, spawnT: 0.3 } : { spawnT: 0.3 };
}
