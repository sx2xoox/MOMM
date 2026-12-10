/**
 * 서열을 읽는 닭들이 함께 쓰는 도우미. 자동 등록 대상이 아니다 — 필요한 닭 파일에서 import 한다.
 * 전부 EnemyCtx 와 e.data 만 쓴다.
 *
 * 엔진이 이미 해 주는 것(다시 만들지 않는다): 대장이 쓰러지면 무리 전체 기절 0.8초 + 밖으로 튕김,
 * 1.6초 뒤 다음 서열이 물려받아 체력 ×1.5 · 크기 ×1.12 · 수식어 하나.
 * onTick 은 등장 연출 중이거나 기절·빙결 중에는 불리지 않는다 — 그래서 "대장을 잃었다"는 기절이 풀리는 틱에 알게 된다.
 */
import type { Enemy, EnemyCtx, WorldView } from '@/sim/types';

export type FlockNews = 'led' | 'lost' | 'none' | 'crowned';

const WATCH_EVERY = 0.2;

/** 같은 무리의 살아 있는 대장. 자기 자신일 수 있다. 없으면 null */
export function leaderOf(e: Enemy, world: WorldView): Enemy | null {
  if (e.flockId < 0) return null;
  if (e.leader && !e.dead) return e;
  const all = world.enemies;
  for (let i = 0; i < all.length; i++) {
    const o = all[i];
    if (o.flockId === e.flockId && o.leader && !o.dead) return o;
  }
  return null;
}

/**
 * 0.2초마다 대장을 다시 찾아 달라진 점을 알려 준다.
 *  led 대장이 그대로 있다 · lost 방금 사라졌다 · none 계속 없다 · crowned 새 대장이 섰다
 * 무리가 없는 닭은 늘 led 다.
 */
export function flockWatch(e: Enemy, ctx: EnemyCtx): FlockNews {
  if (e.flockId < 0) return 'led';
  const d = e.data;
  const had = d.fw_lid ?? -2;
  if (had !== -2 && ctx.time < (d.fw_t ?? 0)) return had >= 0 ? 'led' : 'none';
  d.fw_t = ctx.time + WATCH_EVERY;
  const now = leaderOf(e, ctx.world);
  const id = now !== null ? now.id : -1;
  d.fw_lid = id;
  if (had === -2) return id >= 0 ? 'led' : 'none';
  if (had >= 0 && id < 0) {
    d.fw_lost = ctx.time;
    return 'lost';
  }
  if (id >= 0 && id !== had) return 'crowned';
  return id >= 0 ? 'led' : 'none';
}

/** 대장을 잃은 뒤 흐른 시간. 잃은 적이 없으면 Infinity */
export function sinceLost(e: Enemy, ctx: EnemyCtx): number {
  const at = e.data.fw_lost;
  return at === undefined ? Infinity : ctx.time - at;
}

/** 같은 무리의 살아 있는 다른 닭 가운데 r 안에 있는 것 */
export function flockmates(e: Enemy, world: WorldView, r: number): Enemy[] {
  const out: Enemy[] = [];
  if (e.flockId < 0) return out;
  const near = world.enemiesInCircle(e.x, e.y, r);
  for (const o of near) if (o !== e && o.flockId === e.flockId && !o.dead) out.push(o);
  return out;
}

/** 지금 걸음을 덮어써도 되는가: 걷거나 서 있고, 굳어 있지 않고, 등장이 끝났다 */
export function free(e: Enemy): boolean {
  if (e.spawnT > 0 || (e.anim !== 'walk' && e.anim !== 'idle')) return false;
  const s = e.statuses;
  return !((s.stun !== undefined && s.stun.t > 0) || (s.freeze !== undefined && s.freeze.t > 0));
}
