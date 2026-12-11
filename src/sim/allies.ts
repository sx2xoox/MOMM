/**
 * 아군(허수아비, 장승, 도깨비불…). 부른 밤손님의 기기에서 AllyDef.brain 이 매 틱 돈다.
 * 체력이 있는 아군은 닭의 탄과 몸을 막아 주고, taunt 아군은 260 안의 닭의 눈길을 끈다(enemies.ts).
 */
import { Allies } from './registry';
import { DT } from './types';
import { SB_FREEZE, SB_STUN } from './internal';
import type { SimAlly } from './internal';
import { clampToArena } from './arena';
import { calm } from './damage';
import type { PlayerCtxImpl } from './ctx';
import type { World } from './world';

/** 밤손님 하나가 한 종류를 이만큼까지 세워 둘 수 있다. 넘으면 가장 오래된 것이 물러난다 */
export const MAX_ALLIES_PER_KIND = 8;
const TOUCH_LOCKOUT = 0.5;

/**
 * 아군을 부른다. life 를 생략하면 정의의 기본 수명이고, 어느 쪽이든 duration 스탯이 곱해진다.
 * 훅 안에서 부른 아군이 내는 피해는 다른 훅을 다시 부르지 않는다.
 */
export function spawnAlly(w: World, ctx: PlayerCtxImpl, allyId: string, x: number, y: number, life?: number): SimAlly | null {
  const def = Allies.find(allyId);
  if (def === undefined) return null;
  const owner = ctx.player;
  let same = 0;
  let oldest: SimAlly | null = null;
  for (const a of w.allies) {
    if (a.dead || a.ownerId !== owner.slot || a.defId !== def.id) continue;
    same++;
    if (oldest === null) oldest = a;
  }
  if (same >= MAX_ALLIES_PER_KIND && oldest !== null) oldest.dead = true;
  const base = life ?? def.life;
  const ally: SimAlly = {
    id: w.newId(),
    x,
    y,
    px: x,
    py: y,
    vx: 0,
    vy: 0,
    radius: def.radius,
    defId: def.id,
    def,
    ownerId: owner.slot,
    auth: true,
    facing: owner.facing,
    anim: 'spawn',
    animT: 0,
    life: base === Infinity ? Infinity : base * owner.stats.get('duration'),
    hp: def.hp ?? Infinity,
    data: {},
    dead: false,
    ctx,
    noProc: w.hookDepth > 0,
  };
  clampToArena(w.arena, ally, ally.radius);
  w.allies.push(ally);
  if (def.taunt === true) w.taunts.push(ally);
  if (def.hp !== undefined) w.blockers.push(ally);
  w.emit('spawnPoof', ally.x, ally.y, undefined, def.radius / 14, undefined, ally.id);
  return ally;
}

/** 아군 한 틱: 수명, 두뇌, 닭과의 몸싸움(체력이 있는 아군만) */
export function updateAllies(w: World): void {
  const arr = w.allies;
  const n = arr.length;
  for (let i = 0; i < n; i++) {
    const a = arr[i];
    if (a.dead) continue;
    a.px = a.x;
    a.py = a.y;
    a.animT += DT;
    if (!a.auth) continue;
    a.life -= DT;
    const owner = w.bySlot[a.ownerId];
    if (a.life <= 0 || a.hp <= 0 || !owner || !owner.alive) {
      a.dead = true;
      w.emit('spawnPoof', a.x, a.y, undefined, a.radius / 14, undefined, a.id);
      continue;
    }
    if (a.noProc) w.hookDepth++;
    a.def.brain(a, a.ctx);
    if (a.noProc) w.hookDepth--;
    clampToArena(w.arena, a, a.radius);
    a.vx = (a.x - a.px) / DT;
    a.vy = (a.y - a.py) / DT;
    if (a.vx > 1) a.facing = 1;
    else if (a.vx < -1) a.facing = -1;
    if (a.hp !== Infinity) {
      const list = w.acquireList();
      const m = w.grid.query(a.x, a.y, a.radius, list);
      for (let k = 0; k < m; k++) {
        const e = list[k];
        // 쓰러지는 중인 닭(휴전 · 체력이 다한 우두머리)의 몸은 아군을 다치게 하지 않는다
        if (e.spawnT > 0 || e.fleeT > 0 || e.touchCd > 0 || e.airborne || calm(w, e)) continue;
        if ((e.afflicted & (SB_STUN | SB_FREEZE)) !== 0) continue;
        const touch = e.def.touch;
        if (touch <= 0) continue;
        a.hp -= touch * w.threat * e.dmgMul;
        e.touchCd = TOUCH_LOCKOUT;
      }
      w.releaseList();
    }
  }
}

export function sweepAllies(w: World): void {
  const arr = w.allies;
  let k = 0;
  let gone = false;
  for (let i = 0; i < arr.length; i++) {
    const a = arr[i];
    if (a.dead) gone = true;
    else arr[k++] = a;
  }
  arr.length = k;
  if (!gone) return;
  filterLive(w.taunts);
  filterLive(w.blockers);
}

function filterLive(list: SimAlly[]): void {
  let k = 0;
  for (let i = 0; i < list.length; i++) if (!list[i].dead) list[k++] = list[i];
  list.length = k;
}
