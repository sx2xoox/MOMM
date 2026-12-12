/**
 * 줍는 것: 낟알·엽전·홍시·엿·폭죽·보따리·황금알·깃털.
 * 떨어뜨리는 것은 방장이 정한다. 줍는 것은 그 밤손님의 기기가 판정한다.
 */
import { P } from '@/render/palette';
import { DT } from './types';
import type { KillEvent, PickupKind } from './types';
import type { SimEnemy, SimPickup, SimPlayer, SimProp } from './internal';
import { F_RAW, healPlayer, playerHit } from './damage';
import { dispatch } from './build';
import { hasFlag } from './mods';
import type { World } from './world';

const XP_MERGE_ABOVE = 220;
const XP_HARD_CAP = 420;
const MERGE_RANGE = 140;
const COLLECT_DIST = 18;
const BOMB_RADIUS = 700;
const BOMB_DAMAGE = 150;
const BOMB_SOURCE = Object.freeze({ kind: 'env' as const, id: 'bomb' });
/** 알곡만(noFodderXp): 잔챙이(fodder) 밖의 닭이 떨구는 낟알 배율 */
export const NO_FODDER_XP_MUL = 1.3;
/** 장 없는 밤(noShops): 엽전 하나를 주우면 드는 낟알 */
export const NO_SHOPS_XP_PER_COIN = 2;
/** 울음 잔치(crowBounty): 울음이 끊긴 자리에 떨어지는 엽전과 낟알 */
export const CROW_BOUNTY_COINS = 3;
export const CROW_BOUNTY_XP = 5;

function fresh(): SimPickup {
  return { id: 0, kind: 'xp', x: 0, y: 0, px: 0, py: 0, value: 0, age: 0, towardId: -1, dead: false, vx: 0, vy: 0, pull: 0 };
}

/** 줍는 것 하나를 떨어뜨린다. pop = 튀어나오는 세기 */
export function spawnPickup(w: World, kind: PickupKind, x: number, y: number, value: number, pop = 90): SimPickup {
  const p = w.pickupPool.pop() ?? fresh();
  p.id = w.newId();
  p.kind = kind;
  p.x = p.px = x;
  p.y = p.py = y;
  p.value = value;
  p.age = 0;
  p.towardId = -1;
  p.dead = false;
  p.pull = 0;
  if (pop > 0) {
    const a = w.rng.angle();
    const s = w.rng.range(pop * 0.4, pop);
    p.vx = Math.cos(a) * s;
    p.vy = Math.sin(a) * s;
  } else {
    p.vx = 0;
    p.vy = 0;
  }
  w.pickups.push(p);
  if (kind === 'xp') w.xpAlive++;
  if (w.isHost && w.outbox.enabled) w.outbox.pickupSpawns.push({ id: p.id, kind, x, y, value });
  return p;
}

/** 낟알을 떨어뜨린다. 바닥에 너무 많으면 가까운 낟알에 합친다 */
export function dropXp(w: World, x: number, y: number, value: number): void {
  if (!(value > 0)) return;
  if (w.xpAlive > XP_MERGE_ABOVE) {
    const arr = w.pickups;
    let best: SimPickup | null = null;
    let bd = w.xpAlive > XP_HARD_CAP ? Infinity : MERGE_RANGE * MERGE_RANGE;
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      if (p.dead || p.kind !== 'xp') continue;
      const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    if (best !== null) {
      best.value += value;
      return;
    }
  }
  spawnPickup(w, 'xp', x, y, value);
}

/** 닭이 쓰러지며 떨어뜨리는 것 (방장) */
export function dropLoot(w: World, e: SimEnemy, ev: KillEvent, slot: number): void {
  const mods = w.mods;
  const rng = w.rng;
  const x = e.x;
  const y = e.y;
  let xp = e.def.xp * mods.xp;
  if (hasFlag(mods, 'noFodderXp')) xp *= e.def.tier === 'fodder' ? 0 : NO_FODDER_XP_MUL;
  if (ev.usurp > 0) xp *= 1 + 0.5 * ev.usurp;
  if (xp > 0) {
    // 큰 덩어리는 여러 알로 쏟아진다
    const parts = xp >= 20 ? Math.min(8, Math.ceil(xp / 8)) : 1;
    for (let i = 0; i < parts; i++) dropXp(w, x, y, xp / parts);
  }
  // 깨진 알은 낟알 말고는 아무것도 떨구지 않는다
  if (e.hatchId !== null) return;
  const killer = slot >= 0 ? w.bySlot[slot] : null;
  const luck = killer ? killer.stats.get('luck') : 0;
  if (e.elite || e.boss !== null) {
    const n = e.boss !== null ? 6 : 3;
    for (let i = 0; i < n; i++) spawnPickup(w, 'coin', x, y, 3 + w.act, 140);
  } else if (rng.chance(0.12)) {
    spawnPickup(w, 'coin', x, y, e.def.tier === 'heavy' ? 2 : 1);
  }
  if (ev.usurp > 0) {
    spawnPickup(w, 'coin', x, y, 1 + 2 * ev.usurp, 120);
    if (ev.usurp >= 3 && rng.chance(0.35)) spawnPickup(w, rng.chance(0.5) ? 'heal' : 'magnet', x, y, 1, 120);
  }
  if (e.boss !== null) return;
  const roll = rng.next();
  const heal = 0.012 * (1 + luck * 0.5);
  if (roll < heal) spawnPickup(w, 'heal', x, y, 1);
  else if (roll < heal + 0.005) spawnPickup(w, 'magnet', x, y, 1);
  else if (roll < heal + 0.008) spawnPickup(w, 'bomb', x, y, 1);
}

/**
 * 울음 잔치(crowBounty): 울음이 끊긴 자리에 엽전과 낟알을 떨군다 (방장).
 * 닭이 울다 쓰러질 때와 우두머리의 울음이 끊길 때, crowCuts 를 올리는 두 자리에서 부른다.
 */
export function dropCrowBounty(w: World, x: number, y: number): void {
  if (!w.isHost || !hasFlag(w.mods, 'crowBounty')) return;
  spawnPickup(w, 'coin', x, y, CROW_BOUNTY_COINS, 120);
  dropXp(w, x, y, CROW_BOUNTY_XP * w.mods.xp);
}

export function dropFromProp(w: World, prop: SimProp): void {
  const drops = prop.def.drop;
  if (!drops) return;
  for (const d of drops) {
    if (w.rng.chance(d.chance)) {
      const v = d.value ?? 1;
      if (d.kind === 'xp') dropXp(w, prop.x, prop.y, v * w.mods.xp);
      else spawnPickup(w, d.kind, prop.x, prop.y, v);
    }
  }
}

function bomb(w: World, pl: SimPlayer): void {
  w.emit('explode', pl.x, pl.y, undefined, 240);
  w.emit('ring', pl.x, pl.y, undefined, BOMB_RADIUS, undefined, undefined, P.celadon);
  w.emit('flash', pl.x, pl.y, undefined, 0.5, undefined, undefined, P.moon);
  w.emit('shake', pl.x, pl.y, undefined, 0.6);
  const list = w.acquireList();
  const n = w.grid.query(pl.x, pl.y, BOMB_RADIUS, list);
  // 깊은 경에서도 병아리 떼를 쓸 수 있게 길목의 체력 배율을 따라간다
  const spec = { damage: BOMB_DAMAGE * w.hpMul, knockback: 260 };
  for (let i = 0; i < n; i++) playerHit(w, pl, BOMB_SOURCE, list[i], spec, pl.x, pl.y, F_RAW, true);
  w.releaseList();
}

/** 주운 것의 효과 가운데 "주운 밤손님 자신"에게 일어나는 부분. 손님 기기에서도 돈다 */
export function applyPickup(w: World, pl: SimPlayer, kind: PickupKind, value: number): void {
  switch (kind) {
    case 'xp':
      w.emit('pickupXp', pl.x, pl.y, value, undefined, undefined, pl.slot);
      break;
    case 'coin':
      // 장 없는 밤: 엽전은 낟알로 든다. 보이는 것도 낟알이다
      w.emit(hasFlag(w.mods, 'noShops') ? 'pickupXp' : 'pickupCoin', pl.x, pl.y, value, undefined, undefined, pl.slot);
      break;
    case 'heal':
      healPlayer(w, pl, pl.maxHp * 0.2, false);
      w.emit('pickupItem', pl.x, pl.y, undefined, undefined, undefined, pl.slot, undefined, 'heal');
      break;
    case 'magnet': {
      const arr = w.pickups;
      for (let i = 0; i < arr.length; i++) {
        const o = arr[i];
        if (!o.dead && (o.kind === 'xp' || o.kind === 'coin')) o.towardId = pl.slot;
      }
      w.emit('pickupItem', pl.x, pl.y, undefined, undefined, undefined, pl.slot, undefined, 'magnet');
      break;
    }
    case 'bomb':
      w.emit('pickupItem', pl.x, pl.y, undefined, undefined, undefined, pl.slot, undefined, 'bomb');
      // 싸움이 닫힌 뒤(정리 시간에 날아온 것) · 우두머리가 쓰러지는 동안은 칠 닭이 없다: 빈 마당에서 터지지 않는다
      if (!w.combat.cleared && !w.truce) bomb(w, pl);
      break;
    case 'chest':
      w.emit('chest', pl.x, pl.y, undefined, undefined, undefined, pl.slot);
      break;
    default:
      w.emit('pickupItem', pl.x, pl.y, undefined, undefined, undefined, pl.slot, undefined, kind);
  }
  if (pl.build.lists.onPickup.length > 0) dispatch(w, pl, 'onPickup', kind, value);
}

/**
 * 방장의 장부: 낟알은 팀에게, 엽전은 주운 이에게, 보따리·황금알·깃털은 판 진행 층에.
 * 엽전의 양은 어디서 받든 같은 셈이다: 값 × coinGain × 판의 엽전 배율(mods.coins), 반올림해 적어도 1.
 * 장 없는 밤(noShops)이면 그렇게 센 엽전이 하나에 낟알 2 로 바뀌어 팀에 든다(낟알이라 xpGain 이 붙는다).
 * 엽전도 coins 알림도 오르지 않는다.
 */
export function creditPickup(w: World, slot: number, kind: PickupKind, value: number, xpGain: number, coinGain: number): number {
  switch (kind) {
    case 'xp':
      w.hooks.xp(value * xpGain);
      return value;
    case 'coin': {
      const amount = Math.max(1, Math.round(value * coinGain * w.mods.coins));
      if (hasFlag(w.mods, 'noShops')) {
        const grain = amount * NO_SHOPS_XP_PER_COIN * xpGain;
        w.hooks.xp(grain);
        return grain;
      }
      const pl = w.bySlot[slot];
      if (pl) pl.coins += amount;
      w.hooks.coins(slot, amount);
      return amount;
    }
    case 'chest':
    case 'egg':
    case 'feather':
      w.hooks.pickup(slot, kind, value);
      return value;
    default:
      return value;
  }
}

function collect(w: World, pk: SimPickup, pl: SimPlayer): void {
  pk.dead = true;
  if (pk.kind === 'xp') w.xpAlive--;
  let shown = pk.value;
  if (w.isHost) {
    shown = creditPickup(w, pl.slot, pk.kind, pk.value, pl.stats.get('xpGain'), pl.stats.get('coinGain'));
    if (w.outbox.enabled) w.outbox.pickupGone.push({ id: pk.id, slot: pl.slot });
  } else if (w.outbox.enabled) {
    w.outbox.pickupTakes.push(pk.id);
  }
  applyPickup(w, pl, pk.kind, shown);
}

/**
 * [방장] 남의 기기 밤손님의 몫으로 장부에 올린다. 그 기기는 pickupGone 의 slot 을 보고 제 판에 올리고,
 * 아직 제 화면에 남아 있던 것이면 주운 효과도 낸다 (world.creditOwnPickup)
 */
function creditRemote(w: World, pk: SimPickup, pl: SimPlayer): void {
  pk.dead = true;
  if (pk.kind === 'xp') w.xpAlive--;
  creditPickup(w, pl.slot, pk.kind, pk.value, pl.stats.get('xpGain'), pl.stats.get('coinGain'));
  if (w.outbox.enabled) w.outbox.pickupGone.push({ id: pk.id, slot: pl.slot });
}

export function updatePickups(w: World): void {
  const arr = w.pickups;
  const ps = w.players;
  const hw = w.arena.w / 2 - 10;
  const hh = w.arena.h / 2 - 10;
  const n = arr.length;
  for (let i = 0; i < n; i++) {
    const pk = arr[i];
    if (pk.dead) continue;
    pk.px = pk.x;
    pk.py = pk.y;
    pk.age += DT;
    if (pk.towardId >= 0) {
      // 남의 기기의 밤손님에게도 날아간다 (싸움이 닫혀 남은 것을 가장 가까운 이에게 보낼 때: pullAllPickups)
      const pl = w.bySlot[pk.towardId];
      if (!pl || !pl.alive || pl.downed) {
        pk.towardId = -1;
        pk.pull = 0;
        continue;
      }
      const dx = pl.x - pk.x;
      const dy = pl.y - pk.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      pk.pull = Math.min(1100, (pk.pull || 220) + 2200 * DT);
      const step = pk.pull * DT;
      if (d <= COLLECT_DIST + step) {
        if (pl.local) collect(w, pk, pl);
        else if (w.isHost) creditRemote(w, pk, pl);
        else {
          // 손님: 남의 몫은 방장의 장부(pickupGone)가 치운다. 그때까지 그 밤손님 곁에 붙어 있다
          pk.x = pl.x;
          pk.y = pl.y;
        }
        continue;
      }
      pk.x += (dx / d) * step;
      pk.y += (dy / d) * step;
      continue;
    }
    if (pk.vx !== 0 || pk.vy !== 0) {
      pk.x += pk.vx * DT;
      pk.y += pk.vy * DT;
      pk.vx *= 0.88;
      pk.vy *= 0.88;
      if (pk.vx * pk.vx + pk.vy * pk.vy < 16) {
        pk.vx = 0;
        pk.vy = 0;
      }
      if (pk.x < -hw) pk.x = -hw;
      else if (pk.x > hw) pk.x = hw;
      if (pk.y < -hh) pk.y = -hh;
      else if (pk.y > hh) pk.y = hh;
    }
    if (pk.age < 0.3) continue;
    for (let k = 0; k < ps.length; k++) {
      const pl = ps[k];
      if (!pl.local || !pl.alive || pl.downed) continue;
      const r = pl.pickupR;
      const dx = pl.x - pk.x;
      const dy = pl.y - pk.y;
      if (dx * dx + dy * dy <= r * r) {
        pk.towardId = pl.slot;
        break;
      }
    }
  }
}

/**
 * 남은 것을 전부 밤손님에게 날려 보낸다 (길목 목표 달성 뒤). 저마다 가장 가까운 산 밤손님에게 간다 —
 * 함께하기에서는 남의 기기의 밤손님도 받는다 (방장이 장부에 올리고, 손님 기기는 같은 길로 날려 보이기만 한다)
 */
export function pullAllPickups(w: World): void {
  const arr = w.pickups;
  const ps = w.players;
  for (let i = 0; i < arr.length; i++) {
    const pk = arr[i];
    if (pk.dead || pk.towardId >= 0) continue;
    let best = -1;
    let bd = Infinity;
    for (let k = 0; k < ps.length; k++) {
      const pl = ps[k];
      if (!pl.alive || pl.downed) continue;
      const d = (pl.x - pk.x) * (pl.x - pk.x) + (pl.y - pk.y) * (pl.y - pk.y);
      if (d < bd) {
        bd = d;
        best = pl.slot;
      }
    }
    pk.towardId = best;
    if (best >= 0) pk.pull = 500;
  }
}

/**
 * 아직 날아오는 중인 것까지 그 자리에서 줍는다 (정리 시간이 끝날 때, 방장).
 * 날아가던 곳(남의 기기의 밤손님일 수도 있다)이 없으면 가장 가까운 산 밤손님의 몫으로 장부에 올린다 —
 * 낟알·엽전·보따리·황금알이 싸움터에 버려지지 않는다.
 */
export function collectAllNow(w: World): void {
  const arr = w.pickups;
  const ps = w.players;
  for (let i = 0; i < arr.length; i++) {
    const pk = arr[i];
    if (pk.dead) continue;
    let pl: SimPlayer | undefined = pk.towardId >= 0 ? w.bySlot[pk.towardId] : undefined;
    if (!pl || !pl.alive || pl.downed) {
      pl = undefined;
      let bd = Infinity;
      for (let k = 0; k < ps.length; k++) {
        const o = ps[k];
        if (!o.alive || o.downed) continue;
        const d = (o.x - pk.x) * (o.x - pk.x) + (o.y - pk.y) * (o.y - pk.y);
        // 같은 거리면 이 기기의 밤손님이 먼저 (줍는 연출과 훅이 돈다)
        if (d < bd || (d === bd && o.local && pl !== undefined && !pl.local)) {
          bd = d;
          pl = o;
        }
      }
    }
    if (pl === undefined) continue;
    if (pl.local) {
      collect(w, pk, pl);
      continue;
    }
    if (w.isHost) creditRemote(w, pk, pl);
  }
}

export function sweepPickups(w: World): void {
  const arr = w.pickups;
  let k = 0;
  for (let i = 0; i < arr.length; i++) {
    const p = arr[i];
    if (p.dead) w.pickupPool.push(p);
    else arr[k++] = p;
  }
  arr.length = k;
}
