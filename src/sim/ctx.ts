/**
 * 콘텐츠가 받는 손잡이의 구현.
 *  PlayerCtxImpl — 연장·재주·패·족보·타고난 재주. 출처 하나에 하나씩 있고, mem 과 주기 시계를 가진다.
 *  EnemyCtxImpl  — 닭의 공격·수식어. 월드에 하나.
 * 권한 처리는 전부 여기와 damage.ts 에 있다 — 콘텐츠는 솔로인지 함께하기인지 몰라도 된다.
 */
import { angleDiff, distToSegment2 } from '@/core/math';
import type { Rng } from '@/core/rng';
import type { Anim } from '@/render/look';
import { DT } from './types';
import type {
  Ally,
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
  ShootSpec,
  SkillInstance,
  SourceRef,
  SpawnOpts,
  StatId,
  StatusApply,
  VolleySpec,
  WeaponInstance,
  Zone,
  ZoneSpec,
} from './types';
import { MUZZLE_DIST } from './internal';
import type { SimEnemy, SimPlayer } from './internal';
import { F_RAW, healPlayer, playerHit } from './damage';
import { runModifyShot } from './build';
import { spawnEnemyShot, spawnPlayerShot } from './projectiles';
import { createEnemyZone, createPlayerZone } from './zones';
import { spawnAlly } from './allies';
import { setAnim, spawnEnemy, strike } from './enemies';
import { startPattern } from './patterns';
import type { World } from './world';

const SIDE_BY_SIDE = 9;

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

  summon(allyId: string, x: number, y: number, life?: number): Ally | null {
    return spawnAlly(this.world, this, allyId, x, y, life);
  }

  hit(target: Enemy, spec: HitSpec): void {
    const w = this.world;
    const pl = this.player;
    playerHit(w, pl, this.source, target as SimEnemy, spec, pl.x, pl.y, 0, spec.noProc ?? w.hookDepth > 0);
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
      playerHit(w, pl, this.source, e, spec, e.x - c, e.y - s, 0, noProc);
      hits++;
    }
    w.releaseList();
    return hits;
  }

  applyStatus(target: Enemy, status: StatusApply): void {
    const pl = this.player;
    this.oneStatus[0] = status;
    playerHit(this.world, pl, this.source, target as SimEnemy, this.statusSpec, pl.x, pl.y, 0, true);
  }

  knock(target: Enemy, dirX: number, dirY: number, force: number): void {
    const pl = this.player;
    const k = this.knockSpec;
    k.knockback = force;
    k.dirX = dirX;
    k.dirY = dirY;
    playerHit(this.world, pl, this.source, target as SimEnemy, k, pl.x, pl.y, F_RAW, true);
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
    if (n === 0) return;
    const pl = this.player;
    pl.coins = Math.max(0, pl.coins + n);
    this.world.hooks.coins(pl.slot, n);
  }

  refund(seconds: number, skillId?: string): void {
    const pl = this.player;
    for (const s of pl.skills) {
      if (skillId !== undefined && s.defId !== skillId) continue;
      s.cd = Math.max(0, s.cd - seconds);
    }
    if (skillId === undefined) pl.activeCd = Math.max(0, pl.activeCd - seconds);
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
      if (e.dead || e.spawnT > 0 || e.fleeT > 0) continue;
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
