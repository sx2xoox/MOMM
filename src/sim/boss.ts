/**
 * 우두머리: 등장 → 단계(체력 경계) → 무늬 고르기 → 쓰러지는 연출.
 * 무늬와 단계 진입 연출은 제너레이터 스크립트(Script)이고, BossCtxImpl 이 그 손잡이다.
 *
 *  - 등장(introT)과 단계 진입(enter) 동안은 무적이다.
 *  - 한 방에 단계를 건너뛰지 못한다(피해가 경계에서 멈춘다).
 *  - 기절은 0.35초로 줄고, 밀리지 않는다.
 */
import { P } from '@/render/palette';
import { Bosses } from './registry';
import { DT } from './types';
import type { Arena, BossCtx, BossDef, EnemyDef, LText, PatternSpec, Script, SourceRef } from './types';
import type { SimEnemy } from './internal';
import { EnemyCtxImpl } from './ctx';
import { killEnemy, SRC_ENV } from './damage';
import { beginCrow, chargeCrow, crowRelease, endCrow, makeEnemy, presetMove, setAnim, stepScript, strike, announceSpawn } from './enemies';
import { cancelPatterns, startPattern } from './patterns';
import { clearEnemyShots } from './projectiles';
import { clearEnemyZones, createEnemyZone, MIN_ENEMY_ZONE_DELAY } from './zones';
import { spawnFlock } from './director';
import type { World } from './world';

const INTRO_TIME = 2.2;
const DEFAULT_CUT = 0.05;
const DEFAULT_CROW_RADIUS = 520;
const CUT_STAGGER = 1.4;

const M_INTRO = 0;
const M_ENTER = 1;
const M_REST = 2;
const M_PATTERN = 3;
const M_DEATH = 4;

export interface BossRun {
  def: BossDef;
  ctx: BossCtxImpl;
  mode: number;
  script: Generator<number, unknown, void> | null;
  scriptWait: number;
  restT: number;
  /** 무늬별 재사용 시계 (단계가 바뀌면 다시 만든다) */
  cds: number[];
  /** 지금 도는 무늬 번호, 직전 무늬 번호 */
  current: number;
  last: number;
  /** 이 단계에서 체력이 내려갈 수 있는 바닥 */
  hpFloor: number;
  /** 울음을 모으는 동안 받은 피해 */
  crowDamage: number;
  lastSlot: number;
  dying: boolean;
  /** 쓰러지는 연출까지 끝났다 */
  done: boolean;
  deathSlot: number;
  deathSrc: SourceRef;
}

const derived = new Map<string, EnemyDef>();

/** 우두머리 정의에서 닭 정의를 만들어 낸다 (엔진 안에서 Enemy.def 로 쓴다) */
function enemyDefOf(b: BossDef): EnemyDef {
  let d = derived.get(b.id);
  if (d === undefined || d.look !== b.look) {
    d = {
      id: b.id,
      name: b.name,
      blurb: b.blurb,
      lore: b.lore,
      tier: 'elite',
      look: b.look,
      hp: b.hp,
      speed: b.speed,
      radius: b.radius,
      mass: 1e6,
      touch: b.touch,
      xp: 120,
      move: { kind: 'chase' },
      resist: b.resist,
      noLeader: true,
    };
    derived.set(b.id, d);
  }
  return d;
}

export function spawnBoss(w: World, bossId: string, x: number, y: number): SimEnemy {
  const def = Bosses.get(bossId);
  const hp = def.hp * w.hpMul;
  const e = makeEnemy(w, enemyDefOf(def), x, y, hp, 0, false);
  e.anim = 'idle';
  e.boss = {
    defId: def.id,
    phase: 0,
    phaseT: 0,
    invuln: true,
    bark: null,
    barkT: 0,
    introT: INTRO_TIME,
    thresholds: def.phases.slice(0, -1).map((p) => p.until),
  };
  const ctx = new BossCtxImpl(w, e);
  e.bossRun = {
    def,
    ctx,
    mode: M_INTRO,
    script: null,
    scriptWait: 0,
    restT: 0,
    cds: [],
    current: -1,
    last: -1,
    hpFloor: def.phases.length > 1 ? def.phases[0].until * hp : 0,
    crowDamage: 0,
    lastSlot: -1,
    dying: false,
    done: false,
    deathSlot: -1,
    deathSrc: SRC_ENV,
  };
  w.combat.bossId = e.id;
  w.emitShared('bossIntro', x, y, undefined, def.look.size / 30, undefined, e.id, undefined, def.id);
  announceSpawn(w, e);
  return e;
}

function* pause(seconds: number): Script {
  yield seconds;
}

function enterPhase(w: World, e: SimEnemy, phase: number, first: boolean): void {
  const run = e.bossRun!;
  const b = e.boss!;
  const phases = run.def.phases;
  b.phase = phase;
  b.phaseT = 0;
  run.hpFloor = phase < phases.length - 1 ? phases[phase].until * e.maxHp : 0;
  run.cds = phases[phase].patterns.map(() => 0);
  run.current = -1;
  run.last = -1;
  if (!first) {
    cancelPatterns(w, e);
    if (e.crowing) {
      endCrow(e);
      w.combat.dawn = 0;
    }
    for (const z of w.zones) if (z.team === 1 && (z.anchor === e || z.ownerId === e.id)) z.dead = true;
    e.airborne = false;
    w.emitShared('bossPhase', e.x, e.y, phase, undefined, undefined, e.id);
  }
  const enter = phases[phase].enter;
  if (enter !== undefined) {
    b.invuln = true;
    run.script = enter(run.ctx);
    run.scriptWait = 0;
    run.mode = M_ENTER;
  } else if (first) {
    b.invuln = false;
    run.mode = M_REST;
    run.restT = 0.5;
  } else {
    b.invuln = true;
    setAnim(e, 'stun');
    run.script = pause(1);
    run.scriptWait = 0;
    run.mode = M_ENTER;
  }
}

function pickPattern(w: World, e: SimEnemy): number {
  const run = e.bossRun!;
  const patterns = run.def.phases[e.boss!.phase].patterns;
  const d = e.hasAim ? Math.hypot(e.aimX - e.x, e.aimY - e.y) : 0;
  let total = 0;
  let usable = 0;
  for (let k = 0; k < patterns.length; k++) {
    const p = patterns[k];
    if (run.cds[k] > 0) continue;
    if (p.range !== undefined && (d < p.range[0] || d > p.range[1])) continue;
    usable++;
    if (k !== run.last) total += p.weight ?? 1;
  }
  if (usable === 0) return -1;
  // 고를 것이 하나뿐이면 같은 무늬를 다시 쓴다
  const skipLast = total > 0;
  if (!skipLast) total = patterns[run.last].weight ?? 1;
  let r = w.rng.next() * total;
  for (let k = 0; k < patterns.length; k++) {
    const p = patterns[k];
    if (run.cds[k] > 0) continue;
    if (p.range !== undefined && (d < p.range[0] || d > p.range[1])) continue;
    if (skipLast && k === run.last) continue;
    r -= p.weight ?? 1;
    if (r < 0) return k;
  }
  return -1;
}

function aimBoss(w: World, e: SimEnemy): void {
  let best = -1;
  let bd = Infinity;
  const ps = w.players;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (!p.alive || p.downed) continue;
    const d = (p.x - e.x) * (p.x - e.x) + (p.y - e.y) * (p.y - e.y);
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  if (best >= 0) {
    const p = ps[best];
    e.targetId = p.slot;
    e.aimX = p.x;
    e.aimY = p.y;
    e.hasAim = true;
  } else {
    e.targetId = -1;
    e.hasAim = false;
  }
}

/** 우두머리 한 틱 (방장). held = 기절·빙결 중 */
export function updateBoss(w: World, e: SimEnemy, held: boolean): void {
  const run = e.bossRun!;
  const b = e.boss!;
  b.phaseT += DT;
  if (b.barkT > 0) {
    b.barkT -= DT;
    if (b.barkT <= 0) b.bark = null;
  }
  aimBoss(w, e);

  if (run.mode === M_INTRO) {
    b.introT -= DT;
    if (b.introT <= 0) {
      b.introT = 0;
      enterPhase(w, e, 0, true);
    }
    return;
  }
  if (run.dying) {
    if (!stepScript(run)) {
      run.done = true;
      const slot = run.deathSlot;
      const src = run.deathSrc;
      const mine = w.combat.bossId === e.id;
      killEnemy(w, e, slot, src);
      if (mine) {
        // 우두머리가 쓰러지면 남은 닭도 함께 쓰러진다
        const arr = w.enemies;
        for (let i = 0; i < arr.length; i++) if (!arr[i].dead && arr[i] !== e) killEnemy(w, arr[i], slot, src);
      }
    }
    return;
  }

  const phases = run.def.phases;
  if (b.phase < phases.length - 1 && e.hp <= run.hpFloor + 1e-6 && run.mode !== M_ENTER) {
    run.script = null;
    enterPhase(w, e, b.phase + 1, false);
    return;
  }
  const cds = run.cds;
  for (let k = 0; k < cds.length; k++) if (cds[k] > 0) cds[k] -= DT;
  if (held) {
    if (!e.crowing) setAnim(e, 'stun');
    return;
  }
  if (e.hasAim && !e.airborne && run.mode !== M_PATTERN) e.facing = e.aimX >= e.x ? 1 : -1;

  switch (run.mode) {
    case M_ENTER:
      if (!stepScript(run)) {
        b.invuln = false;
        run.mode = M_REST;
        run.restT = 0.6;
        setAnim(e, 'idle');
      }
      break;
    case M_REST: {
      const ph = phases[b.phase];
      presetMove(w, e, ph.move, ph.speedMul ?? 1);
      setAnim(e, e.wantX !== 0 || e.wantY !== 0 ? 'walk' : 'idle');
      run.restT -= DT;
      if (run.restT <= 0) {
        const k = pickPattern(w, e);
        if (k < 0) {
          run.restT = 0.4;
          break;
        }
        run.current = k;
        run.script = ph.patterns[k].run(run.ctx);
        run.scriptWait = 0;
        run.mode = M_PATTERN;
      }
      break;
    }
    case M_PATTERN:
      if (!stepScript(run)) {
        const ph = phases[b.phase];
        const k = run.current;
        if (k >= 0 && k < ph.patterns.length) run.cds[k] = ph.patterns[k].cooldown ?? 0;
        run.last = k;
        run.current = -1;
        run.mode = M_REST;
        run.restT = w.rng.range(ph.rest[0], ph.rest[1]);
        e.airborne = false;
        setAnim(e, 'idle');
      }
      break;
  }
}

/** 우두머리의 체력이 다했다: 탄과 장판을 걷고 쓰러지는 연출을 시작한다 */
export function beginBossDeath(w: World, e: SimEnemy, slot: number, src: SourceRef): void {
  const run = e.bossRun!;
  if (run.dying) return;
  const b = e.boss!;
  run.dying = true;
  run.mode = M_DEATH;
  run.deathSlot = slot;
  run.deathSrc = { kind: src.kind, id: src.id };
  b.invuln = true;
  e.hp = 0;
  e.airborne = false;
  if (e.crowing) endCrow(e);
  w.combat.dawn = 0;
  cancelPatterns(w, e);
  clearEnemyShots(w);
  clearEnemyZones(w);
  const custom = run.def.death;
  if (custom !== undefined) {
    run.script = custom(run.ctx);
  } else {
    setAnim(e, 'stun');
    w.emitShared('bossDeath', e.x, e.y, undefined, run.def.look.size / 30, undefined, e.id, undefined, run.def.id);
    run.script = pause(1.5);
  }
  run.scriptWait = 0;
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
      first = false;
      e.wantX = dx * opts.speed;
      e.wantY = dy * opts.speed;
      left -= opts.speed * DT;
      hit |= strike(w, e, e.x, e.y, width / 2 + 4, opts.damage, null, hit, (w.tick & 3) === 0);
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
    createEnemyZone(w, null, { x: tx, y: ty, shape: { kind: 'circle', r: opts.radius }, visual: 'telegraph', delay: airtime, duration: 0, damage: 0 }, true);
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
   */
  *crow(opts: { charge: number; damage: number; radius?: number; cut?: number }): Generator<number, boolean, void> {
    const e = this.boss;
    const w = this.world;
    const run = e.bossRun!;
    const cut = (opts.cut ?? DEFAULT_CUT) * e.maxHp;
    run.crowDamage = 0;
    beginCrow(w, e, opts.charge, opts.radius ?? DEFAULT_CROW_RADIUS, opts.damage, 0.3);
    for (;;) {
      if (run.crowDamage >= cut) {
        endCrow(e);
        w.combat.dawn = 0;
        w.emitShared('crowCut', e.x, e.y, undefined, undefined, undefined, e.id);
        w.hooks.counter('crowCuts', 1);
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

  summonFlock(members: Array<{ enemy: string; count: number }>, around?: { x: number; y: number; r: number }): void {
    const e = this.boss;
    const at = around ?? { x: e.x, y: e.y, r: e.radius + 120 };
    const a = this.world.rng.angle();
    const d = around ? this.world.rng.range(0, at.r) : at.r;
    spawnFlock(this.world, members, at.x + Math.cos(a) * d, at.y + Math.sin(a) * d, false);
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
