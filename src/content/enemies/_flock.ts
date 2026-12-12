/**
 * 서열 도우미 (docs/plan/enemies.md 0장). 서열을 읽는 닭들이 함께 쓴다.
 * 이름이 밑줄로 시작해서 자동 등록에서 빠진다. 쓰는 닭 파일에서 import 한다:
 *   import { flockWatch, free, sinceLost } from './_flock';
 * 전부 EnemyCtx 와 e.data 만 쓴다. 도우미가 e.data 에 적는 칸은 fw_ 로 시작한다(fw_t · fw_lid · fw_lost).
 *
 * 엔진이 이미 해 주는 것(다시 만들지 않는다): 대장이 쓰러지면 무리 전체 기절 0.8초 + 밖으로 튕김,
 * 1.6초 뒤 다음 서열이 물려받아 체력 ×1.5 · 크기 ×1.12 · 수식어 하나.
 * onTick 은 등장 중이거나 기절 · 빙결 중에는 불리지 않는다. 그래서 "대장을 잃었다"는 기절이 풀리는 틱에 알게 된다.
 */
import type { Enemy, EnemyCtx, WorldView } from '@/sim/types';

/** led 대장이 그대로 있다 · lost 방금 사라졌다 · none 계속 없다 · crowned 새 대장이 섰다 */
export type FlockNews = 'led' | 'lost' | 'none' | 'crowned';

const WATCH_EVERY = 0.2;

/** 같은 무리의 살아 있는 대장. 자기 자신일 수 있다. 무리가 없거나 대장이 없으면 null */
export function leaderOf(e: Enemy, world: WorldView): Enemy | null {
  if (e.flockId < 0) return null;
  if (e.leader && !e.dead) return e;
  const all = world.enemies;
  for (let i = 0; i < all.length; i++) {
    const o = all[i];
    if (o !== undefined && o.flockId === e.flockId && o.leader && !o.dead) return o;
  }
  return null;
}

/**
 * 0.2초마다 대장을 다시 찾아 달라진 점을 알려 준다(그 사이에는 앞서 본 대로 led / none).
 * 시계는 e.data.fw_t, 마지막으로 본 대장 id 는 e.data.fw_lid(없으면 −1). lost 를 낸 때를 e.data.fw_lost 에 적는다.
 * 처음 부를 때는 led 아니면 none 이다. 무리가 없는 닭은 늘 led 다.
 */
export function flockWatch(e: Enemy, ctx: EnemyCtx): FlockNews {
  if (e.flockId < 0) return 'led';
  const d = e.data;
  const had = d.fw_lid;
  if (had !== undefined && ctx.time < (d.fw_t ?? 0)) return had >= 0 ? 'led' : 'none';
  d.fw_t = ctx.time + WATCH_EVERY;
  const now = leaderOf(e, ctx.world);
  const id = now !== null ? now.id : -1;
  d.fw_lid = id;
  if (had === undefined) return id >= 0 ? 'led' : 'none';
  if (had >= 0 && id < 0) {
    d.fw_lost = ctx.time;
    return 'lost';
  }
  if (id >= 0 && id !== had) return 'crowned';
  return id >= 0 ? 'led' : 'none';
}

/** flockWatch 가 lost 를 낸 뒤 흐른 시간. 잃은 적이 없으면 Infinity */
export function sinceLost(e: Enemy, ctx: EnemyCtx): number {
  const at = e.data.fw_lost;
  return at === undefined ? Infinity : ctx.time - at;
}

/** 같은 무리의 살아 있는 다른 닭 가운데 r 안에 있는 것(새 배열. 등장 중인 닭은 빠진다) */
export function flockmates(e: Enemy, world: WorldView, r: number): Enemy[] {
  const out: Enemy[] = [];
  if (e.flockId < 0) return out;
  for (const o of world.enemiesInCircle(e.x, e.y, r, [])) {
    if (o !== e && !o.dead && o.flockId === e.flockId) out.push(o);
  }
  return out;
}

/**
 * 지금 걸음을 덮어써도 되는가: 걷거나 서 있다. 날짐승(e.flying)은 fly · burrow 도 친다
 * (엔진은 날짐승이 움직이면 fly 로 두고, 땅닭은 그것을 burrow 로 바꿔 둔다).
 * 전조 · 공격 · 울음 중, 등장 중, 기절 · 빙결 중에는 거짓이다.
 */
export function free(e: Enemy): boolean {
  if (e.spawnT > 0) return false;
  const a = e.anim;
  const moving = a === 'walk' || a === 'idle' || (e.flying && (a === 'fly' || a === 'burrow'));
  if (!moving) return false;
  const s = e.statuses;
  return !((s.stun !== undefined && s.stun.t > 0) || (s.freeze !== undefined && s.freeze.t > 0));
}
