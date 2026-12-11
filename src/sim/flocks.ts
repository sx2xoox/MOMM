/**
 * 무리와 서열.
 *
 * 닭은 무리로 나오고 서열 0 이 대장이다. 대장이 쓰러지면 무리 전체가 잠깐 굳고 흩어지며,
 * 1.6초 뒤 살아 있는 다음 서열이 대장을 물려받는다 — 더 세지고 수식어가 붙는다.
 * 무리에 하나만 남았으면 아무도 물려받지 않는다.
 *
 * 깃발: quickHeir 는 굳기 0.8 → 0.4초, 물려받기 1.6 → 0.9초.
 * twoLeaders 는 대장 자리가 둘이다(director.ts 가 넷 이상 무리의 서열 0 · 1 을 세운다).
 * 어느 대장이 쓰러져도 무리가 굳고, 물려받기는 다음 서열부터 빈 자리를 채운다. 살아 있는 닭이 셋 이상이면 대장이 둘이 되게 채운다.
 */
import { Affixes } from './registry';
import { DT } from './types';
import type { AffixDef } from './types';
import type { Flock, SimEnemy } from './internal';
import { applyStatus, BY_SELF } from './damage';
import { hasFlag } from './mods';
import { affixHpMul, specDepthHp } from './run/scaling';
import type { World } from './world';

export const PROMOTE_DELAY = 1.6;
const LEADER_DOWN_STUN = 0.8;
/** 금세 추스름(quickHeir, 깊이 16) */
export const QUICK_PROMOTE_DELAY = 0.9;
const QUICK_DOWN_STUN = 0.4;
/** 두 대장: 살아 있는 닭이 이만큼 이상이면 대장 자리가 둘이다 */
const TWO_LEADERS_ALIVE = 3;
const SCATTER_SPEED = 150;
const PROMOTE_HP = 1.5;
const PROMOTE_SCALE = 1.12;
const MAX_AFFIXES = 4;

export function newFlock(w: World): Flock {
  const f: Flock = { id: w.nextFlockId++, members: [], usurps: 0, promoteT: -1, alive: 0 };
  w.flocks.push(f);
  return f;
}

export function joinFlock(f: Flock, e: SimEnemy): void {
  e.flock = f;
  e.flockId = f.id;
  e.rank = f.members.length;
  f.members.push(e);
  f.alive++;
}

/** 수식어 하나를 붙인다: 배율을 곱하고 onSpawn 을 부른다 */
export function applyAffix(w: World, e: SimEnemy, def: AffixDef): void {
  if (e.affixes.indexOf(def.id) >= 0) return;
  e.affixes.push(def.id);
  e.affixDefs.push(def);
  if (def.hpMul !== undefined) {
    // 깊이 몫과는 곱하지 않고 더한다 (scaling.ts affixHpMul)
    const k = affixHpMul(def.hpMul, w.spec !== null ? specDepthHp(w.spec) : 1);
    e.maxHp *= k;
    e.hp *= k;
  }
  if (def.speedMul !== undefined) e.baseSpeed *= def.speedMul;
  if (def.damageMul !== undefined) e.dmgMul *= def.damageMul;
  if (def.scaleMul !== undefined) {
    e.scale *= def.scaleMul;
    e.radius = e.def.radius * e.scale;
  }
  if (def.onSpawn !== undefined) def.onSpawn(e, w.ectx);
}

/** 이 닭에게 붙일 수 있는 수식어: 아직 없고, 지금 깊이에서 나올 수 있는 것 */
export function eligibleAffixes(w: World, e: SimEnemy): AffixDef[] {
  const out: AffixDef[] = [];
  if (e.affixes.length >= MAX_AFFIXES) return out;
  for (const def of Affixes.all()) {
    if (e.affixes.indexOf(def.id) >= 0) continue;
    if (def.minDepth !== undefined && def.minDepth > w.depth) continue;
    out.push(def);
  }
  return out;
}

export function addRandomAffixes(w: World, e: SimEnemy, count: number): void {
  for (let i = 0; i < count; i++) {
    const pool = eligibleAffixes(w, e);
    if (pool.length === 0) return;
    applyAffix(w, e, w.rng.pick(pool));
  }
}

/** 대장이 쓰러졌다: 남은 무리가 굳고 밖으로 튕기며, 물려받을 시계가 돈다 */
export function leaderDown(w: World, f: Flock, leader: SimEnemy): void {
  w.emitShared('leaderDown', leader.x, leader.y, f.usurps, (leader.def.look.size * leader.scale) / 30, undefined, leader.id);
  const quick = hasFlag(w.mods, 'quickHeir');
  const stun = quick ? QUICK_DOWN_STUN : LEADER_DOWN_STUN;
  for (let i = 0; i < f.members.length; i++) {
    const m = f.members[i];
    if (m.dead || m === leader) continue;
    applyStatus(w, m, 'stun', 1, stun, 0, BY_SELF);
    const dx = m.x - leader.x;
    const dy = m.y - leader.y;
    const d = Math.hypot(dx, dy);
    if (d > 1e-3) {
      m.kx += ((dx / d) * SCATTER_SPEED) / m.mass;
      m.ky += ((dy / d) * SCATTER_SPEED) / m.mass;
    } else {
      const a = w.rng.angle();
      m.kx += (Math.cos(a) * SCATTER_SPEED) / m.mass;
      m.ky += (Math.sin(a) * SCATTER_SPEED) / m.mass;
    }
  }
  f.promoteT = f.alive >= 2 ? (quick ? QUICK_PROMOTE_DELAY : PROMOTE_DELAY) : -1;
  if (w.outbox.enabled) {
    w.outbox.flockEvents.push({ type: 'leaderDown', flockId: f.id, usurp: f.usurps, x: leader.x, y: leader.y });
  }
}

/** 대장이 소리 없이 빠졌다(스스로 사라짐): 무리는 굳지 않고, 물려받을 시계만 돈다 */
export function leaderLeft(w: World, f: Flock): void {
  if (f.promoteT >= 0) return;
  f.promoteT = f.alive >= 2 ? (hasFlag(w.mods, 'quickHeir') ? QUICK_PROMOTE_DELAY : PROMOTE_DELAY) : -1;
}

/** 빈 대장 자리를 서열 순으로 채운다. 보통은 한 자리, 두 대장이면 살아 있는 닭이 셋 이상일 때 두 자리 */
function promote(w: World, f: Flock): void {
  if (f.alive < 2) return;
  const seats = hasFlag(w.mods, 'twoLeaders') && f.alive >= TWO_LEADERS_ALIVE ? 2 : 1;
  let have = 0;
  for (let i = 0; i < f.members.length; i++) if (!f.members[i].dead && f.members[i].leader) have++;
  while (have < seats) {
    let next: SimEnemy | null = null;
    for (let i = 0; i < f.members.length; i++) {
      const m = f.members[i];
      if (!m.dead && !m.leader && m.fleeT <= 0 && m.def.noLeader !== true && m.bossRun === null) {
        next = m;
        break;
      }
    }
    if (next === null) return;
    raise(w, f, next);
    have++;
  }
}

function raise(w: World, f: Flock, next: SimEnemy): void {
  next.leader = true;
  next.promotions++;
  next.leaderGen = f.usurps + 1;
  next.maxHp *= PROMOTE_HP;
  next.hp = next.maxHp;
  next.scale *= PROMOTE_SCALE;
  next.radius = next.def.radius * next.scale;
  addRandomAffixes(w, next, 1 + Math.max(0, Math.round(w.mods.extraAffixes)));
  w.emitShared('promote', next.x, next.y, undefined, (next.def.look.size * next.scale) / 30, undefined, next.id);
  if (w.outbox.enabled) {
    w.outbox.flockEvents.push({
      type: 'promote',
      flockId: f.id,
      enemyId: next.id,
      maxHp: next.maxHp,
      scale: next.scale,
      affixes: next.affixes.slice(),
    });
  }
}

/** 물려받을 시계를 돌리고, 다 쓰러진 무리를 걷는다. 살아 있는 무리 수를 돌려준다 */
export function updateFlocks(w: World): number {
  const flocks = w.flocks;
  let k = 0;
  for (let i = 0; i < flocks.length; i++) {
    const f = flocks[i];
    if (f.alive <= 0) {
      f.members.length = 0;
      continue;
    }
    if (f.promoteT > 0) {
      f.promoteT -= DT;
      if (f.promoteT <= 0) {
        f.promoteT = -1;
        promote(w, f);
      }
    }
    flocks[k++] = f;
  }
  flocks.length = k;
  return k;
}
