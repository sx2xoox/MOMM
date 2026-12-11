/**
 * 받은 것을 이 기기의 세계에 옮겨 적는다.
 *
 *  Playout       보낸 이의 틱을 조금(INTERP_DELAY_TICKS ≈ 100ms) 늦게 따라가는 시계. 편지가 들쭉날쭉 와도 고르게 흐른다.
 *  PlayerTrack   남의 밤손님 상태를 그 시계에 맞춰 보간한다.
 *  RemoteActor   남의 기기 하나(방장에게는 손님, 손님에게는 다른 손님): 그 밤손님 · 탄 · 장판 · 아군 · 연출 (겉모습).
 *  HostReplica   [손님] 방장의 싸움: 닭 스냅숏 보간 · 일(등장 · 쓰러짐 · 닭의 탄 · …)을 같은 늦은 시계에서 ·
 *                미리 깎은 체력과 미리 본 쓰러짐(잠깐 감췄다가 확인이 없으면 되살린다).
 *
 * 틱은 보낸 기기의 world.tick 이고 싸움마다 0 에서 다시 센다. 그래서 싸움(world.spec.seed)이 다른 편지는 섞지 않는다.
 */
import type { World } from '@/sim';
import type { NetBossState, NetEnemyDeath, NetEnemySpawn, NetEnemyState, NetPickup, NetPlayerState } from '@/sim/net';
import type { FxEvent, PickupKind } from '@/sim/types';
import type { Frame, TeamState, WireEnemy } from './protocol';

/** 보간이 늦게 따라가는 정도 (틱). 60Hz 에서 6틱 = 100ms */
export const INTERP_DELAY_TICKS = 6;
/** 미리 본 쓰러짐을 감춰 두고 방장의 확인을 기다리는 시간 (틱, 300ms). 왕복이 길면 왕복에 맞춰 늘린다 */
export const HIDE_TICKS = 18;
/** 감춰 두는 시간의 상한 (틱, 1초). 이보다 늦은 확인은 없는 것으로 본다 */
export const HIDE_TICKS_MAX = 60;
const TICK_MS = 1000 / 60;

/** 방장의 확인이 돌아올 만한 시간: 왕복 + 흔들림 몫 + 양쪽 틱 (틱) */
export function hideTicksFor(rttMs: number | null | undefined): number {
  if (rttMs === null || rttMs === undefined || !Number.isFinite(rttMs)) return HIDE_TICKS;
  return Math.max(HIDE_TICKS, Math.min(HIDE_TICKS_MAX, Math.ceil((rttMs * 1.25 + 80) / TICK_MS)));
}
/** 미리 깎은 체력을 지키는 시간 (틱). 그 안에 방장의 체력이 그만큼 내려오지 않으면 방장 값을 따른다 */
export const PREDICT_TICKS = 40;
/** 미리 깎은 체력을 지키는 시간의 상한 (틱, 1.5초) */
export const PREDICT_TICKS_MAX = 90;

/**
 * 미리 깎은 체력을 지키는 시간 (틱): 타격이 방장에 닿아 깎이고, 그 체력이 스냅숏에 실려 늦은 시계로 보일 때까지.
 * 왕복 + 흔들림 몫 + 보간 지연 + 스냅숏 간격. 이보다 짧으면 맞게 깎은 것이 확인 전에 되오른다
 */
export function predictTicksFor(rttMs: number | null | undefined): number {
  if (rttMs === null || rttMs === undefined || !Number.isFinite(rttMs)) return PREDICT_TICKS;
  return Math.max(PREDICT_TICKS, Math.min(PREDICT_TICKS_MAX, Math.ceil((rttMs * 1.25 + 80) / TICK_MS) + INTERP_DELAY_TICKS + 4));
}
/** 편지가 끊긴 뒤에도 시계를 미리 밀어 보는 한도 (틱) */
const MAX_AHEAD = 10;
/** 이만큼 어긋나면 고르게 따라가지 않고 곧장 맞춘다 (틱) */
const SNAP_GAP = 30;
/** 쌓아 두는 편지의 한도 (그보다 많으면 오래된 것부터 버린다) */
const QUEUE_CAP = 900;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 보낸 이의 틱을 늦게 따라가는 시계 */
export class Playout {
  /** 받은 가장 새 틱 */
  newest = -1;
  /** 지금 보여 줄 보낸 이의 틱 (소수). 아직 받은 것이 없으면 -1 */
  at = -1;
  private since = 0;

  constructor(readonly delay = INTERP_DELAY_TICKS) {}

  heard(tick: number): void {
    if (tick > this.newest) {
      this.newest = tick;
      this.since = 0;
    }
  }

  /** 이 기기의 한 틱만큼 나아간다 */
  advance(): number {
    if (this.newest < 0) return -1;
    this.since++;
    const target = this.newest + Math.min(this.since, MAX_AHEAD) - this.delay;
    if (this.at < 0 || Math.abs(target - this.at) > SNAP_GAP) this.at = target;
    else this.at += 1 + clamp((target - this.at) * 0.1, -0.25, 0.25);
    if (this.at > this.newest) this.at = this.newest;
    return this.at;
  }

  reset(): void {
    this.newest = -1;
    this.at = -1;
    this.since = 0;
  }
}

/** 남의 밤손님 상태를 보간한다 */
export class PlayerTrack {
  private readonly list: Array<{ tick: number; s: NetPlayerState }> = [];
  private readonly out: NetPlayerState = {
    slot: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    aim: 0,
    hp: 0,
    maxHp: 1,
    shield: 0,
    alive: true,
    downed: false,
    revive: 0,
    dashT: 0,
    iframes: 0,
  };

  push(tick: number, s: NetPlayerState): void {
    const list = this.list;
    if (list.length > 0 && list[list.length - 1].tick >= tick) list[list.length - 1] = { tick, s };
    else list.push({ tick, s });
    if (list.length > 24) list.shift();
  }

  /** at 의 상태 (받은 것이 없으면 null). 돌려준 객체는 다음 부름에 다시 쓰인다 */
  sample(at: number): NetPlayerState | null {
    const list = this.list;
    if (list.length === 0 || at < 0) return null;
    let i = list.length - 1;
    while (i > 0 && list[i].tick > at) i--;
    const a = list[i];
    const b = list[i + 1];
    while (i > 1) {
      list.shift();
      i--;
    }
    const o = this.out;
    Object.assign(o, a.s);
    if (b !== undefined && b.tick > a.tick && at > a.tick) {
      const t = clamp((at - a.tick) / (b.tick - a.tick), 0, 1);
      o.x = lerp(a.s.x, b.s.x, t);
      o.y = lerp(a.s.y, b.s.y, t);
      o.hp = lerp(a.s.hp, b.s.hp, t);
      let da = b.s.aim - a.s.aim;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      o.aim = a.s.aim + da * t;
    }
    return o;
  }

  clear(): void {
    this.list.length = 0;
  }
}

/** 싸움이 다른 편지를 가린다: 지나간 싸움의 것은 버리고, 아직 오지 않은 싸움의 것은 둔다 */
export class FightGate {
  private readonly past = new Set<number>();
  key = 0;

  /** 이 기기의 싸움이 바뀌었다. 바뀌었으면 true */
  enter(key: number): boolean {
    if (key === this.key) return false;
    if (this.key !== 0) this.past.add(this.key);
    this.key = key;
    return true;
  }

  isPast(fight: number): boolean {
    return this.past.has(fight);
  }
}

/** 남의 기기 하나에서 온 겉모습 (밤손님 · 탄 · 장판 · 아군 · 연출) */
export class RemoteActor {
  readonly playout = new Playout();
  readonly track = new PlayerTrack();
  private queue: Frame[] = [];
  /** 이 기기에 세운 그쪽 아군 */
  private readonly allies = new Set<number>();

  constructor(
    private readonly world: World,
    readonly slot: number,
  ) {}

  /** 받은 편지 (같은 싸움의 것만) */
  push(f: Frame): void {
    this.playout.heard(f.tick);
    if (f.players) for (const s of f.players) if (s.slot === this.slot) this.track.push(f.tick, s);
    if (f.shots || f.zones || f.zoneEnds || f.fx || f.allySpawns || f.allyStates || f.allyGone || f.allyData) {
      this.queue.push(f);
      if (this.queue.length > QUEUE_CAP) this.queue.shift();
    }
  }

  /** 이 기기의 한 틱 */
  step(): void {
    const at = this.playout.advance();
    if (at < 0) return;
    const w = this.world;
    let k = 0;
    const q = this.queue;
    while (k < q.length && q[k].tick <= at) {
      const f = q[k++];
      if (f.shots) for (const n of f.shots) w.spawnRemoteProjectile(n, 0);
      if (f.zones) for (const n of f.zones) w.spawnRemoteZone(n);
      // 그쪽이 일찍 걷은 장판 (같은 편지에 깔고 걷은 것도 있으니 깐 뒤에). 방장의 편지면 닭의 장판은 HostReplica 가 걷는다
      if (f.zoneEnds) for (const id of f.zoneEnds) w.endZoneById(id);
      if (f.allySpawns)
        for (const n of f.allySpawns) {
          w.spawnReplicaAlly(n);
          this.allies.add(n.id);
        }
      if (f.allyStates) for (const s of f.allyStates) w.applyAllyState(s);
      if (f.allyData) for (const n of f.allyData) w.applyAllyData(n);
      if (f.allyGone)
        for (const id of f.allyGone) {
          w.removeAllyById(id);
          this.allies.delete(id);
        }
      if (f.fx) for (const ev of f.fx) w.fx.push({ ...ev });
    }
    if (k > 0) q.splice(0, k);
    const s = this.track.sample(at);
    if (s !== null) w.applyPlayerState(s);
  }

  /** 싸움이 바뀌었다: 그쪽 시계와 쌓인 것을 비운다 */
  reset(): void {
    this.playout.reset();
    this.track.clear();
    this.queue = [];
    this.allies.clear();
  }

  /** 그쪽이 나갔다: 세워 둔 아군을 거둔다 */
  dispose(): void {
    for (const id of this.allies) this.world.removeAllyById(id);
    this.reset();
  }
}

interface SnapFrame {
  tick: number;
  byId: Map<number, WireEnemy>;
  list: WireEnemy[];
}

interface Hidden {
  spawn: NetEnemySpawn;
  until: number;
  x: number;
  y: number;
}

export interface HostReplicaHooks {
  /** 방장의 팀 낟알 · 단계 */
  team?(t: TeamState): void;
  /** 방장과의 왕복 시간 (ms, 모르면 null): 미리 본 쓰러짐을 감춰 두는 시간을 정한다 */
  rtt?(): number | null;
}

/** [손님] 방장의 싸움을 이 기기의 세계에 옮겨 적는다 */
export class HostReplica {
  readonly playout = new Playout();
  /** 방장의 밤손님 (방장이 맡은 자리) */
  readonly host: RemoteActor;

  private snaps: SnapFrame[] = [];
  private events: Frame[] = [];
  private readonly spawns = new Map<number, NetEnemySpawn>();
  private readonly pickups = new Map<number, NetPickup>();
  /** 이미 쓰러짐을 받아 적은 닭 (늦게 온 같은 쓰러짐을 두 번 세지 않게) */
  private readonly dead = new Set<number>();
  /** 이 기기가 미리 본 쓰러짐: 감춰 둔 닭 */
  private readonly hidden = new Map<number, Hidden>();
  /** 이 기기가 이미 연출한 쓰러짐 (방장의 같은 연출은 건너뛴다) */
  private readonly ownKillFx = new Set<number>();
  /** 미리 깎은 체력 */
  private readonly predicted = new Map<number, { hp: number; until: number }>();
  /**
   * 방장이 끝내 받지 않은 미리 깎기가 있었던 우두머리 → 이 틱까지는 미리 깎지 않고 방장의 체력만 따른다
   * (막기가 기기마다 어긋나 방장이 계속 받지 않을 때 막대가 내려갔다 올랐다 하지 않게)
   */
  private readonly holdOff = new Map<number, number>();
  /** 우두머리 막대: 보여 준 체력 · 그때 받은 방장의 체력 (미리 깎은 것이 남은 동안은 진짜로 나을 때만 되오른다) */
  private readonly bossBar = new Map<number, { shown: number; host: number }>();
  private readonly scratch: NetEnemyState = { id: 0, x: 0, y: 0, hp: 0, anim: 'idle', facing: 1, crow: 0, afflicted: 0, boss: null };
  private readonly bossScratch: NetBossState = { phase: 0, invuln: false, introT: 0, bark: null, barkT: 0 };
  /** 이 기기의 틱 (미리 본 것의 시한을 잰다) */
  private now = 0;
  /** 받아 적은 것의 수 (재기용) */
  readonly stats = { spawns: 0, deaths: 0, pickups: 0, credited: 0, hidden: 0, restored: 0 };

  constructor(
    private readonly world: World,
    hostSlot: number,
    private readonly hooks: HostReplicaHooks = {},
  ) {
    this.host = new RemoteActor(world, hostSlot);
  }

  /** 이 기기 밤손님의 자리 */
  private get mine(): number {
    for (const p of this.world.players) if (p.local) return p.slot;
    return -1;
  }

  /** 같은 싸움의 방장 편지를 받는다 */
  push(f: Frame): void {
    this.playout.heard(f.tick);
    this.host.push(f);
    if (f.snap) {
      const byId = new Map<number, WireEnemy>();
      for (const e of f.snap) byId.set(e.id, e);
      this.snaps.push({ tick: f.tick, byId, list: f.snap });
      if (this.snaps.length > 32) this.snaps.shift();
    }
    // 이 기기가 미리 본 쓰러짐은 기다리지 않고 곧장 받아 적는다 (처치 훅이 늦지 않게)
    if (f.deaths) for (const d of f.deaths) if (this.hidden.has(d.id)) this.applyDeath(d);
    this.events.push(f);
    if (this.events.length > QUEUE_CAP) this.applyFrame(this.events.shift()!);
  }

  /** 이 기기의 한 틱 (world.step 앞) */
  step(): void {
    this.now++;
    const at = this.playout.advance();
    this.host.step();
    if (at >= 0) {
      let k = 0;
      const q = this.events;
      while (k < q.length && q[k].tick <= at) this.applyFrame(q[k++]);
      if (k > 0) q.splice(0, k);
      this.interpolate(at);
    }
    this.restoreHidden();
  }

  /** 이 기기의 한 틱 뒤 (world.step 뒤, 편지를 보내기 전): 미리 깎은 체력과 미리 본 쓰러짐을 적어 둔다 */
  afterStep(): void {
    const w = this.world;
    const out = w.outbox;
    const hold = predictTicksFor(this.hooks.rtt?.());
    for (const h of out.hits) {
      const e = w.enemyById.get(h.enemyId);
      if (e === undefined) continue;
      if (e.boss !== null) {
        // 방장이 얼마 전 이 기기의 미리 깎기를 받지 않았다: 막대는 방장의 체력 그대로 둔다
        if ((this.holdOff.get(e.id) ?? 0) > this.now) {
          const bar = this.bossBar.get(e.id);
          if (bar !== undefined) e.hp = bar.shown;
          continue;
        }
        // 우두머리는 단계의 문턱 아래로 깎이지 않는다 (방장이 문턱에서 멈추고 단계를 넘기는 동안 맞지 않는다)
        const floor = bossFloor(e.boss.thresholds, e.boss.phase, e.maxHp);
        if (e.hp < floor) e.hp = floor;
      }
      // 더 깎지 못한 타격(막혔다 · 문턱 · 이미 1)은 시한을 늘리지 않는다: 방장이 받지 않은 미리 깎기가 끝없이 남지 않게
      const cur = this.predicted.get(e.id);
      if (cur === undefined || e.hp < cur.hp - 1e-6) this.predicted.set(e.id, { hp: e.hp, until: this.now + hold });
    }
    for (const id of out.predictedKills) {
      const e = w.enemyById.get(id);
      // 우두머리는 쓰러지는 차례가 길다: 감추지 않고 체력만 미리 깎아 둔다
      if (e === undefined || e.boss !== null || this.hidden.has(id)) continue;
      const spawn = this.spawns.get(id) ?? {
        id,
        defId: e.defId,
        boss: false,
        x: e.x,
        y: e.y,
        maxHp: e.maxHp,
        flockId: e.flockId,
        rank: e.rank,
        leader: e.leader,
        elite: e.elite,
        affixes: e.affixes.slice(),
        scale: e.scale,
        spawnT: 0,
      };
      this.hidden.set(id, { spawn, until: this.now + hideTicksFor(this.hooks.rtt?.()), x: e.x, y: e.y });
      this.stats.hidden++;
      if (e.def.quietDeath !== true) {
        const big = e.elite || e.leader;
        w.emit(big ? 'killBig' : 'kill', e.x, e.y, undefined, (e.def.look.size * e.scale) / 30, undefined, e.id, e.def.look.palette.body);
        this.ownKillFx.add(id);
      }
      w.removeEnemyById(id);
    }
  }

  /**
   * 싸움이 닫혔다 (방장의 step): 기다리던 편지를 지금 모두 받아 적는다. 손님은 곧 싸움을 떠나 틱이 서므로,
   * 기다리면 마지막 줍기(이 기기 몫의 엽전 · 보따리)와 쓰러짐이 이 기기의 판에 오르지 않는다
   */
  drain(): void {
    const q = this.events;
    this.events = [];
    for (const f of q) this.applyFrame(f);
  }

  /** 싸움이 바뀌었다 */
  reset(): void {
    this.playout.reset();
    this.host.reset();
    this.snaps = [];
    this.events = [];
    this.spawns.clear();
    this.pickups.clear();
    this.dead.clear();
    this.hidden.clear();
    this.ownKillFx.clear();
    this.predicted.clear();
    this.holdOff.clear();
    this.bossBar.clear();
  }

  /** 지금 감춰 둔(미리 쓰러뜨린) 닭의 수 */
  get hiddenCount(): number {
    return this.hidden.size;
  }

  // ── 안쪽 ──────────────────────────────────────────────────────────────────

  private applyFrame(f: Frame): void {
    const w = this.world;
    if (f.spawns)
      for (const n of f.spawns) {
        if (this.dead.has(n.id)) continue;
        this.spawns.set(n.id, n);
        w.spawnReplicaEnemy(n);
        this.stats.spawns++;
      }
    if (f.flock) for (const ev of f.flock) w.applyFlockEvent(ev);
    if (f.enemyShots) for (const n of f.enemyShots) w.spawnRemoteProjectile(n, 1);
    if (f.enemyZones) for (const n of f.enemyZones) w.spawnRemoteZone(n);
    // 방장이 일찍 걷은 닭의 장판 (깐 것과 한 편지에 올 수 있어 깐 뒤에)
    if (f.zoneEnds) for (const id of f.zoneEnds) w.endZoneById(id);
    if (f.strikes && f.strikes.length > 0) w.applyEnemyStrikes(f.strikes);
    if (f.pickupSpawns)
      for (const n of f.pickupSpawns) {
        this.pickups.set(n.id, n);
        w.spawnReplicaPickup(n);
        this.stats.pickups++;
      }
    if (f.fx) for (const ev of f.fx) if (!this.skipFx(ev)) w.fx.push({ ...ev });
    if (f.deaths) for (const d of f.deaths) this.applyDeath(d);
    if (f.pickupGone) for (const g of f.pickupGone) this.pickupGone(g.id, g.slot);
    if (f.props) for (const id of f.props) w.breakPropById(id);
    if (f.eaten && f.eaten.length > 0) w.applyEatenBullets(f.eaten);
    if (f.combat) w.applyCombatState(f.combat);
    if (f.team) this.hooks.team?.(f.team);
  }

  /** 이 기기가 이미 보인 쓰러짐의 연출 */
  private skipFx(ev: FxEvent): boolean {
    return (ev.kind === 'kill' || ev.kind === 'killBig') && ev.id !== undefined && this.ownKillFx.has(ev.id);
  }

  private applyDeath(d: NetEnemyDeath): void {
    if (this.dead.has(d.id)) return;
    this.dead.add(d.id);
    this.stats.deaths++;
    this.hidden.delete(d.id);
    this.predicted.delete(d.id);
    const w = this.world;
    w.removeEnemyById(d.id, d);
    // 판 진행 층의 셈(처치 수 · 끊은 울음)은 무리의 것이라 누가 잡았든 센다
    if (d.kill !== null) w.hooks.kill(d.kill, d.slot);
    if (d.crowCut) w.hooks.counter('crowCuts', 1);
  }

  private pickupGone(id: number, slot: number): void {
    const info = this.pickups.get(id);
    this.pickups.delete(id);
    // 아직 이 화면에 남아 있었다 = 이 기기가 줍기 전에 방장이 누군가의 몫으로 올렸다
    const unseen = this.world.removePickupById(id);
    if (info !== undefined && slot >= 0 && slot === this.mine) {
      this.world.creditOwnPickup(slot, info.kind as PickupKind, info.value, unseen);
      this.stats.credited++;
    }
  }

  /** 감춰 둔 닭에 확인이 오지 않았다: 되살린다 */
  private restoreHidden(): void {
    if (this.hidden.size === 0) return;
    const w = this.world;
    for (const [id, h] of this.hidden) {
      if (h.until > this.now) continue;
      this.hidden.delete(id);
      this.ownKillFx.delete(id);
      this.predicted.delete(id);
      if (this.dead.has(id)) continue;
      const e = w.spawnReplicaEnemy({ ...h.spawn, x: h.x, y: h.y, spawnT: 0 });
      this.stats.restored++;
      if (e !== null) {
        const last = this.lastState(id);
        if (last !== null) this.applyWire(last, last, 0);
      }
    }
  }

  private lastState(id: number): WireEnemy | null {
    for (let i = this.snaps.length - 1; i >= 0; i--) {
      const s = this.snaps[i].byId.get(id);
      if (s !== undefined) return s;
    }
    return null;
  }

  private interpolate(at: number): void {
    const snaps = this.snaps;
    if (snaps.length === 0) return;
    let i = snaps.length - 1;
    while (i > 0 && snaps[i].tick > at) i--;
    const a = snaps[i];
    if (a.tick > at) {
      // 아직 첫 스냅숏의 때에 닿지 않았다: 첫 것을 그대로
      for (const e of a.list) this.applyWire(e, e, 0);
      return;
    }
    const b = snaps[i + 1];
    // 지난 스냅숏은 하나만 남긴다
    if (i > 1) snaps.splice(0, i - 1);
    const t = b !== undefined && b.tick > a.tick ? clamp((at - a.tick) / (b.tick - a.tick), 0, 1) : 0;
    for (const e of a.list) {
      const e1 = b?.byId.get(e.id);
      this.applyWire(e, e1 ?? e, e1 === undefined ? 0 : t);
    }
    if (b !== undefined) for (const e of b.list) if (!a.byId.has(e.id)) this.applyWire(e, e, 0);
  }

  /**
   * 우두머리 막대. 방장의 체력(늦은 시계)보다 높게는 보이지 않는다.
   *  - 미리 깎은 것이 남은 동안: 방장의 체력이 실제로 올랐을 때만 그만큼 오른다 (막대가 들쭉날쭉 차오르지 않게).
   *  - 남은 것이 없으면 방장의 체력 그대로다. 방장이 받지 않은 타격(무적 · 등장 · 막기)으로 잘못 내려갔던 막대는
   *    이때 방장의 체력까지 되돌아간다
   */
  private steadyBar(id: number, hostHp: number, want: number, predicting: boolean): number {
    const prev = this.bossBar.get(id);
    let shown = want;
    if (prev !== undefined && predicting) {
      const healed = hostHp - prev.host;
      shown = Math.min(want, healed > 1e-6 ? prev.shown + healed : prev.shown);
    }
    this.bossBar.set(id, { shown, host: hostHp });
    return shown;
  }

  private applyWire(a: WireEnemy, b: WireEnemy, t: number): void {
    const w = this.world;
    const e = w.enemyById.get(a.id);
    if (e === undefined || e.auth) return;
    const s = this.scratch;
    s.id = a.id;
    s.x = lerp(a.x, b.x, t);
    s.y = lerp(a.y, b.y, t);
    let hp: number;
    if (a.boss !== undefined) {
      hp = b.boss !== undefined ? lerp(a.boss.hp, b.boss.hp, t) : a.boss.hp;
      const nb = this.bossScratch;
      nb.phase = a.boss.phase;
      nb.invuln = a.boss.invuln;
      nb.introT = a.boss.introT;
      nb.bark = a.boss.bark;
      nb.barkT = a.boss.barkT;
      s.boss = nb;
    } else {
      hp = a.hp <= 0 ? 0 : Math.max(1e-3, (lerp(a.hp, b.hp, t) / 255) * e.maxHp);
      s.boss = null;
    }
    // 우두머리가 맞지 않는 동안(무적 · 등장): 방장은 이 기기의 타격을 받지 않았다. 그 전에 받은 것은 이 체력에 이미 들었다
    if (a.boss !== undefined && (a.boss.invuln || a.boss.introT > 0)) this.predicted.delete(a.id);
    const pred = this.predicted.get(a.id);
    const hostHp = hp;
    if (pred !== undefined) {
      if (hp <= pred.hp + 1e-6) this.predicted.delete(a.id);
      else if (pred.until <= this.now) {
        // 시한까지 방장이 그만큼 깎지 않았다: 받지 않은 것이다. 우두머리는 한동안 미리 깎지 않는다
        this.predicted.delete(a.id);
        if (a.boss !== undefined) this.holdOff.set(a.id, this.now + predictTicksFor(this.hooks.rtt?.()));
      } else hp = pred.hp;
    }
    if (a.boss !== undefined) hp = this.steadyBar(a.id, hostHp, hp, this.predicted.has(a.id));
    s.hp = hp;
    s.anim = a.anim;
    s.facing = a.facing;
    s.crow = lerp(a.crow, b.crow, t) / 255;
    s.afflicted = a.status;
    s.leader = a.leader;
    s.air = a.air;
    s.flee = a.flee;
    if (a.lock !== undefined) s.lock = a.lock;
    else delete s.lock;
    if (a.head !== undefined) s.head = a.head;
    else delete s.head;
    w.applyEnemyState(s);
  }
}

/** 우두머리가 지금 단계에서 내려갈 수 있는 가장 낮은 체력 (마지막 단계는 0) */
function bossFloor(thresholds: readonly number[], phase: number, maxHp: number): number {
  return phase < thresholds.length ? thresholds[phase] * maxHp : 0;
}
