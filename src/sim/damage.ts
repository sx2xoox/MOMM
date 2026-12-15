/**
 * 피해가 지나는 길.
 *
 *  밤손님 → 닭: playerHit (훅·스탯·치명타·상태이상 굴림) → damageEnemy (저항·적용·상태이상·넉백·쓰러짐)
 *  닭 → 밤손님: hurtPlayer
 *
 * 손님 기기에서는 playerHit 의 앞부분만 돌고, 뒷부분은 편지함(outbox.hits)을 거쳐 방장이 처리한다.
 */
import { DT } from './types';
import type { BossDef, Element, HitEvent, HitFrom, HitSpec, HurtEvent, HurtKind, KillEvent, SourceRef, StatusApply, StatusId } from './types';
import { Bosses } from './registry';
import { ELEMENT_STAT } from './stats';
import {
  HURT_IFRAMES,
  MAX_HOOK_DEPTH,
  SB_BURN,
  SB_CHILL,
  SB_CURSE,
  SB_FREEZE,
  SB_POISON,
  SB_SHOCK,
  SB_SLOW,
  SB_STUN,
  ST_MOVE,
  ST_WINDUP,
} from './internal';
import type { SimEnemy, SimPlayer } from './internal';
import type { NetStatus } from './net';
import { dispatch, runModifyHit, runModifyHurt } from './build';
import { leaderDown, leaderLeft } from './flocks';
import { dropCrowBounty, dropLoot } from './pickups';
import { hasFlag } from './mods';
import { beginBossDeath } from './boss';
import { directorOnDeath } from './director';
import type { World } from './world';

/** 스탯·치명타를 적용하지 않는다 */
export const F_RAW = 1;
/** 피해·넉백에 스탯이 이미 곱해져 있다 (투사체) */
export const F_PRESCALED = 2;
/**
 * 상태이상만 건다 (ctx.applyStatus). modifyHit 훅은 돈다 — 겹을 더하거나 오래 가게 하는 패가 여기에도 듣게 —
 * 하지만 훅이 피해를 얹어도 이 타격은 끝까지 피해 0 이고, 치명타도 굴리지 않는다.
 */
export const F_STATUS = 4;

const MAX_HIT_DEPTH = 8;
const ARC_RANGE = 140;
const FREEZE_TIME = 1.6;
const FREEZE_TIME_BOSS = 0.4;
const STUN_CAP_BOSS = 0.35;
const CHILL_IMMUNE = 3;
/** 우두머리·정예: 기절·빙결이 풀린 뒤 새 기절·빙결을 받지 않는 시간 (기절 틈) */
export const LOCK_IMMUNE = 2;
/** 버팀 표시('resist')를 다시 내기까지 */
const RESIST_FX_GAP = 0.3;
/** 되살아나기·부축이 일으키는 체력 몫 (healing 을 곱하지 않는다) */
export const REVIVE_SHARE = 0.5;
const POISON_MAX = 20;
/** 우는 닭이 맞으면 울음 게이지가 (들어간 피해 / 최대 체력) × 이만큼 깎인다. 끈질긴 울음(crowStubborn)이면 그 절반 */
export const CROW_SHAVE = 1.5;
export const CROW_SHAVE_STUBBORN = 0.75;

export const SRC_BURN: SourceRef = Object.freeze({ kind: 'status', id: 'burn' });
export const SRC_POISON: SourceRef = Object.freeze({ kind: 'status', id: 'poison' });
export const SRC_SHOCK: SourceRef = Object.freeze({ kind: 'status', id: 'shock' });
export const SRC_THORNS: SourceRef = Object.freeze({ kind: 'env', id: 'thorns' });
export const SRC_ENV: SourceRef = Object.freeze({ kind: 'env', id: 'world' });

export const STATUS_BIT: Record<StatusId, number> = {
  burn: SB_BURN,
  poison: SB_POISON,
  chill: SB_CHILL,
  freeze: SB_FREEZE,
  shock: SB_SHOCK,
  curse: SB_CURSE,
  stun: SB_STUN,
  slow: SB_SLOW,
};
/** 화상은 0.25초, 중독은 0.5초마다 한 번 깎는다 (틱 수) */
const BURN_TICKS = 15;
/** 지속 피해 틱 뒤의 옅은 표시 시간 (Enemy.dotT) */
const DOT_FLASH = 0.12;
const POISON_TICKS = 30;
const STATUS_ORDER: StatusId[] = ['burn', 'poison', 'chill', 'freeze', 'shock', 'curse', 'stun', 'slow'];

export interface PendingKill {
  ev: KillEvent;
  slot: number;
  crowCut: boolean;
}

/**
 * 아무것도 닿지 않는 닭: 이 싸움의 우두머리가 쓰러지는 동안(휴전)의 모든 닭(우두머리 · 곁닭 · 호위 · 남은 닭),
 * 그리고 체력이 다해 쓰러지는 중인 우두머리. 겨누기 · 탄 · 범위 · 연쇄 · 지속 피해가 모두 지나친다
 * (피해 · 번쩍임 · 숫자 · 맞은 연출이 없다). 방장과 손님이 같은 규칙을 쓴다(손님의 휴전은 우두머리 상태로 안다)
 */
export function calm(w: World, e: SimEnemy): boolean {
  return w.truce || (e.boss !== null && e.hp <= 0);
}

/** 우두머리의 정의. 방장은 bossRun 에, 손님의 복제본은 등록소에서 찾는다 */
function bossDefOf(e: SimEnemy): BossDef | undefined {
  if (e.bossRun !== null) return e.bossRun.def;
  return e.boss !== null ? Bosses.find(e.boss.defId) : undefined;
}

/**
 * 우두머리·닭·수식어의 막기(guard)를 거친 피해. 막는 닭이 아니면 그대로 돌려준다.
 * 차례: 우두머리(BossDef.guard) → 닭(EnemyDef.guard) → 수식어(붙은 차례).
 * 방장의 판정과 손님의 미리 보기가 같은 함수를 쓴다. from 은 피해가 온 자리와 방향(모르면 null).
 */
export function guarded(w: World, e: SimEnemy, dmg: number, slot: number, el: Element, from: HitFrom | null = null): number {
  const own = e.def.guard;
  const affixes = e.affixDefs;
  const bg = e.boss !== null ? bossDefOf(e)?.guard : undefined;
  if (own === undefined && bg === undefined && affixes.length === 0) return dmg;
  const by = slot >= 0 ? (w.bySlot[slot] ?? null) : null;
  const fr = from ?? undefined;
  if (bg !== undefined) dmg = guardOut(bg(e, dmg, by, el, w, fr), dmg);
  if (own !== undefined && dmg > 0) dmg = guardOut(own(e, dmg, by, el, w, fr), dmg);
  for (let i = 0; i < affixes.length && dmg > 0; i++) {
    const fn = affixes[i].guard;
    if (fn !== undefined) dmg = guardOut(fn(e, dmg, by, el, w, fr), dmg);
  }
  return dmg;
}

/** 값을 돌려주지 않은 막기(실수)가 피해를 NaN 으로 만들지 않게 한다. 막기는 피해를 늘리지도 못한다 */
function guardOut(out: number, dmg: number): number {
  if (typeof out !== 'number' || out !== out) return dmg;
  return out <= 0 ? 0 : out < dmg ? out : dmg;
}

export function resistMul(e: SimEnemy, el: Element): number {
  let m = 1;
  const res = e.def.resist;
  if (res !== undefined) {
    const r = res[el];
    if (r !== undefined) m = r;
  }
  const curse = e.statuses.curse;
  if (curse !== undefined && curse.t > 0) m *= 1 + curse.power;
  return m;
}

/**
 * 밤손님이 닭에게 주는 모든 피해가 지나는 곳.
 * (ox, oy) 는 넉백의 기준점이고, 막기(guard)에 넘기는 "온 자리"다. 날아온 방향은 spec 의 dirX/dirY(탄은 진행 방향),
 * 없으면 (ox, oy) → 닭. fromDir 을 주면 온 자리 (fromX, fromY) 와 방향을 그것으로 쓴다(광선: 뻗기 시작한 자리와 각도).
 * 들어간 피해를 돌려준다.
 */
export function playerHit(
  w: World,
  pl: SimPlayer,
  src: SourceRef,
  target: SimEnemy,
  spec: HitSpec,
  ox: number,
  oy: number,
  flags: number,
  noProc: boolean,
  fromX = ox,
  fromY = oy,
  fromDir?: number,
): number {
  if (target.dead || target.spawnT > 0 || target.fleeT > 0 || calm(w, target)) return 0;
  const boss = target.boss;
  if (boss !== null && boss.invuln) return 0;
  const depth = w.hitDepth;
  if (depth >= MAX_HIT_DEPTH) return 0;
  const raw = (flags & F_RAW) !== 0 || spec.raw === true;

  let s = w.hitSpecs[depth];
  if (s === undefined) s = w.hitSpecs[depth] = { damage: 0 };
  s.damage = spec.damage;
  s.element = spec.element;
  s.knockback = spec.knockback;
  s.dirX = spec.dirX;
  s.dirY = spec.dirY;
  s.status = spec.status;
  s.raw = raw;
  s.noProc = noProc;
  s.critAdd = spec.critAdd;
  s.source = src;
  w.hitDepth = depth + 1;

  const st = pl.stats;
  const lists = pl.build.lists;
  if (!raw && lists.modifyHit.length > 0) runModifyHit(w, pl, s, target);
  const statusOnly = (flags & F_STATUS) !== 0;

  let dmg = statusOnly ? 0 : s.damage;
  const el: Element = s.element ?? 'phys';
  let crit = false;
  if (!raw && !statusOnly) {
    if ((flags & F_PRESCALED) === 0) {
      dmg *= st.get('damage') * st.get(ELEMENT_STAT[el]);
      if (src.kind === 'skill') dmg *= st.get('skillPower');
    }
    if (target.leader || boss !== null) dmg *= st.get('dmgVsLeader');
    if (target.afflicted !== 0) dmg *= st.get('dmgVsAfflicted');
    const cc = st.get('critChance') + (s.critAdd ?? 0);
    if (cc > 0 && pl.rng.next() < cc) {
      crit = true;
      dmg *= st.get('critMult');
    }
  }
  if (!(dmg > 0)) dmg = 0;

  // 상태이상 굴림. 굴린 결과는 겹쳐 들어간 깊이마다 따로 둔다 —
  // 닭의 onHurt 가 밤손님을 치고 그 onHurt 훅이 또 타격을 내면, 바깥 타격의 목록이 아직 쓰이기 전이다
  let ns = 0;
  const list = s.status;
  let scratch = w.statusScratch[depth];
  if (scratch === undefined) scratch = w.statusScratch[depth] = [];
  if (list) {
    const sc = raw ? 0 : st.get('statusChance');
    const sp = raw ? 1 : st.get('statusPower');
    const sd = raw ? 1 : st.get('duration');
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const ch = (a.chance ?? 1) + sc;
      if (ch < 1 && pl.rng.next() >= ch) continue;
      let o = scratch[ns];
      if (o === undefined) o = scratch[ns] = { id: a.id, power: 0, duration: 0, stacks: 0 };
      o.id = a.id;
      o.power = a.power * sp;
      o.duration = a.duration * sd;
      o.stacks = a.stacks ?? 0;
      ns++;
    }
  }

  // 넉백
  let kx = 0;
  let ky = 0;
  let kb = s.knockback ?? 0;
  let dx = s.dirX;
  let dy = s.dirY;
  if (dx === undefined || dy === undefined) {
    dx = target.x - ox;
    dy = target.y - oy;
  }
  const dl = Math.hypot(dx, dy);
  if (kb !== 0 && dl > 1e-4) {
    if (!raw && (flags & F_PRESCALED) === 0) kb *= st.get('knockback');
    kx = (dx / dl) * kb;
    ky = (dy / dl) * kb;
  }

  const tx = target.x;
  const ty = target.y;
  // 막기에 넘기는 "온 자리": 막기는 그 자리에서 끝나는 순수 함수라 틱마다 같은 객체를 다시 쓴다
  const from = w.fromScratch;
  from.x = fromX;
  from.y = fromY;
  from.dir = fromDir ?? (dl > 1e-4 ? Math.atan2(dy, dx) : 0);
  let applied: number;
  let killed: boolean;
  if (w.isHost) {
    applied = damageEnemy(w, target, dmg, pl.slot, src, el, crit, kx, ky, ns > 0 ? scratch : null, ns, true, from);
    killed = target.dead || (boss !== null && target.hp <= 0);
  } else {
    // 손님: 방장에 알리고, 화면에서는 미리 깎아 보인다
    let est = dmg * resistMul(target, el);
    if (est > 0 && src.kind !== 'status') est = guarded(w, target, est, pl.slot, el, from);
    applied = est < target.hp ? est : target.hp;
    killed = est > 0 && est >= target.hp;
    target.hp = killed ? 1 : target.hp - est;
    if (est > 0) target.flashT = 0.12;
    if (w.outbox.enabled) {
      if (killed) w.outbox.predictedKills.push(target.id);
      let statuses: NetStatus[] | null = null;
      if (ns > 0) {
        statuses = [];
        for (let i = 0; i < ns; i++) statuses.push({ ...scratch[i] });
      }
      w.outbox.hits.push({
        enemyId: target.id,
        damage: dmg,
        element: el,
        crit,
        kx,
        ky,
        statuses,
        slot: pl.slot,
        source: { kind: src.kind, id: src.id },
        from: { x: from.x, y: from.y, dir: from.dir },
      });
    }
  }

  if (applied > 0) {
    const ls = st.get('lifesteal');
    if (ls > 0) healPlayer(w, pl, applied * ls, true);
    pl.damageDealt += applied;
    w.emit(crit ? 'crit' : 'hit', tx, ty, applied, undefined, dl > 1e-4 ? Math.atan2(dy, dx) : 0, target.id);
    if (!noProc && w.hookDepth < MAX_HOOK_DEPTH && (lists.onHit.length > 0 || (crit && lists.onCrit.length > 0))) {
      let ev = w.hitEvents[depth];
      if (ev === undefined) {
        ev = w.hitEvents[depth] = { target, damage: 0, crit: false, killed: false, element: el, source: src, x: 0, y: 0 };
      }
      const hev: HitEvent = ev;
      hev.target = target;
      hev.damage = applied;
      hev.crit = crit;
      hev.killed = killed;
      hev.element = el;
      hev.source = src;
      hev.x = tx;
      hev.y = ty;
      dispatch(w, pl, 'onHit', hev);
      if (crit) dispatch(w, pl, 'onCrit', hev);
    }
  }

  w.hitDepth = depth;
  if (depth === 0) drainKills(w);
  // 훅(onHit · onKill)이 안에서 또 친 것보다 나중에 적는다: 부른 쪽은 제 타격의 결과를 읽는다
  w.lastHitKilled = killed;
  return applied;
}

/**
 * 방장의 뒷부분: 저항 → 적용 → 상태이상 → 감전 연쇄 → 넉백 → 쓰러짐.
 * 손님이 보낸 타격(applyRemoteHits)과 상태이상 틱도 여기로 온다. 들어간 피해를 돌려준다.
 * from = 막기에 넘길 "온 자리"(모르면 null).
 */
export function damageEnemy(
  w: World,
  e: SimEnemy,
  dmg: number,
  slot: number,
  src: SourceRef,
  el: Element,
  crit: boolean,
  kx: number,
  ky: number,
  statuses: readonly NetStatus[] | null,
  ns: number,
  canArc: boolean,
  from: HitFrom | null = null,
): number {
  if (e.dead || e.spawnT > 0 || e.fleeT > 0 || calm(w, e)) return 0;
  const boss = e.boss;
  if (boss !== null && boss.invuln) return 0;

  dmg *= resistMul(e, el);
  if (dmg > 0 && src.kind !== 'status') {
    dmg = guarded(w, e, dmg, slot, el, from);
    if (dmg <= 0) w.emitShared('spark', e.x, e.y, undefined, undefined, undefined, e.id);
  }
  let applied = 0;
  if (dmg > 0) {
    applied = dmg;
    if (e.bossRun !== null) {
      // 한 방에 단계를 건너뛰지 못한다
      const floor = e.bossRun.hpFloor;
      if (e.hp - applied < floor) applied = e.hp > floor ? e.hp - floor : 0;
      e.bossRun.crowDamage += applied;
      e.bossRun.lastSlot = slot;
    }
    if (applied > e.hp) applied = e.hp;
    e.hp -= applied;
    // 화상·독의 틱은 번쩍이지 않는다(옅은 표시만): 불붙은 무리 전체가 쉴 새 없이 깜빡이지 않게
    if (src === SRC_BURN || src === SRC_POISON) e.dotT = DOT_FLASH;
    else e.flashT = 0.12;
    if (slot >= 0) e.lastHitSlot = slot;
    if (e.crowing) {
      // 우는 동안은 0 까지 깎지 않는다: crow > 0 이 "울고 있다"는 표시다 (게이지 표시, 끊기 판정)
      e.crow -= (applied / e.maxHp) * (hasFlag(w.mods, 'crowStubborn') ? CROW_SHAVE_STUBBORN : CROW_SHAVE);
      if (e.crow < 0.001) e.crow = 0.001;
    }
    if (e.moveS === 0 && e.def.move.kind === 'ambush') e.moveS = 1;
    const def = e.def;
    if (def.onHurt !== undefined) def.onHurt(e, w.ectx, applied);
    const affixes = e.affixDefs;
    for (let i = 0; i < affixes.length; i++) {
      const fn = affixes[i].onHurt;
      if (fn !== undefined) fn(e, w.ectx, applied);
    }
  }

  if (statuses !== null) {
    for (let i = 0; i < ns; i++) {
      const s = statuses[i];
      applyStatus(w, e, s.id, s.power, s.duration, s.stacks, slot);
    }
  }

  if (canArc && applied > 0) {
    const sh = e.statuses.shock;
    if (sh !== undefined && sh.t > 0 && sh.stacks > 0) {
      sh.stacks--;
      if (sh.stacks <= 0) {
        sh.t = 0;
        e.afflicted &= ~SB_SHOCK;
      }
      arcFrom(w, e, sh.power * applied, slot);
    }
  }

  if (boss === null && (kx !== 0 || ky !== 0)) {
    e.kx += kx / e.mass;
    e.ky += ky / e.mass;
  }

  if (e.hp <= 0 && !e.dead) killEnemy(w, e, slot, src);
  return applied;
}

function arcFrom(w: World, e: SimEnemy, dmg: number, slot: number): void {
  const list = w.arcScratch;
  const n = w.grid.query(e.x, e.y, ARC_RANGE, list);
  let best: SimEnemy | null = null;
  let bd = Infinity;
  for (let i = 0; i < n; i++) {
    const o = list[i];
    if (o === e || o.spawnT > 0 || o.fleeT > 0 || calm(w, o)) continue;
    const d = (o.x - e.x) * (o.x - e.x) + (o.y - e.y) * (o.y - e.y);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  if (best === null) return;
  const bx = best.x;
  const by = best.y;
  w.emitShared('chain', e.x, e.y, undefined, Math.sqrt(bd), Math.atan2(by - e.y, bx - e.x), best.id);
  const got = damageEnemy(w, best, dmg, slot, SRC_SHOCK, 'shock', false, 0, 0, null, 0, false);
  if (got > 0) {
    w.emit('hit', bx, by, got, 0.5, 0, best.id);
    const p = w.bySlot[slot];
    if (p && p.local) p.damageDealt += got;
  }
}

/**
 * 닭에게 상태이상을 건다 (방장). 규칙은 types.ts 의 StatusId 설명 그대로.
 * power·duration 은 스탯이 이미 곱해진 값.
 */
export function applyStatus(
  w: World,
  e: SimEnemy,
  id: StatusId,
  power: number,
  duration: number,
  stacks: number,
  by: number,
): void {
  if (e.dead || duration <= 0) return;
  const immune = e.def.immune;
  if (immune !== undefined && immune.indexOf(id) >= 0) return;
  const boss = e.boss !== null;
  // 기절 틈: 우두머리·정예는 기절·빙결이 풀린 뒤 2초 동안 새 기절·빙결을 받지 않는다 (피해·둔화·넉백은 든다).
  // 닭이 제풀에 걸린 것(by = BY_SELF: 벽에 들이받은 어지럼, 대장을 잃은 굳음)은 틈에 막히지도, 틈을 세우지도 않는다
  if ((id === 'stun' || id === 'freeze') && by !== BY_SELF && e.lockImmune > 0 && lockable(e)) {
    resisted(w, e);
    return;
  }
  let s = e.statuses[id];
  if (s === undefined) s = e.statuses[id] = { t: 0, power: 0, stacks: 0, by: -1 };
  const fresh = s.t <= 0;
  switch (id) {
    case 'burn':
      s.power = fresh ? power : Math.max(s.power, power);
      s.t = Math.max(s.t, duration);
      if (fresh) w.emitShared('statusBurn', e.x, e.y, undefined, undefined, undefined, e.id);
      break;
    case 'poison':
      if (fresh) s.stacks = 0;
      s.stacks = Math.min(POISON_MAX, s.stacks + (stacks > 0 ? stacks : 1));
      s.power = fresh ? power : Math.max(s.power, power);
      s.t = duration;
      if (fresh) w.emitShared('statusPoison', e.x, e.y, undefined, undefined, undefined, e.id);
      break;
    case 'chill': {
      if (e.chillImmune > 0 || (e.afflicted & SB_FREEZE) !== 0) return;
      if (immune !== undefined && immune.indexOf('freeze') >= 0 && s.power + power >= 1) power = 0.99 - s.power;
      // 기절 틈 동안 냉기는 얼음이 되지 못하고 서리로만 남는다
      if (e.lockImmune > 0 && s.power + power >= 1 && lockable(e)) {
        power = Math.max(0, 0.99 - s.power);
        resisted(w, e);
      }
      if (fresh) {
        s.power = 0;
        w.emitShared('statusFrost', e.x, e.y, undefined, undefined, undefined, e.id);
      }
      s.power += power;
      s.t = duration;
      if (s.power >= 1) {
        s.t = 0;
        s.power = 0;
        e.afflicted &= ~SB_CHILL;
        applyStatus(w, e, 'freeze', 1, boss ? FREEZE_TIME_BOSS : FREEZE_TIME, 0, by);
        return;
      }
      break;
    }
    case 'freeze':
      if (e.chillImmune > 0 && fresh) return;
      // 우두머리·정예: 걸려 있는 빙결은 다시 걸어도 늘지 않는다. 늘면 넷이 번갈아 걸어 영영 묶어 두고, 풀리지 않으니 틈도 서지 않는다
      if (!fresh && lockable(e)) return;
      s.power = 1;
      s.t = Math.max(s.t, boss ? Math.min(duration, FREEZE_TIME_BOSS) : duration);
      if (fresh) {
        w.emitShared('statusFreeze', e.x, e.y, undefined, undefined, undefined, e.id);
        interrupt(w, e);
      }
      break;
    case 'shock':
      s.power = fresh ? power : Math.max(s.power, power);
      s.stacks = Math.max(fresh ? 0 : s.stacks, stacks > 0 ? stacks : 4);
      s.t = Math.max(s.t, duration);
      if (fresh) w.emitShared('statusShock', e.x, e.y, undefined, undefined, undefined, e.id);
      break;
    case 'curse':
      s.power = fresh ? power : Math.max(s.power, power);
      s.t = Math.max(s.t, duration);
      if (fresh) w.emitShared('statusCurse', e.x, e.y, undefined, undefined, undefined, e.id);
      break;
    case 'stun':
      // 빙결과 같다: 우두머리·정예의 기절은 걸려 있는 동안 늘지 않는다
      if (!fresh && lockable(e)) return;
      s.power = 1;
      s.t = Math.max(s.t, boss ? Math.min(duration, STUN_CAP_BOSS) : duration);
      if (fresh) interrupt(w, e);
      break;
    case 'slow':
      s.power = Math.min(0.9, fresh ? power : Math.max(s.power, power));
      s.t = Math.max(s.t, duration);
      break;
  }
  s.by = by;
  e.afflicted |= STATUS_BIT[id];
}

/** applyStatus 의 by: 닭이 제풀에 걸린 기절(벽에 들이받음 · 대장을 잃음). 기절 틈을 따지지도 세우지도 않는다 */
export const BY_SELF = -2;

/** 기절 틈을 두는 닭: 우두머리와 정예 */
export const lockable = (e: SimEnemy): boolean => e.boss !== null || e.elite;

/** 기절·빙결을 버텼다: 상태이상 고리 대신 작은 버팀 표시 (자주 맞아도 0.3초에 한 번) */
function resisted(w: World, e: SimEnemy): void {
  if (e.resistT > 0) return;
  e.resistT = RESIST_FX_GAP;
  w.emitShared('resist', e.x, e.y, undefined, (e.def.look.size * e.scale) / 30, undefined, e.id);
}

/** 기절·빙결이 걸리면 하던 전조를 놓친다. 울음은 멈출 뿐 끊기지 않는다 */
function interrupt(w: World, e: SimEnemy): void {
  if (e.bossRun !== null) return;
  if (e.state === ST_WINDUP) {
    if (e.teleZone !== null) {
      e.teleZone.dead = true;
      e.teleZone = null;
    }
    const a = e.attacks !== null ? e.attacks[e.atk] : undefined;
    if (a !== undefined) e.cds[e.atk] = a.cooldown * 0.5;
    e.state = ST_MOVE;
    e.stateT = 0;
  }
}

/** 상태이상 시간 흐름과 지속 피해 (방장, 매 틱) */
export function tickStatuses(w: World, e: SimEnemy): void {
  const st = e.statuses;
  let bits = e.afflicted;
  if (e.chillImmune > 0) e.chillImmune -= DT;
  if (e.lockImmune > 0) {
    e.lockImmune -= DT;
    if (e.lockImmune < 1e-6) e.lockImmune = 0;
  }
  if (e.resistT > 0) e.resistT -= DT;
  if (bits === 0) return;

  // 지속 피해는 틱 수로 센다(초로 세면 0.25 가 15틱에 딱 떨어지지 않아 한 번씩 밀린다).
  // 끝날 때 남은 조각까지 주므로 총 피해는 "초당 피해 × 지속 시간" 그대로다.
  if ((bits & SB_BURN) !== 0) {
    const s = st.burn!;
    s.t -= DT;
    const over = s.t <= 0;
    if (++e.burnAcc >= BURN_TICKS || over) {
      dot(w, e, s.power * e.burnAcc * DT, s.by, SRC_BURN, 'fire');
      e.burnAcc = 0;
      if (e.dead) return;
    }
    if (over) bits &= ~SB_BURN;
  }
  if ((bits & SB_POISON) !== 0) {
    const s = st.poison!;
    s.t -= DT;
    const over = s.t <= 0;
    if (++e.poisonAcc >= POISON_TICKS || over) {
      dot(w, e, s.power * s.stacks * e.poisonAcc * DT, s.by, SRC_POISON, 'poison');
      e.poisonAcc = 0;
      if (e.dead) return;
    }
    if (over) {
      bits &= ~SB_POISON;
      s.stacks = 0;
    }
  }
  if ((bits & SB_CHILL) !== 0) {
    const s = st.chill!;
    s.t -= DT;
    if (s.t <= 0) {
      s.power = 0;
      bits &= ~SB_CHILL;
    }
  }
  if ((bits & SB_FREEZE) !== 0) {
    const s = st.freeze!;
    s.t -= DT;
    if (s.t <= 0) {
      bits &= ~SB_FREEZE;
      e.chillImmune = CHILL_IMMUNE;
      if (s.by !== BY_SELF && lockable(e)) e.lockImmune = LOCK_IMMUNE;
    }
  }
  if ((bits & SB_SHOCK) !== 0) {
    const s = st.shock!;
    s.t -= DT;
    if (s.t <= 0) {
      bits &= ~SB_SHOCK;
      s.stacks = 0;
    }
  }
  if ((bits & SB_CURSE) !== 0) {
    const s = st.curse!;
    s.t -= DT;
    if (s.t <= 0) bits &= ~SB_CURSE;
  }
  if ((bits & SB_STUN) !== 0) {
    const s = st.stun!;
    s.t -= DT;
    if (s.t <= 0) {
      bits &= ~SB_STUN;
      if (s.by !== BY_SELF && lockable(e)) e.lockImmune = LOCK_IMMUNE;
    }
  }
  if ((bits & SB_SLOW) !== 0) {
    const s = st.slow!;
    s.t -= DT;
    if (s.t <= 0) bits &= ~SB_SLOW;
  }
  // dot() 가 e.afflicted 를 건드리지 않으므로 여기서 한 번에 적는다
  e.afflicted = bits;
}

function dot(w: World, e: SimEnemy, dmg: number, by: number, src: SourceRef, el: Element): void {
  const x = e.x;
  const y = e.y;
  const got = damageEnemy(w, e, dmg, by, src, el, false, 0, 0, null, 0, false);
  if (got > 0) {
    w.emit('hit', x, y, got, 0.5, 0, e.id);
    const p = w.bySlot[by];
    if (p && p.local) p.damageDealt += got;
  }
}

function statusList(e: SimEnemy): StatusId[] {
  const out: StatusId[] = [];
  const bits = e.afflicted;
  if (bits === 0) return out;
  for (let i = 0; i < STATUS_ORDER.length; i++) {
    const id = STATUS_ORDER[i];
    if ((bits & STATUS_BIT[id]) !== 0) out.push(id);
  }
  return out;
}

/**
 * 닭이 쓰러졌다 (방장). 우두머리는 쓰러지는 연출을 먼저 거친다.
 * quiet: 쓰러지는 연출이 끝나 걷는 것(우두머리의 몸 · 휴전 끝의 남은 닭). 처치 셈 · 낟알 · onDeath · 찬탈 셈은 그대로이고,
 * 터지는 연출(kill · killBig · crowCut)과 대장을 잃은 무리의 굳음(leaderDown)만 없다. 걷히는 모습은 부른 쪽이 정한다
 */
export function killEnemy(w: World, e: SimEnemy, slot: number, src: SourceRef, quiet = false): void {
  if (e.dead) return;
  if (e.bossRun !== null && !e.bossRun.done) {
    beginBossDeath(w, e, slot, src);
    return;
  }
  e.dead = true;
  e.hp = 0;
  w.enemyById.delete(e.id);
  if (e.teleZone !== null) {
    e.teleZone.dead = true;
    e.teleZone = null;
  }
  const crowCut = e.crowing && slot >= 0;
  const ev: KillEvent = {
    defId: e.defId,
    enemyId: e.id,
    flockId: e.flockId,
    x: e.x,
    y: e.y,
    elite: e.elite,
    leader: e.leader,
    boss: e.boss !== null,
    usurp: 0,
    maxHp: e.maxHp,
    source: { kind: src.kind, id: src.id },
    statuses: statusList(e),
  };
  if (e.hatchId !== null) ev.egg = true;

  const f = e.flock;
  if (f !== null) {
    f.alive--;
    if (e.leader) {
      // 찬탈은 대(代)로 센다: 두 대장의 짝을 둘 다 잡아도 한 대다(낟알 · 동전 · max:usurpChain 이 부풀지 않게)
      const gen = e.leaderGen > 0 ? e.leaderGen : 1;
      if (gen > f.usurps) f.usurps = gen;
      ev.usurp = gen;
      if (quiet) leaderLeft(w, f);
      else leaderDown(w, f, e);
    }
  }

  if (!quiet && e.def.quietDeath !== true) {
    const big = e.elite || e.leader || e.boss !== null;
    w.emitShared(big ? 'killBig' : 'kill', e.x, e.y, undefined, (e.def.look.size * e.scale) / 30, undefined, e.id, e.def.look.palette.body);
  }
  if (crowCut) {
    if (!quiet) w.emitShared('crowCut', e.x, e.y, undefined, undefined, undefined, e.id);
    w.hooks.counter('crowCuts', 1);
    dropCrowBounty(w, e.x, e.y);
  }
  if (ev.usurp > 0 && slot >= 0) {
    w.hooks.counter('usurps', 1);
    w.hooks.counter('max:usurpChain', ev.usurp);
  }

  const def = e.def;
  if (def.onDeath !== undefined) def.onDeath(e, w.ectx);
  const affixes = e.affixDefs;
  for (let i = 0; i < affixes.length; i++) {
    const fn = affixes[i].onDeath;
    if (fn !== undefined) fn(e, w.ectx);
  }

  dropLoot(w, e, ev, slot);
  directorOnDeath(w, e);
  if (slot >= 0) w.killQueue.push({ ev, slot, crowCut });
  if (w.outbox.enabled) w.outbox.enemyDeaths.push({ id: e.id, slot, kill: ev, crowCut });
}

/**
 * 스스로 끝난다(알이 깨어남 · 제 할 일을 마침). onDeath 와 수식어의 onDeath 는 부르고(알이면 거기서 새끼를 내놓는다),
 * 'kill' · 터짐 연출, 낟알, 처치 셈(kill 훅 · onKill), 맞는 판정은 없다. 연출은 부른 쪽이 낸다. 우두머리에는 듣지 않는다.
 * 대장이었으면 무리는 굳지 않고 물려받을 시계만 돈다
 */
export function expireEnemy(w: World, e: SimEnemy): void {
  if (e.dead || e.bossRun !== null || e.boss !== null) return;
  e.dead = true;
  e.hp = 0;
  w.enemyById.delete(e.id);
  if (e.teleZone !== null) {
    e.teleZone.dead = true;
    e.teleZone = null;
  }
  e.crowing = false;
  e.crow = 0;
  const f = e.flock;
  if (f !== null) {
    f.alive--;
    if (e.leader) leaderLeft(w, f);
  }
  const def = e.def;
  if (def.onDeath !== undefined) def.onDeath(e, w.ectx);
  const affixes = e.affixDefs;
  for (let i = 0; i < affixes.length; i++) {
    const fn = affixes[i].onDeath;
    if (fn !== undefined) fn(e, w.ectx);
  }
  directorOnDeath(w, e);
  if (w.outbox.enabled) w.outbox.enemyDeaths.push({ id: e.id, slot: -1, kill: null, crowCut: false });
}

/** 보상 없이 사라진다 (버티기 끝, 목표 달성 뒤 남은 닭) */
export function vanishEnemy(w: World, e: SimEnemy): void {
  if (e.dead) return;
  e.dead = true;
  e.hp = 0;
  w.enemyById.delete(e.id);
  if (e.teleZone !== null) {
    e.teleZone.dead = true;
    e.teleZone = null;
  }
  if (e.flock !== null) e.flock.alive--;
  w.emitShared('spawnPoof', e.x, e.y, undefined, (e.def.look.size * e.scale) / 30);
  if (w.outbox.enabled) w.outbox.enemyDeaths.push({ id: e.id, slot: -1, kill: null, crowCut: false });
}

/** 쌓인 처치를 판 진행 층과 패 훅에 알린다. 훅 안에서 또 쓰러진 닭도 같은 줄에서 이어 처리한다(깊은 재귀 없음) */
export function drainKills(w: World): void {
  if (w.drainingKills) return;
  const q = w.killQueue;
  if (q.length === 0) return;
  w.drainingKills = true;
  for (let i = 0; i < q.length; i++) {
    const k = q[i];
    w.hooks.kill(k.ev, k.slot);
    const p = w.bySlot[k.slot];
    if (p && p.local) notifyKill(w, p, k.ev, k.crowCut);
  }
  q.length = 0;
  w.drainingKills = false;
}

/** 이 기기의 밤손님이 닭을 잡았다: 기록과 훅 */
export function notifyKill(w: World, p: SimPlayer, ev: KillEvent, crowCut: boolean): void {
  p.kills++;
  dispatch(w, p, 'onKill', ev);
  if (ev.usurp > 0) dispatch(w, p, 'onUsurp', ev);
  if (crowCut) dispatch(w, p, 'onCrowCut', ev.x, ev.y);
}

// ── 닭 → 밤손님 ─────────────────────────────────────────────────────────────

export function addPlayerStatus(p: SimPlayer, id: 'burn' | 'poison' | 'slow' | 'curse', power: number, duration: number): void {
  const list = p.statuses;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (s.id === id) {
      if (power > s.power) s.power = power;
      if (duration > s.t) s.t = duration;
      return;
    }
  }
  list.push({ id, power, t: duration });
}

/**
 * 밤손님이 맞는다. 이 기기의 밤손님만 맞는다(남의 밤손님은 그쪽 기기가 판정한다).
 * through = true 면 무적·흘리기·방어를 무시한다 (거짓 새벽의 벌).
 * 실제로 맞았으면 true.
 */
export function hurtPlayer(
  w: World,
  p: SimPlayer,
  dmg: number,
  attackerId: number,
  attackerDef: string | null,
  x: number,
  y: number,
  status: readonly StatusApply[] | readonly NetStatus[] | null | undefined,
  through: boolean,
  kind: HurtKind = 'env',
): boolean {
  if (!p.local || !p.alive || p.downed || w.combat.cleared || w.truce) return false;
  // 피해 0 의 판정(피해 없는 터짐 따위)은 맞은 것이 아니다: '흘렸다' 도 modifyHurt · onHurt 도 없다
  if (!(dmg > 0)) return false;
  if (!through) {
    if (p.iframes > 0) return false;
    const ev = p.stats.get('evade');
    if (ev > 0 && p.rng.next() < (ev > 0.6 ? 0.6 : ev)) {
      if (p.iframes < 0.25) p.iframes = 0.25;
      w.emit('text', p.x, p.y - 34, undefined, undefined, undefined, p.slot, undefined, w.lang === 'en' ? 'slipped' : '흘렸다');
      return false;
    }
  }
  const sts = p.statuses;
  for (let i = 0; i < sts.length; i++) if (sts[i].id === 'curse') dmg *= 1 + sts[i].power;
  if (p.build.lists.modifyHurt.length > 0) dmg = runModifyHurt(w, p, dmg, attackerId, kind, through);
  if (!(dmg > 0)) return false;
  if (!through) {
    const armor = p.stats.get('armor');
    if (armor !== 0) dmg = Math.max(1, dmg - armor);
  }
  let left = dmg;
  if (p.shield > 0) {
    const a = p.shield < left ? p.shield : left;
    p.shield -= a;
    left -= a;
    if (p.shield <= 0) w.emit('shieldBreak', p.x, p.y);
  }
  p.hp -= left;
  p.damageTaken += left;
  p.hurtT = 1;
  if (!through && p.iframes < HURT_IFRAMES) p.iframes = HURT_IFRAMES;
  if (attackerDef !== null) p.lastAttacker = attackerDef;
  w.emit('hurt', p.x, p.y, dmg, undefined, Math.atan2(p.y - y, p.x - x), p.slot);
  if (status) {
    for (let i = 0; i < status.length; i++) {
      const s = status[i];
      if (s.id === 'burn' || s.id === 'poison' || s.id === 'slow' || s.id === 'curse') {
        addPlayerStatus(p, s.id, s.power, s.duration);
      } else if (s.id === 'chill' || s.id === 'freeze' || s.id === 'stun') {
        // 밤손님은 얼거나 기절하지 않는다. 대신 느려진다
        addPlayerStatus(p, 'slow', 0.35, s.duration);
      }
    }
  }
  const lethal = p.hp <= 0;
  if (p.build.lists.onHurt.length > 0) {
    const hev: HurtEvent = { damage: dmg, kind, attackerId, x, y, lethal };
    dispatch(w, p, 'onHurt', hev);
  }
  const thorns = p.stats.get('thorns');
  if (thorns > 0 && attackerId >= 0) {
    const e = w.enemyById.get(attackerId);
    if (e !== undefined) playerHit(w, p, SRC_THORNS, e, { damage: thorns }, p.x, p.y, F_RAW, true);
  }
  if (p.hp <= 0) playerDown(w, p);
  return true;
}

/** 닭의 근접 판정에 맞은 이 기기의 밤손님에게 피해. 맞은 슬롯 비트를 돌려준다 */
export function strikePlayers(
  w: World,
  x: number,
  y: number,
  r: number,
  damage: number,
  status: readonly StatusApply[] | null,
  attackerId: number,
  attackerDef: string | null,
  skip: number,
): number {
  let mask = 0;
  const ps = w.players;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (!p.local || !p.alive || p.downed) continue;
    const bit = 1 << p.slot;
    if ((skip & bit) !== 0) continue;
    const rr = r + p.hurtRadius;
    if ((p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) > rr * rr) continue;
    if (hurtPlayer(w, p, damage, attackerId, attackerDef, x, y, status, false, 'strike')) mask |= bit;
  }
  return mask;
}

function playerDown(w: World, p: SimPlayer): void {
  if (p.stats.get('revives') >= 1) {
    p.revivesUsed++;
    p.stats.setMods('revivesUsed', [{ stat: 'revives', add: -p.revivesUsed }]);
    // 정해진 몫으로 일으킨다: healing(굶는 밤 0)을 곱하지 않는다
    p.hp = Math.max(1, p.maxHp * REVIVE_SHARE);
    p.iframes = 2;
    w.emit('revive', p.x, p.y, undefined, undefined, undefined, p.slot);
    w.emit('ring', p.x, p.y, undefined, 220);
    w.hooks.counter('revives', 1);
    shove(w, p, 220, 520, 0.6);
    return;
  }
  p.hp = 0;
  p.downed = true;
  p.revive = 0;
  p.dashT = 0;
  p.vx = 0;
  p.vy = 0;
  p.shield = 0;
  p.statuses.length = 0;
  w.emit('downed', p.x, p.y, undefined, undefined, undefined, p.slot);
  w.hooks.playerDowned(p.slot);
}

const shoveStatus: NetStatus[] = [{ id: 'stun', power: 1, duration: 0, stacks: 0 }];

/** 둘레의 닭을 밀어내고 잠깐 기절시킨다 (되살아날 때) */
export function shove(w: World, p: SimPlayer, radius: number, force: number, stun: number): void {
  const list = w.acquireList();
  const n = w.grid.query(p.x, p.y, radius, list);
  const one = shoveStatus[0];
  one.duration = stun;
  for (let i = 0; i < n; i++) {
    const e = list[i];
    if (e.spawnT > 0 || calm(w, e)) continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    if (w.isHost) {
      damageEnemy(w, e, 0, p.slot, SRC_ENV, 'phys', false, (dx / d) * force, (dy / d) * force, shoveStatus, 1, false);
    } else if (w.outbox.enabled) {
      w.outbox.hits.push({
        enemyId: e.id,
        damage: 0,
        element: 'phys',
        crit: false,
        kx: (dx / d) * force,
        ky: (dy / d) * force,
        statuses: [{ id: 'stun', power: 1, duration: stun, stacks: 0 }],
        slot: p.slot,
        source: SRC_ENV,
      });
    }
  }
  w.releaseList();
}

/** 회복. quiet 면 작은 회복을 모았다가 한 번에 연출한다 (피 빨기) */
export function healPlayer(w: World, p: SimPlayer, amount: number, quiet: boolean): void {
  if (!p.alive || p.downed || !(amount > 0)) return;
  amount *= w.mods.healing;
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + amount);
  const got = p.hp - before;
  if (got <= 0) return;
  p.healShown += got;
  if (!quiet || p.healShown >= 5) {
    w.emit('heal', p.x, p.y, p.healShown, undefined, undefined, p.slot);
    p.healShown = 0;
  }
  if (p.build.lists.onHeal.length > 0) dispatch(w, p, 'onHeal', got);
}

/** 밤손님의 화상·중독·둔화·저주 시간 흐름 */
export function tickPlayerStatuses(w: World, p: SimPlayer): void {
  const list = p.statuses;
  if (list.length === 0) return;
  let dps = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const s = list[i];
    s.t -= DT;
    if (s.t <= 0) {
      list.splice(i, 1);
      continue;
    }
    if (s.id === 'burn' || s.id === 'poison') dps += s.power;
  }
  if (dps > 0) {
    p.dotAcc += DT;
    if (p.dotAcc >= 0.5) {
      p.dotAcc -= 0.5;
      const d = dps * 0.5;
      // 지속 피해로는 쓰러지지 않는다: 1 은 남긴다
      const take = Math.min(d, Math.max(0, p.hp - 1));
      if (take > 0) {
        p.hp -= take;
        p.damageTaken += take;
        p.hurtT = Math.max(p.hurtT, 0.5);
      }
    }
  } else {
    p.dotAcc = 0;
  }
}

/** 닭이 기절·빙결로 굳어 있는가 */
export const isHeld = (e: SimEnemy): boolean => (e.afflicted & (SB_STUN | SB_FREEZE)) !== 0;
