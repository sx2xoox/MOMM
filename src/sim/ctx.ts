/**
 * 콘텐츠가 받는 손잡이의 구현.
 *  PlayerCtxImpl — 연장·재주·패·족보·타고난 재주. 출처 하나에 하나씩 있고, mem 과 주기 시계를 가진다.
 *  EnemyCtxImpl  — 닭의 공격·수식어. 월드에 하나.
 *  BossCtxImpl   — 우두머리의 무늬 스크립트. 우두머리마다 하나. (EnemyCtxImpl 을 잇기 때문에 같은 파일에 둔다:
 *                  모듈이 서로를 부르는 엔진이라, 다른 파일에 두면 읽는 순서에 따라 부모 클래스가 아직 없을 수 있다.)
 * 권한 처리는 전부 여기와 damage.ts 에 있다 — 콘텐츠는 솔로인지 함께하기인지 몰라도 된다.
 */
import { angleDiff, distToSegment2 } from '@/core/math';
import type { Rng } from '@/core/rng';
import type { Anim } from '@/render/look';
import { P } from '@/render/palette';
import { DT } from './types';
import type {
  Ally,
  Arena,
  BossCtx,
  CardStack,
  Enemy,
  EnemyCtx,
  EnemyShootSpec,
  FxOpts,
  HitSpec,
  LText,
  PatternSpec,
  Player,
  PlayerCtx,
  Projectile,
  Script,
  ShootSpec,
  SkillInstance,
  SourceRef,
  SpawnOpts,
  StatId,
  StatMod,
  StatusApply,
  VolleySpec,
  WeaponInstance,
  Zone,
  ZoneSpec,
} from './types';
import { MUZZLE_DIST } from './internal';
import type { SimEnemy, SimPlayer, SimZone } from './internal';
import { calm, expireEnemy, F_RAW, F_STATUS, healPlayer, playerHit } from './damage';
import { BUFF_MARK, runModifyShot } from './build';
import { clearEnemyShotsIn, spawnEnemyShot, spawnPlayerShot } from './projectiles';
import { createEnemyZone, createPlayerZone, endZone, MIN_ENEMY_ZONE_DELAY, zoneById } from './zones';
import { spawnAlly } from './allies';
import { beginCrow, chargeCrow, crowRelease, endCrow, hatchEgg, setAnim, spawnEnemy, strike } from './enemies';
import { spawnFlock } from './director';
import { startPattern } from './patterns';
import { dropCrowBounty } from './pickups';
import { crowCutDepth } from './run/scaling';
import type { World } from './world';

const SIDE_BY_SIDE = 9;
// 우두머리의 울음: 끊는 데 필요한 피해(최대 체력 대비), 기본 반지름, 끊겼을 때 비틀거리는 시간
const DEFAULT_CUT = 0.05;
const DEFAULT_CROW_RADIUS = 520;
const CUT_STAGGER = 1.4;

function copyShot(to: VolleySpec, from: VolleySpec): void {
  to.proj = from.proj;
  to.x = from.x;
  to.y = from.y;
  to.angle = from.angle;
  to.speed = from.speed;
  to.damage = from.damage;
  to.element = from.element;
  to.range = from.range;
  to.life = from.life;
  to.pierce = from.pierce;
  to.bounce = from.bounce;
  to.knockback = from.knockback;
  to.size = from.size;
  to.status = from.status;
  to.args = from.args;
  to.tx = from.tx;
  to.ty = from.ty;
  to.raw = from.raw;
  to.count = from.count;
  to.spread = from.spread;
  to.jitter = from.jitter;
  to.fixedCount = from.fixedCount;
}

export class PlayerCtxImpl implements PlayerCtx {
  readonly world: World;
  readonly player: SimPlayer;
  readonly source: SourceRef;
  readonly dt = DT;
  mem: Record<string, unknown> = {};
  /** 한 우물의 메아리 cast 안 (players.ts 의 updateEchoes 가 켜고 끈다) */
  echo = false;

  private readonly inst: WeaponInstance | SkillInstance | CardStack | null;
  private readonly isCard: boolean;
  private readonly timers = new Map<string, number>();
  private readonly found: SimEnemy[] = [];
  private readonly counterKey: string;
  private readonly oneStatus: StatusApply[] = [{ id: 'slow', power: 0, duration: 0 }];
  private readonly statusSpec: HitSpec = { damage: 0 };
  private readonly knockSpec: HitSpec = { damage: 0 };

  constructor(world: World, player: SimPlayer, source: SourceRef, inst: WeaponInstance | SkillInstance | CardStack | null) {
    this.world = world;
    this.player = player;
    this.source = Object.freeze({ kind: source.kind, id: source.id });
    this.inst = inst;
    this.isCard = inst !== null && 'stacks' in inst;
    this.counterKey = `${source.kind}:${source.id}`;
    this.statusSpec.status = this.oneStatus;
  }

  get level(): number {
    const i = this.inst;
    if (i === null) return 1;
    return this.isCard ? (i as CardStack).stacks : (i as WeaponInstance).level;
  }

  get awakened(): boolean {
    const i = this.inst;
    return i !== null && !this.isCard && (i as WeaponInstance).awakened;
  }

  get rng(): Rng {
    return this.player.rng;
  }

  get time(): number {
    return this.world.time;
  }

  get act(): number {
    return this.world.act;
  }

  get hpMul(): number {
    return this.world.hpMul;
  }

  get baseHpMul(): number {
    return this.world.baseHpMul;
  }

  /** 길목이 바뀔 때: mem 과 주기 시계를 비운다 */
  reset(): void {
    this.mem = {};
    this.timers.clear();
  }

  stat(id: StatId): number {
    return this.player.stats.get(id);
  }

  /**
   * 한 발 쏜다. modifyShot 훅 → 스탯 순으로 적용된다(치명타와 닭 쪽 보정은 맞는 순간에).
   * 돌려받은 탄은 그 자리에서만 고쳐 쓴다 — 탄 객체는 재사용되므로 틱을 넘겨 쥐고 있지 말 것.
   */
  shoot(spec: ShootSpec): Projectile | null {
    const w = this.world;
    const s = w.pushShot();
    copyShot(s, spec);
    s.source = this.source;
    if (spec.raw !== true) runModifyShot(w, this.player, s);
    const p = spawnPlayerShot(w, this, s, s.angle, 0);
    w.popShot();
    return p;
  }

  /**
   * 여러 발. count 에 multishot 스탯이 더해지고(fixedCount 면 그대로), spread 가 0 이면 나란히 나간다.
   * modifyShot 훅은 묶음 전체에 한 번, 총구 연출(muzzle)도 한 번.
   */
  volley(spec: VolleySpec): void {
    const w = this.world;
    const pl = this.player;
    const s = w.pushShot();
    copyShot(s, spec);
    s.source = this.source;
    const raw = spec.raw === true;
    if (!raw) runModifyShot(w, pl, s);
    let count = s.count ?? 1;
    if (!raw && s.fixedCount !== true) count += Math.round(pl.stats.get('multishot'));
    if (count < 1) count = 1;
    const spread = s.spread ?? 0;
    const jitter = s.jitter ?? 0;
    const base = s.angle;
    for (let i = 0; i < count; i++) {
      let a = base;
      let side = 0;
      if (count > 1) {
        if (spread > 0) a += spread * (i / (count - 1) - 0.5);
        else side = (i - (count - 1) / 2) * SIDE_BY_SIDE;
      }
      if (jitter > 0) a += pl.rng.range(-jitter, jitter);
      spawnPlayerShot(w, this, s, a, side);
    }
    const mx = s.x ?? pl.x + Math.cos(pl.aim) * MUZZLE_DIST;
    const my = s.y ?? pl.y + Math.sin(pl.aim) * MUZZLE_DIST;
    w.popShot();
    w.emit('muzzle', mx, my, undefined, undefined, base, pl.slot);
  }

  /** 장판을 깐다. 크기에 area, 지속에 duration 스탯이 곱해진다(raw 면 그대로). 피해는 맞는 순간의 스탯으로 */
  zone(spec: ZoneSpec): Zone {
    return createPlayerZone(this.world, this, spec);
  }

  endZone(z: Zone | number): void {
    const w = this.world;
    const found = typeof z === 'number' ? zoneById(w, z) : (z as SimZone);
    if (found === null || found.team !== 0 || found.ownerId !== this.player.slot || !found.auth) return;
    endZone(w, found);
  }

  summon(allyId: string, x: number, y: number, life?: number): Ally | null {
    return spawnAlly(this.world, this, allyId, x, y, life);
  }

  hit(target: Enemy, spec: HitSpec): void {
    const w = this.world;
    const pl = this.player;
    playerHit(w, pl, this.source, target as SimEnemy, spec, pl.x, pl.y, 0, spec.noProc ?? w.hookDepth > 0);
  }

  hitKilled(target: Enemy, spec: HitSpec): boolean {
    const w = this.world;
    w.lastHitKilled = false;
    this.hit(target, spec);
    return w.lastHitKilled;
  }

  /** 원 범위 피해. r 에는 area 스탯이 곱해지지 않는다(필요하면 ctx.stat('area') 를 직접 곱한다) */
  hitCircle(x: number, y: number, r: number, spec: HitSpec): number {
    const w = this.world;
    const pl = this.player;
    const noProc = spec.noProc ?? w.hookDepth > 0;
    const list = w.acquireList();
    const n = w.grid.query(x, y, r, list);
    let hits = 0;
    for (let i = 0; i < n; i++) {
      const e = list[i];
      if (e.dead || e.spawnT > 0 || e.fleeT > 0) continue;
      playerHit(w, pl, this.source, e, spec, x, y, 0, noProc);
      hits++;
    }
    w.releaseList();
    return hits;
  }

  hitCone(x: number, y: number, angle: number, arc: number, r: number, spec: HitSpec): number {
    const w = this.world;
    const pl = this.player;
    const noProc = spec.noProc ?? w.hookDepth > 0;
    const list = w.acquireList();
    const n = w.grid.query(x, y, r, list);
    let hits = 0;
    for (let i = 0; i < n; i++) {
      const e = list[i];
      if (e.dead || e.spawnT > 0 || e.fleeT > 0) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const d = Math.hypot(dx, dy);
      if (d > e.radius) {
        const off = Math.abs(angleDiff(angle, Math.atan2(dy, dx)));
        if (off > arc / 2 + Math.asin(Math.min(1, e.radius / d))) continue;
      }
      playerHit(w, pl, this.source, e, spec, x, y, 0, noProc);
      hits++;
    }
    w.releaseList();
    return hits;
  }

  /** 선분 범위 피해. 넉백은 선이 뻗는 방향으로 */
  hitLine(x: number, y: number, angle: number, len: number, width: number, spec: HitSpec): number {
    const w = this.world;
    const pl = this.player;
    const noProc = spec.noProc ?? w.hookDepth > 0;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const ex = x + c * len;
    const ey = y + s * len;
    const list = w.acquireList();
    const n = w.grid.query(x + c * len * 0.5, y + s * len * 0.5, len / 2 + width / 2, list);
    let hits = 0;
    for (let i = 0; i < n; i++) {
      const e = list[i];
      if (e.dead || e.spawnT > 0 || e.fleeT > 0) continue;
      const rr = width / 2 + e.radius;
      if (distToSegment2(e.x, e.y, x, y, ex, ey) > rr * rr) continue;
      playerHit(w, pl, this.source, e, spec, e.x - c, e.y - s, 0, noProc, x, y, angle);
      hits++;
    }
    w.releaseList();
    return hits;
  }

  /**
   * 상태이상만 건다(피해 없음). 확률·세기·지속에 스탯이 붙고 modifyHit 훅도 돈다 —
   * 겹을 더하거나 다른 상태이상을 얹는 패가 여기에도 듣는다. 다만 훅이 피해를 얹어도 피해는 끝까지 0 이다
   * ("모든 타격에 피해를 얹는다" 같은 패가 상태이상 걸기를 타격으로 바꿔 놓지 않게).
   */
  applyStatus(target: Enemy, status: StatusApply): void {
    const pl = this.player;
    // 훅이 이 목록을 제자리에서 늘려 놓았더라도 다음 번까지 끌고 가지 않는다
    this.oneStatus.length = 1;
    this.oneStatus[0] = status;
    playerHit(this.world, pl, this.source, target as SimEnemy, this.statusSpec, pl.x, pl.y, F_STATUS, true);
  }

  knock(target: Enemy, dirX: number, dirY: number, force: number): void {
    const pl = this.player;
    const k = this.knockSpec;
    k.knockback = force;
    k.dirX = dirX;
    k.dirY = dirY;
    playerHit(this.world, pl, this.source, target as SimEnemy, k, pl.x, pl.y, F_RAW, true);
  }

  clearBullets(x: number, y: number, r: number): number {
    return clearEnemyShotsIn(this.world, x, y, r);
  }

  heal(amount: number): void {
    healPlayer(this.world, this.player, amount, false);
  }

  addShield(amount: number): void {
    if (amount > 0) this.player.shield += amount;
  }

  addIframes(seconds: number): void {
    if (seconds > this.player.iframes) this.player.iframes = seconds;
  }

  addCoins(n: number): void {
    if (n === 0 || this.echo) return;
    const pl = this.player;
    pl.coins = Math.max(0, pl.coins + n);
    this.world.hooks.coins(pl.slot, n);
  }

  refund(seconds: number, skillId?: string): void {
    if (this.echo) return;
    const pl = this.player;
    for (const s of pl.skills) {
      if (skillId !== undefined && s.defId !== skillId) continue;
      s.cd = Math.max(0, s.cd - seconds);
    }
    if (skillId === undefined) pl.activeCd = Math.max(0, pl.activeCd - seconds);
  }

  /** 부른 출처 하나만: 재주면 그 재주, 밤손님(타고난 재주·고유 재주)이면 고유 재주. 그 밖의 출처는 아무 일도 없다 */
  refundSelf(seconds: number): void {
    if (!(seconds > 0) || this.echo) return;
    const pl = this.player;
    const k = this.source.kind;
    if (k === 'skill') {
      const inst = this.inst as SkillInstance | null;
      if (inst !== null && pl.skills.indexOf(inst) >= 0) inst.cd = Math.max(0, inst.cd - seconds);
    } else if (k === 'char') {
      pl.activeCd = Math.max(0, pl.activeCd - seconds);
    }
  }

  addDash(n = 1): void {
    const pl = this.player;
    const add = Math.floor(n);
    if (!(add > 0) || pl.dashCharges >= pl.dashMax) return;
    pl.dashCharges = Math.min(pl.dashMax, pl.dashCharges + add);
    if (pl.dashCharges >= pl.dashMax) pl.dashRecharge = 0;
  }

  gauge(key: string, g: { value: number; max: number; style?: 'pips' | 'bar' } | null): void {
    const all = this.player.gauges;
    const id = `${this.counterKey}#${key}`;
    if (g === null) {
      delete all[id];
      return;
    }
    const max = g.max > 0 ? g.max : 0;
    const v = g.value > 0 ? Math.min(g.value, max) : 0;
    const style = g.style ?? 'pips';
    const cur = all[id];
    if (cur === undefined) all[id] = { value: v, max, style };
    else {
      cur.value = v;
      cur.max = max;
      cur.style = style;
    }
  }

  count(key: string, n = 1): void {
    if (n !== 0 && n === n && !this.echo) this.world.hooks.counter(key, n);
  }

  nearestEnemy(x?: number, y?: number, maxDist?: number, filter?: (e: Enemy) => boolean): Enemy | null {
    return this.world.nearestEnemy(x ?? this.player.x, y ?? this.player.y, maxDist, filter);
  }

  /** 돌려주는 배열은 이 손잡이가 다시 쓴다 — 다음 enemiesIn 호출 전까지만 유효하다 */
  enemiesIn(x: number, y: number, r: number): Enemy[] {
    return this.world.enemiesInCircle(x, y, r, this.found);
  }

  randomEnemy(maxDist?: number): Enemy | null {
    const arr = this.world.enemies;
    const pl = this.player;
    const max2 = maxDist !== undefined ? maxDist * maxDist : Infinity;
    let pick: SimEnemy | null = null;
    let seen = 0;
    for (let i = 0; i < arr.length; i++) {
      const e = arr[i];
      if (e.dead || e.spawnT > 0 || e.fleeT > 0 || calm(this.world, e)) continue;
      if (max2 !== Infinity && (e.x - pl.x) * (e.x - pl.x) + (e.y - pl.y) * (e.y - pl.y) > max2) continue;
      seen++;
      if (pl.rng.next() * seen < 1) pick = e;
    }
    return pick;
  }

  counter(key: string, delta?: number): number {
    const all = this.player.counters;
    let bag = all[this.counterKey];
    if (bag === undefined) bag = all[this.counterKey] = {};
    let v = bag[key] ?? 0;
    if (delta !== undefined && delta !== 0) {
      v += delta;
      bag[key] = v;
    }
    return v;
  }

  setMods(key: string, mods: readonly StatMod[]): void {
    this.player.stats.setMods(`${this.counterKey}#${key}`, mods);
  }

  buff(key: string, mods: readonly StatMod[], seconds: number): void {
    const pl = this.player;
    const id = `${this.counterKey}${BUFF_MARK}${key}`;
    const buffs = pl.buffs;
    let at = -1;
    for (let i = 0; i < buffs.length; i++) {
      if (buffs[i].id === id) {
        at = i;
        break;
      }
    }
    if (mods.length === 0 || !(seconds > 0)) {
      pl.stats.clearMods(id);
      if (at >= 0) buffs.splice(at, 1);
      return;
    }
    pl.stats.setMods(id, mods);
    const until = this.world.time + seconds;
    if (at >= 0) buffs[at].until = until;
    else buffs.push({ id, until });
  }

  every(key: string, seconds: number): boolean {
    const now = this.world.time;
    const at = this.timers.get(key);
    if (at === undefined) {
      this.timers.set(key, now + seconds);
      return false;
    }
    if (now < at) return false;
    this.timers.set(key, at + seconds > now ? at + seconds : now + seconds);
    return true;
  }

  fx(kind: string, x: number, y: number, opts?: FxOpts): void {
    if (opts === undefined) this.world.emit(kind, x, y);
    else this.world.emit(kind, x, y, opts.n, opts.s, opts.a, opts.id, opts.c, opts.str);
  }

  say(text: LText): void {
    const w = this.world;
    const pl = this.player;
    w.emit('text', pl.x, pl.y - 34, undefined, undefined, undefined, pl.slot, undefined, (w.lang === 'en' ? text.en : undefined) ?? text.ko);
  }
}

export class EnemyCtxImpl implements EnemyCtx {
  readonly world: World;
  readonly dt = DT;
  private readonly one: EnemyShootSpec = { proj: '', angle: 0, speed: 0, damage: 0 };

  constructor(world: World) {
    this.world = world;
  }

  get rng(): Rng {
    return this.world.rng;
  }

  get time(): number {
    return this.world.time;
  }

  get threat(): number {
    return this.world.threat;
  }

  target(e: Enemy): Player | null {
    return this.world.targetOf(e as SimEnemy);
  }

  /** 표적(밤손님, 또는 눈길을 끄는 아군)까지의 각도 */
  aim(e: Enemy): number {
    const s = e as SimEnemy;
    if (!s.hasAim) return s.facing === 1 ? 0 : Math.PI;
    return Math.atan2(s.aimY - s.y, s.aimX - s.x);
  }

  distToTarget(e: Enemy): number {
    const s = e as SimEnemy;
    if (!s.hasAim) return Infinity;
    return Math.hypot(s.aimX - s.x, s.aimY - s.y);
  }

  shoot(e: Enemy, spec: EnemyShootSpec): void {
    const s = e as SimEnemy;
    const x = spec.x ?? s.x + Math.cos(spec.angle) * s.radius * 0.6;
    const y = spec.y ?? s.y + Math.sin(spec.angle) * s.radius * 0.6;
    spawnEnemyShot(this.world, s, spec, x, y);
  }

  pattern(e: Enemy, spec: PatternSpec): void {
    startPattern(this.world, e as SimEnemy, spec);
  }

  zone(e: Enemy | null, spec: ZoneSpec): Zone {
    return createEnemyZone(this.world, e as SimEnemy | null, spec);
  }

  endZone(z: Zone | number): void {
    const w = this.world;
    const found = typeof z === 'number' ? zoneById(w, z) : (z as SimZone);
    if (found === null || found.team !== 1 || !found.auth) return;
    endZone(w, found);
  }

  spawn(enemyId: string, x: number, y: number, opts?: SpawnOpts): Enemy | null {
    return spawnEnemy(this.world, enemyId, x, y, opts);
  }

  moveToward(e: Enemy, x: number, y: number, speedMul = 1): void {
    const s = e as SimEnemy;
    const dx = x - s.x;
    const dy = y - s.y;
    const d = Math.hypot(dx, dy);
    if (d < 1) {
      s.wantX = 0;
      s.wantY = 0;
      return;
    }
    const sp = this.world.speedOf(s) * speedMul;
    s.wantX = (dx / d) * sp;
    s.wantY = (dy / d) * sp;
  }

  moveAway(e: Enemy, x: number, y: number, speedMul = 1): void {
    const s = e as SimEnemy;
    const dx = s.x - x;
    const dy = s.y - y;
    const d = Math.hypot(dx, dy) || 1;
    const sp = this.world.speedOf(s) * speedMul;
    s.wantX = (dx / d) * sp;
    s.wantY = (dy / d) * sp;
  }

  strafe(e: Enemy, dir: 1 | -1, speedMul = 1): void {
    const s = e as SimEnemy;
    if (!s.hasAim) return;
    const dx = s.aimX - s.x;
    const dy = s.aimY - s.y;
    const d = Math.hypot(dx, dy) || 1;
    const sp = this.world.speedOf(s) * speedMul;
    s.wantX = (-dy / d) * dir * sp;
    s.wantY = (dx / d) * dir * sp;
  }

  stop(e: Enemy): void {
    const s = e as SimEnemy;
    s.wantX = 0;
    s.wantY = 0;
  }

  impulse(e: Enemy, dirX: number, dirY: number, speed: number): void {
    const s = e as SimEnemy;
    const d = Math.hypot(dirX, dirY);
    if (d < 1e-6) return;
    s.ix += (dirX / d) * speed;
    s.iy += (dirY / d) * speed;
  }

  setAnim(e: Enemy, anim: Anim): void {
    setAnim(e as SimEnemy, anim);
  }

  holdAnim(e: Enemy, anim: Anim, seconds: number): void {
    const s = e as SimEnemy;
    if (!(seconds > 0)) {
      s.animHoldT = 0;
      return;
    }
    const prev = s.animHoldT > 0 ? s.animHold : null;
    s.animHold = anim;
    s.animHoldT = seconds;
    // 공격·기절·울음 중이면 그쪽이 앞선다: 걷기·서기(또는 앞서 붙든 몸짓) 자리에서만 바로 바꿔 보인다
    const cur = s.anim;
    if (cur === 'idle' || cur === 'walk' || cur === 'fly' || cur === prev) setAnim(s, anim);
  }

  lockFacing(e: Enemy, seconds: number, facing?: 1 | -1): void {
    const s = e as SimEnemy;
    s.faceLockT = seconds > 0 ? seconds : 0;
    if (facing === 1 || facing === -1) s.facing = facing;
  }

  expire(e: Enemy): void {
    expireEnemy(this.world, e as SimEnemy);
  }

  hatchNow(e: Enemy): void {
    const s = e as SimEnemy;
    if (!s.dead && s.hatchId !== null) hatchEgg(this.world, s);
  }

  fx(kind: string, x: number, y: number, opts?: FxOpts): void {
    if (opts === undefined) this.world.emitShared(kind, x, y);
    else this.world.emitShared(kind, x, y, opts.n, opts.s, opts.a, opts.id, opts.c, opts.str);
  }

  hurtPlayersIn(e: Enemy | null, x: number, y: number, r: number, damage: number, status?: StatusApply[]): void {
    strike(this.world, e as SimEnemy | null, x, y, r, damage, status ?? null);
  }

  heal(e: Enemy, amount: number): void {
    if (e.dead || amount <= 0) return;
    e.hp = Math.min(e.maxHp, e.hp + amount);
  }

  /** 탄 한 발을 재사용 주문서로 쏜다 (탄막 무늬용, 할당 없음) */
  shootReuse(): EnemyShootSpec {
    return this.one;
  }
}

export class BossCtxImpl extends EnemyCtxImpl implements BossCtx {
  readonly boss: SimEnemy;

  constructor(world: World, boss: SimEnemy) {
    super(world);
    this.boss = boss;
  }

  get phase(): number {
    return this.boss.boss!.phase;
  }

  get hpRatio(): number {
    return this.boss.maxHp > 0 ? this.boss.hp / this.boss.maxHp : 0;
  }

  get arena(): Arena {
    return this.world.arena;
  }

  *moveTo(x: number, y: number, speedMul = 1, maxTime = 4): Script {
    const e = this.boss;
    let t = 0;
    while (t < maxTime) {
      const d = Math.hypot(x - e.x, y - e.y);
      if (d < 10) break;
      this.moveToward(e, x, y, speedMul);
      // 다 왔으면 지나치지 않게 줄인다
      const sp = Math.hypot(e.wantX, e.wantY);
      if (sp * DT > d && sp > 0) {
        e.wantX *= d / (sp * DT);
        e.wantY *= d / (sp * DT);
      }
      setAnim(e, 'walk');
      e.facing = x >= e.x ? 1 : -1;
      t += DT;
      yield 0;
    }
    setAnim(e, 'idle');
  }

  *charge(angle: number, opts: { windup: number; speed: number; dist: number; damage: number; width?: number }): Script {
    const e = this.boss;
    const w = this.world;
    const windup = Math.max(0.35, opts.windup);
    const width = opts.width ?? e.radius * 2;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    e.facing = dx >= 0 ? 1 : -1;
    setAnim(e, 'windup');
    createEnemyZone(
      w,
      e,
      { x: e.x, y: e.y, angle, shape: { kind: 'line', len: opts.dist, width }, visual: 'telegraph', delay: windup, duration: 0, damage: 0 },
      true,
    );
    yield windup;
    setAnim(e, 'attack');
    w.emitShared('dust', e.x, e.y, undefined, 2, angle);
    let left = opts.dist;
    let hit = 0;
    let first = true;
    while (left > 0) {
      if (!first && e.bumped) break;
      e.wantX = dx * opts.speed;
      e.wantY = dy * opts.speed;
      left -= opts.speed * DT;
      // 돌진하는 동안 몸통 박치기는 쉰다: 돌진의 판정이 그 몫이다 (먼저 닿아 무적 시간이 돌진을 삼키지 않게)
      if (e.touchCd < 2 * DT) e.touchCd = 2 * DT;
      hit |= strike(w, e, e.x, e.y, width / 2 + 4, opts.damage, null, hit, first || (w.tick & 3) === 0, true);
      first = false;
      yield 0;
    }
    w.emitShared('dust', e.x, e.y, undefined, 2);
    if (e.bumped) w.emitShared('shake', e.x, e.y, undefined, 0.4);
    setAnim(e, 'idle');
  }

  *leap(x: number, y: number, opts: { airtime: number; radius: number; damage: number }): Script {
    const e = this.boss;
    const w = this.world;
    const airtime = Math.max(MIN_ENEMY_ZONE_DELAY, opts.airtime);
    const hw = w.arena.w / 2 - e.radius;
    const hh = w.arena.h / 2 - e.radius;
    const tx = x < -hw ? -hw : x > hw ? hw : x;
    const ty = y < -hh ? -hh : y > hh ? hh : y;
    // 주인을 적어 둔다(따라다니지는 않는다): 단계가 바뀌어 뛰기가 끊기면 이 전조도 함께 걷힌다
    createEnemyZone(w, e, { x: tx, y: ty, shape: { kind: 'circle', r: opts.radius }, visual: 'telegraph', delay: airtime, duration: 0, damage: 0 }, true);
    const fx = e.x;
    const fy = e.y;
    e.airborne = true;
    e.facing = tx >= e.x ? 1 : -1;
    setAnim(e, 'fly');
    let t = 0;
    while (t < airtime) {
      t += DT;
      const k = t >= airtime ? 1 : t / airtime;
      e.x = fx + (tx - fx) * k;
      e.y = fy + (ty - fy) * k;
      yield 0;
    }
    e.airborne = false;
    strike(w, e, tx, ty, opts.radius, opts.damage, null);
    createEnemyZone(w, null, { x: tx, y: ty, shape: { kind: 'circle', r: opts.radius }, visual: 'slam', delay: 0, duration: 0, damage: 0 }, true);
    w.emitShared('dust', tx, ty, undefined, opts.radius / 40);
    w.emitShared('shake', tx, ty, undefined, 0.6);
    setAnim(e, 'idle');
  }

  /**
   * 울음. cut 은 "모으는 동안 이만큼 맞으면 끊긴다"를 최대 체력 대비 비율로 적는다(기본 0.05).
   * 끊기면 우두머리가 한동안 비틀거린다 — 가장 큰 틈이다.
   * 최대 체력은 깊이 몫을 덜어 내고 센다(scaling.ts crowCutDepth): 깊은 판에서도 끊는 데 드는 피해가 깊이 0 과 같다.
   */
  *crow(opts: { charge: number; damage: number; radius?: number; cut?: number }): Generator<number, boolean, void> {
    const e = this.boss;
    const w = this.world;
    const run = e.bossRun!;
    const cut = ((opts.cut ?? DEFAULT_CUT) * e.maxHp) / crowCutDepth(w.spec);
    run.crowDamage = 0;
    // 첫닭 흉내(bossCrows)의 시계: 울기 시작할 때와 울음이 끝날 때(다 울었든 끊겼든) 다시 잰다
    run.lastCrowT = w.time;
    beginCrow(w, e, opts.charge, opts.radius ?? DEFAULT_CROW_RADIUS, opts.damage, 0.3);
    for (;;) {
      if (run.crowDamage >= cut) {
        endCrow(e);
        run.lastCrowT = w.time;
        w.combat.dawn = 0;
        w.emitShared('crowCut', e.x, e.y, undefined, undefined, undefined, e.id);
        w.hooks.counter('crowCuts', 1);
        w.hooks.counter('bossCrowCuts', 1);
        dropCrowBounty(w, e.x, e.y);
        w.reportCrowCut(run.lastSlot, e.x, e.y);
        setAnim(e, 'stun');
        yield CUT_STAGGER;
        setAnim(e, 'idle');
        return false;
      }
      const full = chargeCrow(e);
      w.combat.dawn = Math.min(1, e.crow);
      if (full) break;
      yield 0;
    }
    crowRelease(w, e);
    run.lastCrowT = w.time;
    run.crowsDone++;
    w.bossCrowsDone++;
    w.combat.dawn = 0;
    w.emitShared('flash', e.x, e.y, undefined, 0.6, undefined, undefined, P.dawn);
    setAnim(e, 'attack');
    yield 0.7;
    setAnim(e, 'idle');
    return true;
  }

  *patternAndWait(spec: PatternSpec): Script {
    const run = startPattern(this.world, this.boss, spec);
    setAnim(this.boss, 'attack');
    while (run.live) yield 0;
  }

  summonFlock(members: Array<{ enemy: string; count: number }>, around?: { x: number; y: number; r: number }): Enemy[] {
    const e = this.boss;
    const at = around ?? { x: e.x, y: e.y, r: e.radius + 120 };
    const a = this.world.rng.angle();
    const d = around ? this.world.rng.range(0, at.r) : at.r;
    const f = spawnFlock(this.world, members, at.x + Math.cos(a) * d, at.y + Math.sin(a) * d, false);
    return f === null ? [] : f.members.slice();
  }

  bark(text: LText, seconds = 2.6): void {
    const b = this.boss.boss!;
    b.bark = text;
    b.barkT = seconds;
  }

  setInvuln(on: boolean): void {
    this.boss.boss!.invuln = on;
  }

  randomPoint(margin = 140): { x: number; y: number } {
    const a = this.world.arena;
    const rng = this.world.rng;
    const hw = Math.max(10, a.w / 2 - margin);
    const hh = Math.max(10, a.h / 2 - margin);
    return { x: rng.range(-hw, hw), y: rng.range(-hh, hh) };
  }

  /** 표적에서 dist 만큼 떨어진 지점. 우두머리가 있는 쪽으로 치우쳐 고른다 */
  pointNearTarget(dist: number): { x: number; y: number } {
    const e = this.boss;
    const a = this.world.arena;
    const tx = e.hasAim ? e.aimX : 0;
    const ty = e.hasAim ? e.aimY : 0;
    const ang = Math.atan2(e.y - ty, e.x - tx) + this.world.rng.range(-0.9, 0.9);
    const hw = a.w / 2 - e.radius - 10;
    const hh = a.h / 2 - e.radius - 10;
    const x = tx + Math.cos(ang) * dist;
    const y = ty + Math.sin(ang) * dist;
    return { x: x < -hw ? -hw : x > hw ? hw : x, y: y < -hh ? -hh : y > hh ? hh : y };
  }
}
