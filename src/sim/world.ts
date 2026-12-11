/**
 * 싸움 한 판의 세계. 틱(1/60초)마다 step() 한 번.
 *
 *  판 진행 층이 쓰는 것: addPlayer · beginCombat · step · paused · levelUp · dropPickup · hooks
 *  렌더러가 읽는 것: WorldView (players, enemies, projectiles, zones, pickups, allies, props, combat, fx)
 *  함께하기(net)가 쓰는 것: outbox 와 아래쪽 "다른 기기에서 온 일" 메서드들
 *
 * 권한: isHost 인 기기만 닭·줍는 것·목표를 굴린다. 손님 기기는 제 밤손님과 제 탄만 굴리고 나머지는 받아 적는다.
 */
import { Rng } from '@/core/rng';
import type { InputFrame } from '@/input/types';
import { Allies, Bosses, Enemies, Affixes } from './registry';
import { DT } from './types';
import type {
  Arena,
  CombatSpec,
  CombatState,
  Enemy,
  FxEvent,
  HitEvent,
  HitFrom,
  HitSpec,
  KillEvent,
  PickupKind,
  Player,
  RunMods,
  Team,
  VolleySpec,
  WorldView,
} from './types';
import type { Color } from '@/render/look';
import { SB_CHILL, SB_SLOW, STATUS_IDS } from './internal';
import type { Flock, SimAlly, SimEnemy, SimPickup, SimPlayer, SimProjectile, SimProp, SimZone } from './internal';
import { allyRigData, NetOutbox } from './net';
import type {
  NetAllyData,
  NetAllySpawn,
  NetAllyState,
  NetEnemyDeath,
  NetEnemySpawn,
  NetEnemyState,
  NetFlockEvent,
  NetHit,
  NetPickup,
  NetPlayerState,
  NetShot,
  NetStatus,
  NetStrike,
  NetZone,
} from './net';
import { EnemyGrid } from './grid';
import { blockedAt, buildArena, playerStart, PropGrid } from './arena';
import { EnemyCtxImpl } from './ctx';
import type { PlayerCtxImpl } from './ctx';
import { clearBuffs, dispatch, enterNode } from './build';
import { calm, damageEnemy, drainKills, notifyKill, STATUS_BIT, strikePlayers } from './damage';
import type { PendingKill } from './damage';
import { enemyDefOf, syncBossLook } from './boss';
import { eggDefOf, makeEnemy, sweepEnemies, touchPlayers, updateEnemies, updateReplicaEnemies } from './enemies';
import { updateFlocks } from './flocks';
import { actHpMul } from './run/scaling';
import { updatePatterns } from './patterns';
import type { PatternRun } from './patterns';
import { clearEnemyShots, hitProp, markMuzzle, spawnProjectile, sweepProjectiles, updateProjectiles } from './projectiles';
import { Projectiles } from './registry';
import { createReplicaZone, sweepZones, updateZones, zoneById } from './zones';
import { applyPickup, creditPickup, pullAllPickups, spawnPickup, sweepPickups, updatePickups } from './pickups';
import { sweepAllies, updateAllies } from './allies';
import { createPlayer, resetForCombat, updatePlayers } from './players';
import type { PlayerInit } from './players';
import { beginDirector, dawnBreaks, updateDirector } from './director';
import type { DirectorState } from './director';
import { baseRunMods } from './mods';

/** 판 진행 층이 듣는 곳 */
export interface WorldHooks {
  /** 팀이 낟알을 얻었다 (주운 밤손님의 xpGain 이 이미 곱해져 있다) */
  xp(amount: number): void;
  /** 엽전이 들어오거나 나갔다. player.coins 에는 이미 반영되어 있다 — 알림일 뿐이다 */
  coins(slot: number, amount: number): void;
  /** 밤손님이 닭을 잡았다 */
  kill(ev: KillEvent, slot: number): void;
  /** 통계 카운터. 이름이 'max:' 로 시작하면 "지금까지의 최댓값"으로 다룬다 */
  counter(key: string, n: number): void;
  /** 길목 목표를 이루고 정리까지 끝났다 */
  cleared(): void;
  playerDowned(slot: number): void;
  /** 모두 쓰러졌다. killedBy = 마지막으로 때린 닭(또는 우두머리)의 정의 id */
  wiped(killedBy: string | null): void;
  /** 보따리·황금알·깃털을 주웠다 */
  pickup(slot: number, kind: PickupKind, value: number): void;
}

const NO_HOOKS: WorldHooks = {
  xp() {},
  coins() {},
  kill() {},
  counter() {},
  cleared() {},
  playerDowned() {},
  wiped() {},
  pickup() {},
};

/** 손님 기기: touchOff 알림을 받은 닭이 몸통 박치기를 쉬는 시간 (방장은 4틱마다 알린다) */
const TOUCH_OFF_HOLD = 6 * DT;

/** 휴전 동안의 찾기용 격자: 비어 있다(쓰러지는 우두머리 · 곁닭 · 남은 닭 모두에 탄 · 범위 · 아군의 몸이 닿지 않는다) */
const NO_TARGETS: readonly SimEnemy[] = [];
/** 휴전 동안 내지 않은 연출 자리 (쌓지도 보내지도 않는다) */
const MUTED_FX: FxEvent = Object.freeze({ kind: 'text', x: 0, y: 0 });

/** 연출이 소비되지 않고 쌓일 때(머리 없는 실행)의 안전 한도 */
const FX_CAP = 4096;
const FIRST_ID = 16;

export class World implements WorldView {
  readonly seed: number;
  readonly isHost: boolean;
  time = 0;
  tick = 0;
  /** true 인 동안 step() 은 아무것도 하지 않는다 (단계 올림 고르기 등) */
  paused = false;
  /** 엔진이 직접 띄우는 짧은 글의 말 */
  lang: 'ko' | 'en' = 'ko';

  readonly arena: Arena = { biomeId: '', w: 1600, h: 1100, seed: 0, ground: '' };
  readonly players: SimPlayer[] = [];
  readonly bySlot: Array<SimPlayer | undefined> = [];
  readonly enemies: SimEnemy[] = [];
  readonly enemyById = new Map<number, SimEnemy>();
  readonly projectiles: SimProjectile[] = [];
  readonly projPool: SimProjectile[] = [];
  readonly zones: SimZone[] = [];
  readonly pickups: SimPickup[] = [];
  readonly pickupPool: SimPickup[] = [];
  readonly allies: SimAlly[] = [];
  /** 체력이 있어 탄을 막아 주는 아군 / 닭의 눈길을 끄는 아군 */
  readonly blockers: SimAlly[] = [];
  readonly taunts: SimAlly[] = [];
  readonly props: SimProp[] = [];
  readonly propGrid = new PropGrid();
  readonly combat: CombatState = {
    objective: 'purge',
    progress: 0,
    count: 0,
    goal: 0,
    time: 0,
    cleared: false,
    dawn: 0,
    bossId: -1,
    flocks: 0,
  };
  readonly fx: FxEvent[] = [];
  readonly hooks: WorldHooks;
  readonly outbox = new NetOutbox();
  readonly grid = new EnemyGrid();
  readonly ectx: EnemyCtxImpl;

  /** 방장의 난수 (닭·떨어뜨리기·연출가). 싸움마다 주문서의 씨앗으로 다시 심는다 */
  rng: Rng;
  mods: RunMods = baseRunMods();
  spec: CombatSpec | null = null;
  director: DirectorState | null = null;
  /** 닭이 주는 피해 배율 = spec.damageMul × mods.enemyDamage */
  threat = 1;
  hpMul = 1;
  /** 고정 수치가 기준으로 삼는 체력 배율 (CombatSpec.baseHpMul) */
  baseHpMul = 1;
  /** 닭의 걸음 배율 = spec.speedMul × mods.enemySpeed */
  speedMul = 1;
  /** 거짓 새벽에 닭이 내달리는 배율 */
  rushMul = 1;
  act = 1;
  depth = 0;
  inCombat = false;

  /** 한도. 넘으면 닭은 더 나오지 않고, 탄은 가장 오래된 닭의 탄부터 사라진다 */
  maxEnemies = 420;
  maxProjectiles = 1600;
  liveEnemies = 0;
  liveProjectiles = 0;
  /** 겨눌 수 있는 닭의 수 (등장 중·달아나는 중 제외). 재주가 나갈지 정한다 */
  targets = 0;
  xpAlive = 0;
  /** 부서지는 소품이 남아 있는 수 */
  breakables = 0;
  flocks: Flock[] = [];
  nextFlockId = 1;
  patterns: PatternRun[] = [];

  // 재사용 버퍼 (할당 없이 돌기 위한 것들)
  hookDepth = 0;
  hitDepth = 0;
  /** 마지막으로 끝난 playerHit 가 닭을 쓰러뜨렸는가 (PlayerCtx.hit 의 돌려주는 값) */
  lastHitKilled = false;
  readonly hitSpecs: HitSpec[] = [];
  readonly hitEvents: HitEvent[] = [];
  /** 타격 깊이(hitDepth)마다 하나씩: 굴려서 걸리기로 한 상태이상 목록 */
  readonly statusScratch: NetStatus[][] = [];
  /** 막기(guard)에 넘기는 "온 자리". 막기는 읽기만 하는 순수 함수라 하나를 다시 쓴다 */
  readonly fromScratch: HitFrom = { x: 0, y: 0, dir: 0 };
  /**
   * 이 싸움에서 우두머리가 울음을 끝까지 운 횟수 (BossRun.crowsDone 의 합). 다음 싸움을 열 때(beginCombat) 0 으로 돌아간다 —
   * 싸움을 닫은 뒤(endCombat)에도 남아 있어, 판 진행 층이 우두머리 싸움을 마치고 지도로 갈 때 읽을 수 있다.
   */
  bossCrowsDone = 0;
  /**
   * 우두머리가 쓰러지는 연출 동안 true: 밤손님은 다치지 않고, 남은 닭은 굳는다.
   * 이긴 싸움을 연출이 도는 1.5초 사이에 지는 일이 없게 한다.
   */
  truce = false;
  /**
   * 낟알을 붙잡아 두는 끝(world.time). 이 싸움의 우두머리가 쓰러지는 동안(몸이 걷히기 전)과 걷힌 뒤 이 때까지(이겨서 닫히는 중이면
   * 닫힐 때까지) 들어온 낟알은 판 진행 층에 넘기지 않고 모아 두었다가 한꺼번에 넘긴다: 쓰러지는 연출 위로 단계 올림이 튀어나오지 않는다
   * (손님은 방장의 단계를 따른다)
   */
  xpHoldUntil = -1;
  private heldXp = 0;
  readonly arcScratch: SimEnemy[] = [];
  readonly projScratch: SimEnemy[] = [];
  readonly sepScratch: SimEnemy[] = [];
  readonly killQueue: PendingKill[] = [];
  drainingKills = false;

  /** 판 진행 층의 낟알 훅 (붙잡지 않고 바로 넘긴다) */
  private readonly passXp: (amount: number) => void;
  private nextId = FIRST_ID;
  private readonly lists: SimEnemy[][] = [];
  private listDepth = 0;
  private readonly shots: VolleySpec[] = [];
  private shotDepth = 0;
  private wipedSent = false;
  /** [손님] 방장이 닭의 탄 · 장판을 걷었다(우두머리 쓰러짐, 싸움 닫힘). 다음 틱 머리에 이 기기의 복제본도 걷는다 */
  private guestSweep = false;
  /** [손님] 제 수명대로 꺼지는 닭의 장판의 복제본 (NetZone.outlive) */
  private readonly outliveReplicas = new WeakSet<SimZone>();

  constructor(opts: { seed: number; isHost: boolean; hooks?: Partial<WorldHooks> }) {
    this.seed = opts.seed >>> 0;
    this.isHost = opts.isHost;
    const hooks = { ...NO_HOOKS, ...opts.hooks };
    const passXp = hooks.xp;
    hooks.xp = (n) => {
      if (this.holdingXp()) this.heldXp += n;
      else passXp(n);
    };
    this.passXp = passXp;
    this.hooks = hooks;
    this.rng = new Rng(this.seed);
    this.ectx = new EnemyCtxImpl(this);
  }

  // ── 판 진행 층이 부르는 것 ────────────────────────────────────────────────

  /** 밤손님을 더한다. 구성(연장·재주·패)은 싸움이 바뀌어도 그대로 남는다 */
  addPlayer(init: PlayerInit): Player {
    if (this.bySlot[init.slot]) throw new Error(`[world] 자리 ${init.slot} 에는 이미 밤손님이 있다`);
    const p = createPlayer(this, init);
    this.players.push(p);
    this.players.sort((a, b) => a.slot - b.slot);
    this.bySlot[init.slot] = p;
    return p;
  }

  removePlayer(slot: number): void {
    const i = this.players.findIndex((p) => p.slot === slot);
    if (i < 0) return;
    this.players.splice(i, 1);
    this.bySlot[slot] = undefined;
  }

  /**
   * 싸움을 시작한다: 싸움터와 소품을 짓고, 지난 싸움의 닭·탄·장판·줍는 것을 치우고, 밤손님을 세운다.
   * 같은 주문서와 같은 구성이면 같은 싸움이 나온다(시간·번호·난수를 여기서 다시 센다).
   */
  beginCombat(spec: CombatSpec): void {
    this.spec = spec;
    this.mods = spec.mods;
    this.threat = spec.damageMul * spec.mods.enemyDamage;
    this.hpMul = spec.hpMul;
    this.baseHpMul = spec.baseHpMul ?? actHpMul(spec.act);
    this.speedMul = spec.speedMul * spec.mods.enemySpeed;
    this.rushMul = 1;
    this.act = spec.act;
    this.depth = spec.depth ?? (spec.act - 1) * 8 + spec.nodeIndex;
    this.time = 0;
    this.tick = 0;
    this.paused = false;
    this.wipedSent = false;
    this.guestSweep = false;
    this.bossCrowsDone = 0;
    this.clearEntities();
    this.rng = new Rng(spec.seed >>> 0);
    this.nextId = FIRST_ID;
    buildArena(this, spec, this.rng.fork('arena'));
    this.grid.resize(this.arena.w, this.arena.h);
    this.grid.rebuild(this.enemies);
    let breakables = 0;
    for (const p of this.props) if (p.destructible) breakables++;
    this.breakables = breakables;
    if (!this.isHost) {
      // 손님이 만드는 번호(제 탄·장판)가 방장이 매긴 번호와 겹치지 않게 멀리 띄운다
      const lp = this.players.find((p) => p.local);
      this.nextId = 1_000_000 * (1 + (lp ? lp.slot : 0));
    }
    this.inCombat = true;
    const n = this.players.length;
    for (let i = 0; i < n; i++) {
      const p = this.players[i];
      p.stats.setMods('run', spec.mods.playerMods);
      const at = playerStart(this.arena, spec.kind, i, n);
      resetForCombat(this, p, at.x, at.y, spec.seed >>> 0);
    }
    beginDirector(this, spec);
    for (const p of this.players) if (p.local) enterNode(this, p);
  }

  /** 싸움터를 비운다 (판이 끝났거나 싸움 밖으로 나갈 때) */
  endCombat(): void {
    this.inCombat = false;
    this.clearEntities();
    // 잠깐 드는 보정은 싸움 밖으로 따라 나오지 않는다 (판 진행 층이 구성을 다시 세우기 전에 걷는다)
    for (const p of this.players) clearBuffs(p);
  }

  /**
   * 한 틱(DT) 전진. inputs 의 번호는 자리(slot)이고, 이 기기가 움직이지 않는 자리는 null.
   */
  step(inputs: ReadonlyArray<InputFrame | null | undefined>): void {
    if (this.paused) return;
    this.tick++;
    this.time = this.tick * DT;
    const host = this.isHost;
    this.rebuildGrid();
    updatePlayers(this, inputs);
    updateAllies(this);
    if (!host && this.guestSweep) {
      // 편지 하나에 "쓰러지기 직전에 뿌린 탄"과 "쓰러짐"이 함께 올 수 있어, 받은 그 자리가 아니라 다음 틱 머리에 걷는다
      this.guestSweep = false;
      clearEnemyShots(this);
      this.sweepReplicaZones();
    }
    if (host) {
      updateEnemies(this);
      updatePatterns(this);
      // 닭이 움직였으니 탄·장판 판정 전에 다시 채운다
      this.rebuildGrid();
    } else {
      updateReplicaEnemies(this);
    }
    updateProjectiles(this);
    updateZones(this);
    touchPlayers(this);
    updatePickups(this);
    if (host) {
      this.combat.flocks = updateFlocks(this);
      updateDirector(this);
    } else if (this.combat.cleared) {
      // 싸움이 닫혔다: 방장이 남은 것을 가장 가까운 밤손님에게 보내는 것을 이 기기에서도 같은 길로 날려 보인다
      pullAllPickups(this);
    }
    drainKills(this);
    sweepEnemies(this);
    sweepProjectiles(this);
    if (this.outbox.enabled) this.reportZoneEnds();
    sweepZones(this);
    sweepPickups(this);
    sweepAllies(this);
    const props = this.props;
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (p.shake > 0) p.shake = p.shake > 0.1 ? p.shake * 0.82 : 0;
    }
    if (this.heldXp > 0 && !this.holdingXp()) this.releaseXp();
    this.checkWipe();
  }

  /** 찾기용 격자를 다시 채운다. 휴전 동안은 비운다(겨눌 것도 맞을 것도 없다) */
  private rebuildGrid(): void {
    this.grid.rebuild(this.truce ? NO_TARGETS : this.enemies);
  }

  /**
   * 낟알을 붙잡아 둘 때인가: 이 싸움의 우두머리가 쓰러지는 중이거나, 몸이 걷힌 뒤 xpHoldUntil 전이거나,
   * 이겨서 닫히는 중(남은 낟알이 날아오는 정리 시간)이다. 정리 시간 동안 단계가 오르면 고르기를 닫은 뒤 싸움이 잠깐 다시 돌고
   * 남은 낟알로 또 오른다: 다 모아서 싸움이 닫히는 틱에 한꺼번에 넘긴다(손님은 판을 접을 때)
   */
  private holdingXp(): boolean {
    if (!this.truce) return false;
    const b = this.enemyById.get(this.combat.bossId);
    if (b !== undefined && !b.dead) return true;
    if (this.combat.cleared && this.inCombat) return true;
    return this.time < this.xpHoldUntil - 1e-9;
  }

  /** 붙잡아 둔 낟알을 판 진행 층에 넘긴다 */
  private releaseXp(): void {
    const n = this.heldXp;
    this.heldXp = 0;
    this.passXp(n);
  }

  /** 팀의 단계가 올랐다. 이 기기의 밤손님에게 onLevelUp 훅이 돈다 */
  levelUp(level: number): void {
    for (const p of this.players) {
      p.level = level;
      if (!p.local) continue;
      this.emit('levelUp', p.x, p.y, level, undefined, undefined, p.slot);
      dispatch(this, p, 'onLevelUp');
    }
  }

  /** 줍는 것을 하나 떨어뜨린다 (방장). 사건·보상이 싸움터에 물건을 놓을 때 */
  dropPickup(kind: PickupKind, x: number, y: number, value = 1): void {
    if (this.isHost) spawnPickup(this, kind, x, y, value);
  }

  // ── WorldView ─────────────────────────────────────────────────────────────

  localPlayer(): Player {
    const ps = this.players;
    for (let i = 0; i < ps.length; i++) if (ps[i].local) return ps[i];
    if (ps.length === 0) throw new Error('[world] 밤손님이 아직 없다');
    return ps[0];
  }

  getEnemy(id: number): Enemy | null {
    return this.enemyById.get(id) ?? null;
  }

  getPlayer(slot: number): Player | null {
    return this.bySlot[slot] ?? null;
  }

  /** 원 안의, 겨눌 수 있는 닭 (등장 중·달아나는 중·쓰러지는 중 제외). out 을 주면 비우고 다시 쓴다 */
  enemiesInCircle(x: number, y: number, r: number, out: Enemy[] = []): Enemy[] {
    const list = out as SimEnemy[];
    const n = this.grid.query(x, y, r, list);
    let k = 0;
    for (let i = 0; i < n; i++) {
      const e = list[i];
      if (e.spawnT > 0 || e.fleeT > 0 || calm(this, e)) continue;
      list[k++] = e;
    }
    list.length = k;
    return list;
  }

  /** 가장 가까운, 겨눌 수 있는 닭 (등장 중·달아나는 중·쓰러지는 중 제외). 거리는 중심끼리 잰다 */
  nearestEnemy(x: number, y: number, maxDist = Infinity, filter?: (e: Enemy) => boolean): Enemy | null {
    if (this.truce) return null;
    let best: SimEnemy | null = null;
    let bd = maxDist === Infinity ? Infinity : maxDist * maxDist;
    if (maxDist <= 360) {
      const list = this.acquireList();
      const n = this.grid.query(x, y, maxDist, list);
      for (let i = 0; i < n; i++) {
        const e = list[i];
        if (e.spawnT > 0 || e.fleeT > 0 || calm(this, e)) continue;
        const d = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y);
        if (d < bd && (filter === undefined || filter(e))) {
          bd = d;
          best = e;
        }
      }
      this.releaseList();
      return best;
    }
    const arr = this.enemies;
    for (let i = 0; i < arr.length; i++) {
      const e = arr[i];
      if (e.dead || e.spawnT > 0 || e.fleeT > 0 || calm(this, e)) continue;
      const d = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y);
      if (d < bd && (filter === undefined || filter(e))) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  blocked(x: number, y: number, r: number): boolean {
    return blockedAt(this, x, y, r);
  }

  // ── 엔진 안에서 쓰는 것 ───────────────────────────────────────────────────

  newId(): number {
    return this.nextId++;
  }

  /** 연출 하나를 쌓는다 (이 기기에서만 보인다) */
  emit(kind: string, x: number, y: number, n?: number, s?: number, a?: number, id?: number, c?: Color, str?: string): FxEvent {
    // 우두머리가 쓰러지는 동안에는 머리 위의 말(재주의 외침 · 족보 이름 · 셈)을 내지 않는다: 던져 둔 윷이 늦게 떨어져도 "모."가 뜨지 않는다
    if (this.truce && kind === 'text') return MUTED_FX;
    const fx = this.fx;
    if (fx.length >= FX_CAP) fx.splice(0, FX_CAP >> 1);
    const ev: FxEvent = { kind, x, y, a, s, n, c, str, id };
    fx.push(ev);
    return ev;
  }

  /** 연출 하나를 쌓고, 함께하기라면 다른 기기에도 보낸다 (방장이 일으킨 일) */
  emitShared(kind: string, x: number, y: number, n?: number, s?: number, a?: number, id?: number, c?: Color, str?: string): void {
    const ev = this.emit(kind, x, y, n, s, a, id, c, str);
    if (this.outbox.enabled && ev !== MUTED_FX) this.outbox.fx.push(ev);
  }

  /** 닭 목록용 임시 배열을 빌린다. 쓰고 나면 반드시 releaseList (겹쳐 빌릴 수 있다) */
  acquireList(): SimEnemy[] {
    let l = this.lists[this.listDepth];
    if (l === undefined) l = this.lists[this.listDepth] = [];
    this.listDepth++;
    return l;
  }

  releaseList(): void {
    this.listDepth--;
  }

  /** 발사 주문서용 임시 객체를 빌린다 (훅 안에서 또 쏠 수 있어 겹쳐 쌓는다) */
  pushShot(): VolleySpec {
    let s = this.shots[this.shotDepth];
    if (s === undefined) s = this.shots[this.shotDepth] = { proj: '', angle: 0, speed: 0, damage: 0 };
    this.shotDepth++;
    return s;
  }

  popShot(): void {
    this.shotDepth--;
  }

  /** 닭이 노리는 밤손님. 없으면 가장 가까운 산 밤손님 */
  targetOf(e: SimEnemy): SimPlayer | null {
    const t = e.targetId >= 0 ? this.bySlot[e.targetId] : undefined;
    if (t && t.alive && !t.downed) return t;
    let best: SimPlayer | null = null;
    let bd = Infinity;
    const ps = this.players;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (!p.alive || p.downed) continue;
      const d = (p.x - e.x) * (p.x - e.x) + (p.y - e.y) * (p.y - e.y);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  /** 닭의 지금 걸음 속도: 기본 × 울음 북돋움 × 둔화·서리 × 거짓 새벽 */
  speedOf(e: SimEnemy): number {
    let m = e.buffMul * this.rushMul;
    const bits = e.afflicted;
    if ((bits & (SB_SLOW | SB_CHILL)) !== 0) {
      if ((bits & SB_SLOW) !== 0) m *= 1 - e.statuses.slow!.power;
      if ((bits & SB_CHILL) !== 0) m *= 1 - 0.5 * Math.min(1, e.statuses.chill!.power);
    }
    return e.baseSpeed * m;
  }

  /** 닭을 잡지 않고 울음만 끊었다 (우두머리). 끊은 밤손님의 onCrowCut 훅이 돈다 */
  reportCrowCut(slot: number, x: number, y: number): void {
    const p = slot >= 0 ? this.bySlot[slot] : undefined;
    if (p && p.local) dispatch(this, p, 'onCrowCut', x, y);
    if (this.outbox.enabled) this.outbox.flockEvents.push({ type: 'crowCut', slot, x, y });
  }

  private clearEntities(): void {
    for (const e of this.enemies) e.dead = true;
    sweepEnemies(this);
    this.enemyById.clear();
    for (const p of this.projectiles) p.dead = true;
    sweepProjectiles(this);
    this.liveProjectiles = 0;
    this.zones.length = 0;
    for (const p of this.pickups) p.dead = true;
    sweepPickups(this);
    this.xpAlive = 0;
    this.allies.length = 0;
    this.blockers.length = 0;
    this.taunts.length = 0;
    this.flocks.length = 0;
    this.nextFlockId = 1;
    this.patterns.length = 0;
    this.killQueue.length = 0;
    this.drainingKills = false;
    this.hookDepth = 0;
    this.hitDepth = 0;
    this.listDepth = 0;
    this.shotDepth = 0;
    this.liveEnemies = 0;
    this.targets = 0;
    this.director = null;
    // 붙잡아 둔 낟알은 버리지 않는다 (쓰러지는 연출 도중에 싸움을 접었을 때)
    if (this.heldXp > 0) this.releaseXp();
    this.xpHoldUntil = -1;
    this.truce = false;
    this.combat.bossId = -1;
    this.combat.dawn = 0;
  }

  private checkWipe(): void {
    // 모두 쓰러졌는지는 방장이 본다: 손님 기기의 남의 밤손님은 조금 늦은 모습이라, 손님이 먼저 판을 접으면 어긋난다
    if (this.wipedSent || !this.inCombat || !this.isHost) return;
    const ps = this.players;
    if (ps.length === 0) return;
    for (let i = 0; i < ps.length; i++) if (ps[i].alive && !ps[i].downed) return;
    this.wipedSent = true;
    let killedBy: string | null = null;
    for (const p of ps) {
      p.alive = false;
      if (p.lastAttacker !== null && (p.local || killedBy === null)) killedBy = p.lastAttacker;
    }
    if (this.director !== null) this.director.done = true;
    this.inCombat = false;
    this.hooks.wiped(killedBy);
  }

  // ── 다른 기기에서 온 일 (net 이 부른다) ───────────────────────────────────

  /** [방장] 손님이 판정한 타격을 마저 처리한다: 저항 → 적용 → 상태이상 → 넉백 → 쓰러짐. 처치는 그 자리의 몫 */
  applyRemoteHits(hits: readonly NetHit[]): void {
    if (!this.isHost) return;
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      const e = this.enemyById.get(h.enemyId);
      if (e === undefined) {
        // 닭이 아니면 부서지는 소품일 수 있다
        const prop = this.props.find((p) => p.id === h.enemyId);
        if (prop) hitProp(this, prop, h.damage, h.slot);
        continue;
      }
      const x = e.x;
      const y = e.y;
      const st = h.statuses;
      const got = damageEnemy(this, e, h.damage, h.slot, h.source, h.element, h.crit, h.kx, h.ky, st, st !== null ? st.length : 0, true, h.from ?? null);
      if (got > 0) this.emit(h.crit ? 'crit' : 'hit', x, y, got, 0.6, Math.atan2(h.ky, h.kx), e.id);
    }
    drainKills(this);
  }

  /** 다른 기기의 밤손님이 맞아서 사라진 닭의 탄을 치운다 */
  applyEatenBullets(ids: readonly number[]): void {
    if (ids.length === 0) return;
    const arr = this.projectiles;
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      if (!p.dead && p.team === 1 && ids.indexOf(p.id) >= 0) {
        p.dead = true;
        this.liveProjectiles--;
      }
    }
  }

  /** [방장] 손님이 주운 것을 장부에 올린다. 이미 누가 주웠으면 무시한다 */
  applyPickupTakes(slot: number, ids: readonly number[]): void {
    if (!this.isHost || ids.length === 0) return;
    const pl = this.bySlot[slot];
    const xpGain = pl ? pl.stats.get('xpGain') : 1;
    const coinGain = pl ? pl.stats.get('coinGain') : 1;
    const arr = this.pickups;
    for (let i = 0; i < arr.length; i++) {
      const pk = arr[i];
      if (pk.dead || ids.indexOf(pk.id) < 0) continue;
      pk.dead = true;
      if (pk.kind === 'xp') this.xpAlive--;
      creditPickup(this, slot, pk.kind, pk.value, xpGain, coinGain);
      if (this.outbox.enabled) this.outbox.pickupGone.push({ id: pk.id, slot });
    }
  }

  /** [손님] 방장이 내보낸 닭의 복제본을 세운다. 판단과 이동은 하지 않는다 — 위치는 applyEnemyState 로 온다 */
  spawnReplicaEnemy(n: NetEnemySpawn): Enemy | null {
    if (this.enemyById.has(n.id)) return this.enemyById.get(n.id)!;
    let e: SimEnemy;
    if (n.boss) {
      const b = Bosses.find(n.defId);
      if (b === undefined) return null;
      e = makeEnemy(this, enemyDefOf(b), n.x, n.y, n.maxHp, n.spawnT, false);
      e.boss = {
        defId: b.id,
        phase: 0,
        phaseT: 0,
        invuln: false,
        bark: null,
        barkT: 0,
        introT: 0,
        thresholds: b.phases.slice(0, -1).map((p) => p.until),
      };
      this.combat.bossId = n.id;
    } else {
      const def = Enemies.find(n.defId);
      if (def === undefined) return null;
      e = makeEnemy(this, n.egg !== undefined ? eggDefOf(def) : def, n.x, n.y, n.maxHp, n.spawnT, n.elite);
      if (n.egg !== undefined) e.hatchId = n.egg;
    }
    this.enemyById.delete(e.id);
    e.id = n.id;
    this.enemyById.set(e.id, e);
    e.auth = false;
    e.flockId = n.flockId;
    e.rank = n.rank;
    e.leader = n.leader;
    e.scale = n.scale;
    e.radius = e.def.radius * n.scale;
    for (const id of n.affixes) {
      const a = Affixes.find(id);
      if (a) {
        e.affixes.push(id);
        e.affixDefs.push(a);
      }
    }
    return e;
  }

  /**
   * [방장] 살아 있는 닭 전부의 스냅숏을 뜬다. out 에 든 객체를 다시 쓰므로 틱마다 불러도 쌓이지 않는다
   * (보내기 전에 직렬화할 것 — 다음 호출이 같은 객체를 덮어쓴다).
   */
  snapshotEnemies(out: NetEnemyState[] = []): NetEnemyState[] {
    const arr = this.enemies;
    let k = 0;
    for (let i = 0; i < arr.length; i++) {
      const e = arr[i];
      if (e.dead) continue;
      let s = out[k];
      if (s === undefined) s = out[k] = { id: 0, x: 0, y: 0, hp: 0, anim: 'idle', facing: 1, crow: 0, afflicted: 0, boss: null };
      s.id = e.id;
      s.x = e.x;
      s.y = e.y;
      s.hp = e.hp;
      s.anim = e.anim;
      s.facing = e.facing;
      s.crow = e.crow;
      s.afflicted = e.afflicted;
      if (e.lockImmune > 0) s.lock = e.lockImmune;
      else if (s.lock !== undefined) delete s.lock;
      const hk = e.def.headNumber;
      const hv = hk !== undefined ? e.data[hk] : undefined;
      if (typeof hv === 'number') s.head = hv;
      else if (s.head !== undefined) delete s.head;
      s.leader = e.leader;
      if (e.airborne) s.air = true;
      else if (s.air !== undefined) delete s.air;
      if (e.fleeT > 0) s.flee = true;
      else if (s.flee !== undefined) delete s.flee;
      const b = e.boss;
      if (b === null) {
        s.boss = null;
      } else {
        const nb = s.boss ?? (s.boss = { phase: 0, invuln: false, introT: 0, bark: null, barkT: 0 });
        nb.phase = b.phase;
        nb.invuln = b.invuln;
        nb.introT = b.introT;
        nb.bark = b.bark;
        nb.barkT = b.barkT;
      }
      k++;
    }
    out.length = k;
    return out;
  }

  /** [손님] 닭 하나의 스냅숏을 받아 적는다 (보간은 net 쪽 몫) */
  applyEnemyState(s: NetEnemyState): void {
    const e = this.enemyById.get(s.id);
    if (e === undefined) return;
    // 우두머리가 이번 상태로 쓰러지기 시작하는가 (손님의 미리 깎기는 체력을 1 아래로 내리지 않는다)
    const wasDown = e.hp <= 0;
    e.px = e.x;
    e.py = e.y;
    e.x = s.x;
    e.y = s.y;
    e.hp = s.hp;
    if (e.anim !== s.anim) {
      e.anim = s.anim;
      e.animT = 0;
    }
    e.facing = s.facing;
    e.crow = s.crow;
    e.crowing = s.crow > 0;
    e.lockImmune = s.lock ?? 0;
    if (s.leader !== undefined) e.leader = s.leader;
    e.airborne = s.air === true;
    // 복제본의 fleeT 는 줄지 않는다: "달아나는 중" 표시로만 쓴다 (겨누기 · 몸통 박치기에서 빠진다)
    e.fleeT = s.flee === true ? Math.max(e.fleeT, 1) : 0;
    const hk = e.def.headNumber;
    if (hk !== undefined) {
      if (s.head !== undefined) e.data[hk] = s.head;
      else delete e.data[hk];
    }
    if (e.afflicted !== s.afflicted) {
      // 그리는 쪽은 statuses 를 읽는다: 비트에 맞춰 "걸려 있다 / 없다"만 맞춰 둔다.
      // 세기는 모르므로 0 이다: 이 기기의 미리 깎기(저주의 피해 배율 · 감전의 번개)가 방장이 실제로 깎는 것보다 크면
      // 우두머리 막대가 방장의 체력 아래에 머문다 (세기 1 이면 저주 걸린 닭에 피해가 곱절로 보였다)
      e.afflicted = s.afflicted;
      for (const id of STATUS_IDS) {
        const on = (s.afflicted & STATUS_BIT[id]) !== 0;
        const st = e.statuses[id];
        if (on) {
          if (st === undefined) e.statuses[id] = { t: 1, power: 0, stacks: 1, by: -1 };
          else if (st.t <= 0) {
            st.t = 1;
            st.power = 0;
          }
        } else if (st !== undefined) {
          st.t = 0;
        }
      }
    }
    const b = s.boss;
    if (b && e.boss !== null) {
      const mine = e.boss;
      if (mine.phase !== b.phase) mine.phaseT = 0;
      mine.phase = b.phase;
      mine.invuln = b.invuln;
      mine.introT = b.introT;
      mine.bark = b.bark;
      mine.barkT = b.barkT;
      // 이 싸움의 우두머리가 쓰러지는 중이면 손님 기기의 밤손님도 다치지 않는다 (방장의 truce 와 같은 뜻)
      if (!this.isHost && e.id === this.combat.bossId) this.truce = s.hp <= 0 && b.invuln && b.introT <= 0;
      // 방장은 우두머리가 쓰러질 때(beginBossDeath) 닭의 탄 · 장판을 걷는다. 손님은 그 소식을 따로 받지 않는다
      if (!this.isHost && !wasDown && s.hp <= 0 && b.invuln) this.guestSweep = true;
    }
    // 우두머리의 몸 그림(단계의 생김새 · 돌진 전조 · 쓰러지는 중): 방장은 우두머리 한 틱 끝에 맞춘다. 단계 · 동작 · 체력을 받은 뒤에 맞춘다
    if (e.boss !== null) syncBossLook(this, e);
  }

  /** [손님] 닭이 쓰러졌거나 사라졌다. 이 기기의 밤손님이 잡았다면 onKill 훅이 돈다 */
  removeEnemyById(id: number, death?: NetEnemyDeath): void {
    const e = this.enemyById.get(id);
    if (e !== undefined) {
      e.dead = true;
      e.hp = 0;
      this.enemyById.delete(id);
    }
    if (death && death.kill !== null && death.slot >= 0) {
      const p = this.bySlot[death.slot];
      if (p && p.local) notifyKill(this, p, death.kill, death.crowCut);
    }
  }

  /**
   * 다른 기기가 쏜 탄의 복제본. 밤손님의 탄(team 0)은 겉모습뿐이고,
   * 닭의 탄(team 1)은 이 기기의 밤손님과의 충돌을 본다.
   */
  spawnRemoteProjectile(n: NetShot, team: Team): void {
    const def = Projectiles.find(n.proj);
    if (def === undefined) return;
    const p = spawnProjectile(this, def, team, n.ownerId, false, n.x, n.y, n.angle, n.speed, n.life, n.damage, n.element);
    p.id = n.id;
    // 던진 탄: 한 발만의 체공 시간(EnemyShootSpec.airtime)이 life 에 실려 온다
    if (p.airtime > 0 && n.life > 0) {
      p.airtime = n.life;
      p.life = n.life;
    }
    p.size = n.size;
    p.radius = def.radius * n.size;
    p.pierce = n.pierce;
    p.bounce = n.bounce;
    p.seed = n.seed;
    p.tx = n.tx;
    p.ty = n.ty;
    p.status = n.status;
    for (let i = 0; i < n.args.length && i < 4; i++) p.args.push(n.args[i]);
    if (team === 0) {
      // 바싹 붙은 닭에 맞아 사라지는 것도 쏜 기기와 같게
      const o = this.bySlot[n.ownerId];
      if (o) markMuzzle(p, o.x, o.y);
    }
  }

  /** 다른 기기가 깐 장판의 복제본. 닭의 장판이면 이 기기의 밤손님을 때린다 */
  spawnRemoteZone(n: NetZone): void {
    const z = createReplicaZone(this, n);
    if (n.outlive === true && n.team === 1) this.outliveReplicas.add(z);
  }

  /**
   * [손님] 방장이 닭의 장판을 한꺼번에 걷은 때(우두머리 쓰러짐 · 싸움 닫힘): 방장의 clearEnemyZones 와 같게 걷는다.
   * 제 수명대로 꺼지는 장판(NetZone.outlive)은 이미 깔린 것만 남긴다: 그림은 그대로, 피해 · 둔화 · 밀기 · 당기기는 멎는다
   */
  private sweepReplicaZones(): void {
    for (const z of this.zones) {
      if (z.team !== 1 || z.dead) continue;
      if (!this.outliveReplicas.has(z) || z.duration <= 0 || z.age < z.delay) {
        z.dead = true;
        continue;
      }
      z.damage = 0;
      z.status = null;
      z.knockback = 0;
      z.pull = 0;
      z.slow = 0;
      z.envDamage = 0;
      z.sweep = false;
      z.follow = false;
      z.anchor = null;
    }
  }

  /**
   * 이 기기가 만든 장판 가운데 제 수명 전에 걷힌 것을 다른 기기에도 걷으라고 싣는다. endZone 을 거치지 않고 dead 가 된 것
   * (우두머리의 단계가 바뀌어 걷은 것, 닭의 순간이동 전조 …)도 받는 쪽에서는 그대로 깔려 손님을 때리기 때문이다.
   * 제 수명대로 꺼진 것은 받는 쪽도 같은 셈으로 꺼지므로 싣지 않는다
   */
  private reportZoneEnds(): void {
    const ends = this.outbox.zoneEnds;
    for (const z of this.zones) {
      if (!z.dead || !z.auth) continue;
      const natural = z.duration > 0 ? z.age >= z.delay + z.duration - 1e-6 : z.burst && z.linger <= 0;
      if (!natural && !ends.includes(z.id)) ends.push(z.id);
    }
  }

  /** 다른 기기가 일찍 걷은 장판(편지함의 zoneEnds)을 이 기기에서도 걷는다 */
  endZoneById(id: number): void {
    const z = zoneById(this, id);
    if (z !== null) z.dead = true;
  }

  /** [손님] 방장이 떨어뜨린 것 */
  spawnReplicaPickup(n: NetPickup): void {
    const p = spawnPickup(this, n.kind, n.x, n.y, n.value, 0);
    p.id = n.id;
  }

  /**
   * [손님] 방장이 이 기기의 밤손님 몫으로 장부에 올린 것(pickupGone 의 slot)을 제 판에도 올린다:
   * 엽전은 제 주머니로, 보따리 · 황금알 · 깃털은 제 판 진행 층으로. 낟알은 팀의 것이라 방장이 센다.
   * unseen: 이 기기가 줍기 전에 방장이 먼저 올렸다 (싸움이 닫혀 남은 것을 보낼 때). 주운 효과(연출 · 회복 · 엿 · 폭죽 · 훅)를 여기서 낸다
   */
  creditOwnPickup(slot: number, kind: PickupKind, value: number, unseen = false): void {
    if (this.isHost) return;
    const pl = this.bySlot[slot];
    if (!pl || !pl.local) return;
    const shown = kind === 'xp' ? value : creditPickup(this, slot, kind, value, pl.stats.get('xpGain'), pl.stats.get('coinGain'));
    if (unseen && pl.alive && !pl.downed) applyPickup(this, pl, kind, shown);
  }

  /** [손님] 누가 주워 간 것을 치운다. 이 기기의 밤손님이 주운 것이면 이미 치워져 있다. 아직 남아 있었으면 true */
  removePickupById(id: number): boolean {
    const arr = this.pickups;
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      if (p.id === id && !p.dead) {
        p.dead = true;
        if (p.kind === 'xp') this.xpAlive--;
        return true;
      }
    }
    return false;
  }

  /** [손님] 무리에 일어난 일: 승계, 끊긴 울음, 거짓 새벽 */
  applyFlockEvent(ev: NetFlockEvent): void {
    switch (ev.type) {
      case 'leaderDown':
        break;
      case 'promote': {
        const e = this.enemyById.get(ev.enemyId);
        if (e === undefined) break;
        e.leader = true;
        e.promotions++;
        e.maxHp = ev.maxHp;
        e.hp = ev.maxHp;
        e.scale = ev.scale;
        e.radius = e.def.radius * ev.scale;
        e.affixes.length = 0;
        e.affixDefs.length = 0;
        for (const id of ev.affixes) {
          const a = Affixes.find(id);
          if (a) {
            e.affixes.push(id);
            e.affixDefs.push(a);
          }
        }
        break;
      }
      case 'crowCut': {
        const p = ev.slot >= 0 ? this.bySlot[ev.slot] : undefined;
        if (p && p.local) dispatch(this, p, 'onCrowCut', ev.x, ev.y);
        break;
      }
      case 'dawn':
        dawnBreaks(this);
        break;
    }
  }

  /** [손님] 닭의 근접 판정(돌진·내려찍기·자폭)을 이 기기의 밤손님에게 적용한다 */
  applyEnemyStrikes(strikes: readonly NetStrike[]): void {
    for (let i = 0; i < strikes.length; i++) {
      const s = strikes[i];
      if (s.touchOff === true) {
        // 돌진·자폭 중인 닭: 판정은 이 strike 가 맡는다. 몸통 박치기는 다음 알림(4틱 뒤)까지 쉰다
        const e = this.enemyById.get(s.attackerId);
        if (e !== undefined && e.touchCd < TOUCH_OFF_HOLD) e.touchCd = TOUCH_OFF_HOLD;
        if (s.r <= 0) continue;
      }
      strikePlayers(this, s.x, s.y, s.r, s.damage, s.status, s.attackerId, s.attacker, 0);
    }
  }

  /**
   * 다른 기기가 부른 아군의 복제본. 두뇌 · 수명은 돌지 않는다 (부른 기기가 굴리고 applyAllyState 로 온다).
   * 이 기기의 닭(방장)이 눈길을 주고, 이 기기에 날아온 닭의 탄을 막는 것은 같다.
   */
  spawnReplicaAlly(n: NetAllySpawn): void {
    const def = Allies.find(n.defId);
    if (def === undefined || this.allies.some((a) => a.id === n.id && !a.dead)) return;
    const ally: SimAlly = {
      id: n.id,
      x: n.x,
      y: n.y,
      px: n.x,
      py: n.y,
      vx: 0,
      vy: 0,
      radius: def.radius,
      defId: def.id,
      def,
      ownerId: n.ownerId,
      auth: false,
      facing: 1,
      anim: 'spawn',
      animT: 0,
      life: n.life,
      hp: n.hp,
      // 그림이 읽는 몫(연의 줄 길이 · 쫓는 닭)은 applyAllyData 로 따로 온다
      data: {},
      dead: false,
      // 복제본은 두뇌를 돌리지 않으므로 손(ctx)이 없다
      ctx: null as unknown as PlayerCtxImpl,
      noProc: true,
    };
    this.allies.push(ally);
    if (def.taunt === true) this.taunts.push(ally);
    if (def.hp !== undefined) this.blockers.push(ally);
    this.emit('spawnPoof', ally.x, ally.y, undefined, def.radius / 14, undefined, ally.id);
  }

  /** 다른 기기의 아군 상태를 받아 적는다 */
  applyAllyState(s: NetAllyState): void {
    const arr = this.allies;
    for (let i = 0; i < arr.length; i++) {
      const a = arr[i];
      if (a.id !== s.id || a.auth || a.dead) continue;
      a.x = s.x;
      a.y = s.y;
      a.facing = s.facing;
      if (a.anim !== s.anim) {
        a.anim = s.anim;
        a.animT = 0;
      }
      a.hp = s.hp;
      return;
    }
  }

  /** 다른 기기의 아군이 그림에 쓰는 data 몫 (ALLY_RIG_DATA 의 이름만, 받은 것만 덮어쓴다) */
  applyAllyData(n: NetAllyData): void {
    const d = allyRigData(n.data);
    if (d === null) return;
    const arr = this.allies;
    for (let i = 0; i < arr.length; i++) {
      const a = arr[i];
      if (a.id !== n.id || a.auth || a.dead) continue;
      Object.assign(a.data, d);
      return;
    }
  }

  /** 다른 기기의 아군이 물러났다 */
  removeAllyById(id: number): void {
    const arr = this.allies;
    for (let i = 0; i < arr.length; i++) {
      const a = arr[i];
      if (a.id !== id || a.auth || a.dead) continue;
      a.dead = true;
      this.emit('spawnPoof', a.x, a.y, undefined, a.radius / 14, undefined, a.id);
      return;
    }
  }

  /** [손님] 방장에서 부서진 소품 */
  breakPropById(id: number): void {
    for (const p of this.props) {
      if (p.id === id && !p.dead) {
        p.dead = true;
        p.hp = 0;
        if (p.destructible) this.breakables--;
        return;
      }
    }
  }

  /** 남의 밤손님의 상태를 받아 적는다 */
  applyPlayerState(s: NetPlayerState): void {
    const p = this.bySlot[s.slot];
    if (!p || p.local) return;
    p.px = p.x;
    p.py = p.y;
    p.x = s.x;
    p.y = s.y;
    p.vx = s.vx;
    p.vy = s.vy;
    p.aim = s.aim;
    p.facing = Math.cos(s.aim) >= 0 ? 1 : -1;
    p.hp = s.hp;
    p.maxHp = s.maxHp;
    p.shield = s.shield;
    p.alive = s.alive;
    p.downed = s.downed;
    p.revive = s.revive;
    p.dashT = s.dashT;
    p.iframes = s.iframes;
    p.moveAmt = Math.min(1, Math.hypot(s.vx, s.vy) / 190);
  }

  /** 이 기기 밤손님의 상태를 보낼 꼴로 뜬다 */
  snapshotPlayer(slot: number): NetPlayerState | null {
    const p = this.bySlot[slot];
    if (!p) return null;
    return {
      slot,
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      aim: p.aim,
      hp: p.hp,
      maxHp: p.maxHp,
      shield: p.shield,
      alive: p.alive,
      downed: p.downed,
      revive: p.revive,
      dashT: p.dashT,
      iframes: p.iframes,
    };
  }

  /** [손님] 방장의 목표 진행 상황을 받아 적는다 */
  applyCombatState(c: Readonly<CombatState>): void {
    const mine = this.combat;
    // 방장은 싸움이 닫힐 때(director clear) 닭의 탄 · 장판을 걷는다. 손님은 닫힘을 보고 따라 걷는다
    if (!this.isHost && c.cleared && !mine.cleared) this.guestSweep = true;
    mine.objective = c.objective;
    mine.progress = c.progress;
    mine.count = c.count;
    mine.goal = c.goal;
    mine.time = c.time;
    mine.cleared = c.cleared;
    mine.dawn = c.dawn;
    mine.bossId = c.bossId;
    mine.flocks = c.flocks;
  }
}
