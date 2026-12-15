/**
 * 함께하기의 한 판을 전송에 잇는다.
 *
 *  CoopHost   방장 기기: 판(Run)과 닭을 굴리고, 틱마다 스냅숏 · 일을 보내고, 손님의 타격 · 주운 것을 받아 적는다.
 *             고르기(단계 올림 · 보상 · 장터 · 사건 · 쉼터)는 모두가 마칠 때까지 기다린다. 누군가 마친 뒤
 *             ROUND_TIMEOUT_MS 가 지나면 늦은 자리에 재촉(force)을 보내고, 그래도 답이 없으면 넘어간다.
 *             지도에서도 방장이 ROUND_TIMEOUT_MS 안에 고르지 않으면 손님들이 가장 많이 바란 길목으로 간다.
 *  CoopGuest  손님 기기: 제 밤손님을 온전히 굴리고, 닭은 방장의 복제본(HostReplica)을 늦은 시계로 따라간다.
 *             판의 흐름은 방장의 말(RunFlow)을 Run.follow 로 받는다. 방장이 나가면 이 길목부터 혼자 이어 간다.
 *
 * 부르는 쪽(세션)이 할 일: 싸움 틱마다 beforeTick() → run.step() → afterTick(), 그리고 자주(틱이 서 있는 고르기 동안에도)
 * update(). 보내는 빈도: 밤손님 상태 20Hz, 스냅숏 15Hz, 일은 생긴 틱마다 (1초에 SEND_RATE 통을 넘지 않게 모아 보낸다).
 */
import type { World } from '@/sim';
import { pilotStep, Run } from '@/sim/run';
import type { RunFlow, RunHooks, RunResume } from '@/sim/run';
import type { NetAllyData, NetAllySpawn, NetAllyState, NetHit } from '@/sim/net';
import { allyRigData } from '@/sim/net';
import type { RunConfig } from '@/sim/types';
import type { NetData, Transport } from './transport';
import {
  binaryKind,
  crowByte,
  decodeControl,
  decodeFrame,
  decodePing,
  encodeControl,
  encodeFrame,
  encodePing,
  frameIsEmpty,
  hpByte,
  KIND_GUEST,
  KIND_HOST,
  KIND_PING,
  KIND_PONG,
  type Control,
  type Frame,
  type FrameBody,
  type WireEnemy,
} from './protocol';
import { FightGate, HostReplica, RemoteActor } from './replica';

/** 스냅숏 간격 (틱): 15Hz */
export const SNAPSHOT_EVERY = 4;
/** 밤손님 · 아군 상태 간격 (틱): 20Hz */
export const PLAYER_EVERY = 3;
export const PING_EVERY_MS = 1000;
/** 고르기: 누군가 마친 뒤 이만큼 지나면 늦은 자리를 재촉한다 */
export const ROUND_TIMEOUT_MS = 20_000;
/** 재촉한 뒤 이만큼 더 기다려도 답이 없으면 넘어간다 */
export const FORCE_GRACE_MS = 5_000;
/** 1초에 보내는 편지의 한도 (중계 서버는 120 을 넘으면 끊는다) */
export const SEND_RATE = 100;
/** 아직 들어서지 않은 싸움의 편지를 쌓아 두는 한도 */
const PENDING_CAP = 1200;
/**
 * [손님] 싸우는 동안 방장의 편지가 이만큼 끊기면 방장이 자리를 비운 것으로 본다 (가려진 탭이 오래되면 브라우저가 1분에 한 번만 깨운다).
 * 방장은 싸우는 동안 1초에 15통 넘게 보내고, 가려진 탭도 처음 몇 분은 1초에 한 번은 깨어 몰아 보낸다
 */
export const HOST_AWAY_MS = 3000;
/** 자리를 비웠던 방장의 편지가 이만큼 고르게 오면 돌아온 것이다 (ms) */
export const HOST_BACK_MS = 1500;
/** 이보다 길게 끊기면 고르게 온 것이 아니다 (ms) */
const HOST_GAP_MS = 400;

/** 방장이 나가 이 기기 혼자 이어 갈 판 (Run.restore 로 되살리고 node 를 다시 고르거나 resume 으로 남은 고르기부터 잇는다) */
export interface Handoff {
  save: unknown;
  /** 다시 설 길목 (-1 이면 지도에서 잇는다) */
  node: number;
  /** 이 길목을 다시 세우지 않고 남은 고르기부터 잇는다 (싸움이 이미 닫혔다 · 보상 · 장터 · 쉼터 · 보따리) */
  resume?: RunResume;
}

export interface CoopEvents {
  /**
   * [손님] 방장과 끊겼다. continueSolo(handoff, hooks) 로 이어 간다.
   * why: 'left' 방장이 나갔다 · 'lost' 중계와 끊겼다 (방장은 남아 있을 수 있다)
   */
  hostLeft?(handoff: Handoff, why: 'left' | 'lost'): void;
  /** [손님] 싸우는 동안 방장의 편지가 HOST_AWAY_MS 넘게 끊겼다(true) · 다시 온다(false) */
  hostAway?(away: boolean): void;
  /** 남의 자리가 나갔다 (그 밤손님은 사라지고, 다음 싸움부터 셈이 줄어든다) */
  peerLeft?(slot: number): void;
  /** 누군가 지도에서 이 길목이 좋겠다고 했다 */
  wish?(slot: number, nodeId: number): void;
  /** 전송이 닫혔다 (스스로 닫았거나 끊겼다) */
  closed?(reason: string): void;
}

export interface CoopOptions {
  transport: Transport;
  /** 판의 설정. players[].local 은 이 기기의 자리만 true */
  config: RunConfig;
  /** 자리 번호 → 전송의 번호 (대기실의 start 가 정한다) */
  peers: readonly string[];
  /** 세션의 훅 (phase · ended · bossIntro …). flow 는 여기서 채운다 */
  hooks?: Partial<RunHooks>;
  events?: CoopEvents;
  /** 밀리초 시계 (시험에서는 손으로 미는 시계) */
  clock?: () => number;
}

export interface CoopStats {
  framesOut: number;
  bytesOut: number;
  framesIn: number;
  bytesIn: number;
  controlOut: number;
}

/** 방장이 나갔을 때: 저장에서 혼자의 판을 되살리고, 남은 고르기부터 잇거나 그 길목을 다시 세운다 */
export function continueSolo(h: Handoff, hooks?: Partial<RunHooks>): Run {
  const run = Run.restore(h.save, hooks);
  if (h.resume !== undefined && run.resume(h.resume)) return run;
  if (h.node >= 0) run.pickNode(h.node);
  return run;
}

const nowMs = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);

abstract class CoopPeer {
  readonly run: Run;
  readonly transport: Transport;
  /** 이 기기의 자리 */
  readonly slot: number;
  /** 자리 → 전송의 번호 (나간 자리는 '') */
  protected readonly peers: string[];
  /** 남의 기기 (방장에게는 손님들, 손님에게는 다른 손님들) */
  protected readonly actors = new Map<number, RemoteActor>();
  protected readonly gate = new FightGate();
  protected readonly events: CoopEvents;
  protected readonly clock: () => number;
  /** 왕복 시간(ms), 자리마다 */
  readonly rtt = new Map<number, number>();
  /** 자리마다 마지막으로 싸움의 편지(이진)를 받은 때 (ms) */
  protected readonly heardAt = new Map<number, number>();
  readonly stats: CoopStats = { framesOut: 0, bytesOut: 0, framesIn: 0, bytesIn: 0, controlOut: 0 };
  protected closed = false;
  /** 이번 싸움에서 보낸 틱 수 (보내는 빈도를 센다) */
  protected beat = 0;
  /** 판이 모두에게 함께 끝났다 (방장의 end). 아니면서 판이 끝났으면 이 기기가 그만둔 것이다 */
  protected endedTogether = false;

  private pending: Array<{ slot: number; f: Frame }> = [];
  private tokens = SEND_RATE;
  private lastRefill: number;
  private lastPing = -Infinity;
  private pingId = 0;
  /** 이 기기가 부른 아군 (다른 기기에 알린 것) */
  private readonly ownAllies = new Set<number>();
  /** 아군 번호 → 마지막으로 보낸 그림의 data 몫 */
  private readonly sentData = new Map<number, string>();
  /** 이번 틱의 편지에 실은 아군 일 (보낸 뒤 commitAllies 가 알린 것으로 친다) */
  private readonly staged: { spawned: number[]; data: Array<[number, string]>; gone: number[] } = { spawned: [], data: [], gone: [] };

  constructor(o: CoopOptions, guest: boolean) {
    this.transport = o.transport;
    this.peers = o.peers.slice();
    this.events = o.events ?? {};
    this.clock = o.clock ?? nowMs;
    this.lastRefill = this.clock();
    const me = o.config.players.find((p) => p.local);
    if (me === undefined) throw new Error('[net] 이 기기의 자리가 설정에 없다');
    this.slot = me.slot;
    this.run = Run.create(o.config, { ...o.hooks, flow: (f) => this.onFlow(f) }, guest ? { guest: true } : { net: true });
    this.run.world.outbox.enabled = true;
    o.transport.onMessage = (d, from) => this.receive(d, from);
    o.transport.onPeerLeave = (id) => this.peerGone(id);
    o.transport.onClose = (reason) => this.transportClosed(reason);
  }

  get world(): World {
    return this.run.world;
  }

  /** 자리 → 전송 번호 (나간 자리는 '') */
  peerOf(slot: number): string {
    return this.peers[slot] ?? '';
  }

  /** 싸움 한 틱 앞 (세션의 onTick before) */
  beforeTick(): void {
    if (this.closed) return;
    if (this.gate.enter(this.fightKey())) {
      this.beat = 0;
      this.ownAllies.clear();
      this.sentData.clear();
      for (const a of this.actors.values()) a.reset();
      this.fightChanged();
    }
    this.flushPending();
    this.stepRemote();
    for (const a of this.actors.values()) a.step();
  }

  /** 이 싸움의 편지를 건네고, 지나간 싸움의 것은 버린다 */
  protected flushPending(): void {
    const keep: Array<{ slot: number; f: Frame }> = [];
    for (const item of this.pending) {
      if (item.f.fight === this.gate.key) this.deliver(item.slot, item.f);
      else if (!this.gate.isPast(item.f.fight)) keep.push(item);
    }
    this.pending = keep;
  }

  /** 싸움 한 틱 뒤 (세션의 onTick after): 이번 틱의 일을 보낸다 */
  afterTick(): void {
    if (this.closed) return;
    this.beat++;
    this.afterStep();
    this.refill();
    const body = this.body();
    this.allyBody(body);
    if (frameIsEmpty(body)) {
      this.world.outbox.clear();
      this.tickSent();
      return;
    }
    // 한도에 닿았으면 이번 틱은 쌓아 두고 다음 틱에 함께 보낸다. 싸움을 닫는 흐름이 이 편지 뒤를 기다리면 한도를 넘겨서라도 보낸다
    if (this.tokens < 1 && !this.holdsFlow()) return;
    this.tokens = Math.max(0, this.tokens - 1);
    const w = this.world;
    const frame: Frame = { kind: this.frameKind(), tick: w.tick, fight: this.gate.key, ...body };
    const data = encodeFrame(frame);
    this.stats.framesOut++;
    this.stats.bytesOut += data.byteLength;
    this.transport.send(data);
    this.commitAllies();
    w.outbox.clear();
    this.tickSent();
  }

  /** 이번 틱의 편지 뒤에 보낼 흐름이 기다린다 */
  protected holdsFlow(): boolean {
    return false;
  }

  /** 이번 틱의 편지를 보냈다 (또는 보낼 것이 없었다) */
  protected tickSent(): void {}

  /** 자주 부른다 (틱이 서 있는 동안에도): 핑, 고르기의 시한, 쌓인 흐름 */
  update(): void {
    if (this.closed) return;
    // 이 기기가 판을 그만뒀다: 방을 떠난다 (방장이면 손님들은 저마다 혼자 이어 간다)
    if (this.run.result !== null && !this.endedTogether) {
      this.close();
      return;
    }
    const now = this.clock();
    if (now - this.lastPing >= PING_EVERY_MS) {
      this.lastPing = now;
      this.transport.send(encodePing({ kind: KIND_PING, id: ++this.pingId, sent: now }));
    }
    this.tickRun(now);
  }

  /** 방을 떠난다 (판은 이 기기에 남는다) */
  close(): void {
    if (this.closed) return;
    this.sendControl({ t: 'bye' });
    this.closed = true;
    this.transport.close();
  }

  get isClosed(): boolean {
    return this.closed;
  }

  // ── 받기 ──────────────────────────────────────────────────────────────────

  private receive(data: NetData, from: string): void {
    if (this.closed) return;
    const slot = this.peers.indexOf(from);
    if (slot < 0) return;
    if (typeof data === 'string') {
      const c = decodeControl(data);
      if (c === null) return;
      try {
        this.control(c, slot);
      } catch (err) {
        // 받은 말 하나가 판을 무너뜨리지 않게: 이 말만 버린다
        console.error('[net] 받은 말을 처리하지 못했다', c.t, err);
      }
      return;
    }
    this.stats.bytesIn += data.byteLength;
    const kind = binaryKind(data);
    try {
      if (kind === KIND_PING) {
        const p = decodePing(data);
        this.transport.send(encodePing({ kind: KIND_PONG, id: p.id, sent: p.sent, tick: this.world.tick }), from);
      } else if (kind === KIND_PONG) {
        const p = decodePing(data);
        this.rtt.set(slot, Math.max(0, this.clock() - p.sent));
      } else if (kind === KIND_HOST || kind === KIND_GUEST) {
        const f = decodeFrame(data);
        this.stats.framesIn++;
        this.heardAt.set(slot, this.clock());
        if (this.gate.isPast(f.fight)) return;
        this.pending.push({ slot, f });
        if (this.pending.length > PENDING_CAP) this.pending.shift();
      }
    } catch {
      // 깨진 편지는 버린다 (판이 다른 기기의 것일 수도 있다)
    }
  }

  private peerGone(id: string): void {
    const slot = this.peers.indexOf(id);
    if (slot < 0 || slot === this.slot) return;
    this.peers[slot] = '';
    this.rtt.delete(slot);
    if (id === this.transport.hostId) {
      this.hostGone('left');
      return;
    }
    const a = this.actors.get(slot);
    if (a !== undefined) {
      a.dispose();
      this.actors.delete(slot);
    }
    this.run.dropSeat(slot);
    this.events.peerLeft?.(slot);
  }

  private transportClosed(reason: string): void {
    if (this.closed) return;
    this.roomLost(reason);
  }

  /** 남은 자리를 모두 치운다 (이 기기 혼자 마저 간다) */
  protected dropAll(): void {
    for (let s = 0; s < this.peers.length; s++) {
      if (s === this.slot || this.peers[s] === '') continue;
      this.peers[s] = '';
      this.actors.get(s)?.dispose();
      this.actors.delete(s);
      this.run.dropSeat(s);
    }
  }

  // ── 보내기 ────────────────────────────────────────────────────────────────

  protected sendControl(c: Control, to?: string): void {
    if (this.closed) return;
    this.stats.controlOut++;
    this.transport.send(encodeControl(c), to);
  }

  private refill(): void {
    const now = this.clock();
    this.tokens = Math.min(SEND_RATE / 10, this.tokens + ((now - this.lastRefill) * SEND_RATE) / 1000);
    this.lastRefill = now;
  }

  /**
   * 이 기기가 부른 아군의 등장 · 상태 · 그림의 data 몫 · 물러남. 실은 것은 staged 에 적어 두고,
   * 편지를 실제로 보낸 뒤(commitAllies)에야 알린 것으로 친다 (한도에 걸려 못 보낸 틱의 등장이 사라지지 않게)
   */
  private allyBody(body: FrameBody): void {
    const w = this.world;
    const spawns: NetAllySpawn[] = [];
    const states: NetAllyState[] = [];
    const data: NetAllyData[] = [];
    const staged = this.staged;
    staged.spawned.length = 0;
    staged.data.length = 0;
    staged.gone.length = 0;
    const alive = new Set<number>();
    const stateDue = this.beat % PLAYER_EVERY === 0;
    for (const a of w.allies) {
      if (!a.auth || a.dead) continue;
      alive.add(a.id);
      const fresh = !this.ownAllies.has(a.id);
      if (fresh) {
        staged.spawned.push(a.id);
        spawns.push({ id: a.id, defId: a.defId, ownerId: a.ownerId, x: a.x, y: a.y, life: a.life, hp: a.hp });
      } else if (stateDue) {
        states.push({ id: a.id, x: a.x, y: a.y, facing: a.facing, anim: a.anim, hp: a.hp });
      }
      if (!fresh && !stateDue) continue;
      // 그림이 읽는 몫 (연의 줄 길이 · 쫓는 닭): 설 때와 바뀔 때만
      const d = allyRigData(a.data);
      if (d === null) continue;
      const sig = JSON.stringify(d);
      if (!fresh && this.sentData.get(a.id) === sig) continue;
      data.push({ id: a.id, data: d });
      staged.data.push([a.id, sig]);
    }
    for (const id of this.ownAllies) if (!alive.has(id)) staged.gone.push(id);
    if (spawns.length > 0) body.allySpawns = spawns;
    if (states.length > 0) body.allyStates = states;
    if (staged.gone.length > 0) body.allyGone = staged.gone.slice();
    if (data.length > 0) body.allyData = data;
  }

  /** 편지를 보냈다: 실은 아군의 등장 · data 몫 · 물러남을 알린 것으로 친다 */
  private commitAllies(): void {
    const staged = this.staged;
    for (const id of staged.spawned) this.ownAllies.add(id);
    for (const [id, sig] of staged.data) this.sentData.set(id, sig);
    for (const id of staged.gone) {
      this.ownAllies.delete(id);
      this.sentData.delete(id);
    }
    staged.spawned.length = 0;
    staged.data.length = 0;
    staged.gone.length = 0;
  }

  /** 이 기기 밤손님의 상태 (PLAYER_EVERY 틱마다) */
  protected playerBody(body: FrameBody): void {
    if (this.beat % PLAYER_EVERY !== 1 % PLAYER_EVERY) return;
    const s = this.world.snapshotPlayer(this.slot);
    if (s !== null) body.players = [s];
  }

  /** 싸움을 가리는 값: 이 싸움의 주문서 씨앗 (0 이 아니게) */
  protected fightKey(): number {
    const spec = this.world.spec;
    return spec === null ? 0 : spec.seed >>> 0 || 1;
  }

  // ── 방장 · 손님이 채운다 ──────────────────────────────────────────────────

  protected abstract frameKind(): typeof KIND_HOST | typeof KIND_GUEST;
  protected abstract onFlow(f: RunFlow): void;
  protected abstract control(c: Control, slot: number): void;
  protected abstract deliver(slot: number, f: Frame): void;
  protected abstract stepRemote(): void;
  protected abstract afterStep(): void;
  protected abstract body(): FrameBody;
  protected abstract fightChanged(): void;
  protected abstract tickRun(now: number): void;
  /** 방장과 끊겼다: left 방장이 나갔다 · lost 중계와 끊겼다 */
  protected abstract hostGone(why: 'left' | 'lost'): void;
  /** 방에서 떨어졌다 (스스로 닫은 것이 아니다) */
  protected abstract roomLost(reason: string): void;
}

// ── 방장 ────────────────────────────────────────────────────────────────────

export class CoopHost extends CoopPeer {
  private readonly snapOut: WireEnemy[] = [];
  private incoming: Array<{ slot: number; hits: NetHit[] | undefined; takes: number[] | undefined; eaten: number[] | undefined }> = [];
  /** 이번 고르기에서 마쳤다고 알린 자리 */
  private doneSlots = new Set<number>();
  private round = { n: -1, firstDone: -1, forcedAt: -1 };
  private waitKey = '';
  /** 지도에 선 때 (방장이 ROUND_TIMEOUT_MS 안에 고르지 않으면 손님들이 바란 길목으로 간다) */
  private mapSince = -1;
  /** 자리 → 바라는 길목 (지도를 떠나면 지운다) */
  private readonly wishes = new Map<number, number>();
  /** 이번 틱의 편지 뒤에 보낼 흐름 */
  private heldFlows: RunFlow[] = [];

  constructor(o: CoopOptions) {
    super(o, false);
    for (let s = 0; s < this.peers.length; s++) if (s !== this.slot && this.peers[s] !== '') this.actors.set(s, new RemoteActor(this.world, s));
    // 판이 열린 뒤 들어온 이는 돌려보낸다 (그쪽 대기실이 '가득 찼다'로 닫힌다)
    o.transport.onPeerJoin = (id) => {
      if (!this.isClosed) this.sendControl({ t: 'bye' }, id);
    };
  }

  protected frameKind(): typeof KIND_HOST {
    return KIND_HOST;
  }

  protected onFlow(f: RunFlow): void {
    // 단계 · 싸움이 닫힘(step)은 싸움의 틱 안에서 난다: 이 틱의 편지(마지막 줍기 · 쓰러짐) 뒤에 보낸다.
    // 손님은 이 말을 받으면 곧 싸움을 떠나므로, 앞서 온 편지를 모두 받아 적은 뒤에 넘어간다
    if (f.t === 'step' && this.heldFlows !== undefined) {
      this.heldFlows.push(f);
      return;
    }
    this.sendControl({ t: 'flow', f });
    if (f.t === 'go') this.doneSlots = new Set();
    else if (f.t === 'end') this.endedTogether = true;
  }

  protected control(c: Control, slot: number): void {
    switch (c.t) {
      case 'flow': {
        const f = c.f;
        if (f.t === 'done') {
          const run = this.run;
          if (f.n !== run.offerRound || (run.phase !== 'levelup' && run.phase !== 'offer')) return;
          this.doneSlots.add(slot);
          run.remoteDone(slot);
        } else if (f.t === 'wish') {
          if (this.run.phase === 'map') this.wishes.set(slot, f.id);
          this.events.wish?.(slot, f.id);
          this.sendControl({ t: 'wish', slot, id: f.id });
        }
        break;
      }
      case 'bye':
        // 전송이 곧 나감을 알린다 (peerGone)
        break;
      default:
        break;
    }
  }

  protected deliver(slot: number, f: Frame): void {
    if (f.kind !== KIND_GUEST) return;
    this.actors.get(slot)?.push(f);
    if (f.hits || f.takes || f.eaten) this.incoming.push({ slot, hits: f.hits, takes: f.takes, eaten: f.eaten });
  }

  /** 손님의 판정을 마저 처리한다 (이 틱의 일로 나간다) */
  protected stepRemote(): void {
    const w = this.world;
    for (const m of this.incoming) {
      if (m.eaten) w.applyEatenBullets(m.eaten);
      if (m.hits) {
        // 보고한 이의 자리가 맞는 것만 (남의 몫을 대신 보고하지 못하게)
        const own = m.hits.filter((h) => h.slot === m.slot);
        if (own.length > 0) w.applyRemoteHits(own);
      }
      if (m.takes) w.applyPickupTakes(m.slot, m.takes);
    }
    this.incoming = [];
  }

  protected afterStep(): void {}

  protected override holdsFlow(): boolean {
    return this.heldFlows.length > 0;
  }

  protected override tickSent(): void {
    this.sendHeld();
  }

  private sendHeld(): void {
    if (this.heldFlows.length === 0) return;
    const list = this.heldFlows;
    this.heldFlows = [];
    for (const f of list) this.sendControl({ t: 'flow', f });
  }

  protected body(): FrameBody {
    const w = this.world;
    const o = w.outbox;
    const b: FrameBody = {
      spawns: o.enemySpawns,
      deaths: o.enemyDeaths,
      enemyShots: o.enemyShots,
      shots: o.shots,
      enemyZones: o.enemyZones,
      zones: o.zones,
      strikes: o.strikes,
      pickupSpawns: o.pickupSpawns,
      pickupGone: o.pickupGone,
      flock: o.flockEvents,
      props: o.propBreaks,
      fx: o.fx,
      eaten: o.eatenBullets,
      zoneEnds: o.zoneEnds,
    };
    if (this.beat % SNAPSHOT_EVERY === 1 % SNAPSHOT_EVERY) {
      b.snap = this.snapshot();
      b.combat = w.combat;
      b.team = { xp: this.run.xp, level: this.run.level };
    }
    this.playerBody(b);
    return b;
  }

  /** 살아 있는 닭 전부를 전선의 꼴로 */
  private snapshot(): WireEnemy[] {
    const out = this.snapOut;
    let k = 0;
    for (const e of this.world.enemies) {
      if (e.dead) continue;
      let s = out[k];
      if (s === undefined) s = out[k] = { id: 0, x: 0, y: 0, hp: 0, anim: 'idle', facing: 1, leader: false, air: false, flee: false, status: 0, crow: 0 };
      s.id = e.id;
      s.x = e.x;
      s.y = e.y;
      s.hp = hpByte(e.hp, e.maxHp);
      s.anim = e.anim;
      s.facing = e.facing;
      s.leader = e.leader;
      s.air = e.airborne;
      s.flee = e.fleeT > 0;
      s.status = e.afflicted & 0xff;
      s.crow = crowByte(e.crow);
      if (e.lockImmune > 0) s.lock = e.lockImmune;
      else delete s.lock;
      const hk = e.def.headNumber;
      const hv = hk !== undefined ? e.data[hk] : undefined;
      if (typeof hv === 'number') s.head = hv;
      else delete s.head;
      const b = e.boss;
      if (b !== null) s.boss = { hp: e.hp, phase: b.phase, invuln: b.invuln, introT: b.introT, barkT: b.barkT, bark: b.bark };
      else delete s.boss;
      k++;
    }
    out.length = k;
    // 보낸 뒤에도 다음 스냅숏이 같은 객체를 쓰지 않게 얕게 떠서 건넨다
    return out.map((s) => ({ ...s }));
  }

  protected fightChanged(): void {
    this.incoming = [];
  }

  protected tickRun(now: number): void {
    const run = this.run;
    // 틱 뒤에 보내지 못한 흐름이 남았으면 (틱 뒤가 불리지 않았다) 지금 보낸다
    this.sendHeld();
    this.watchMap(now);
    const choosing = run.phase === 'levelup' || run.phase === 'offer';
    if (!choosing) {
      this.round = { n: -1, firstDone: -1, forcedAt: -1 };
      this.waitKey = '';
      return;
    }
    const n = run.offerRound;
    if (this.round.n !== n) this.round = { n, firstDone: -1, forcedAt: -1 };
    const hostDone = run.offer === null;
    if (this.round.firstDone < 0 && (hostDone || this.doneSlots.size > 0)) this.round.firstDone = now;
    if (this.round.firstDone >= 0 && this.round.forcedAt < 0 && now - this.round.firstDone >= ROUND_TIMEOUT_MS) {
      this.round.forcedAt = now;
      for (const s of run.waitingOn) {
        const peer = this.peerOf(s);
        if (peer !== '') this.sendControl({ t: 'force', n }, peer);
      }
      if (!hostDone) run.settleLocal();
    }
    if (run.offerRound === n && this.round.forcedAt >= 0 && now - this.round.forcedAt >= FORCE_GRACE_MS) {
      for (const s of run.waitingOn.slice()) run.remoteDone(s);
    }
    if (run.offerRound !== n || (run.phase !== 'levelup' && run.phase !== 'offer')) return;
    // 아직 고르는 자리를 손님들에게 보인다
    const slots = run.offer === null ? run.waitingOn.slice() : [this.slot, ...run.waitingOn];
    slots.sort((a, b) => a - b);
    const key = `${n}:${slots.join(',')}`;
    if (key !== this.waitKey) {
      this.waitKey = key;
      this.sendControl({ t: 'flow', f: { t: 'wait', n, slots } });
    }
  }

  /** 지도: 손님이 있는데 방장이 ROUND_TIMEOUT_MS 동안 길목을 고르지 않으면 가장 많이 바란 길목(없으면 봇의 고름)으로 간다 */
  private watchMap(now: number): void {
    const run = this.run;
    if (run.phase !== 'map' || !this.peers.some((p, s) => s !== this.slot && p !== '')) {
      this.mapSince = -1;
      if (run.phase !== 'map') this.wishes.clear();
      return;
    }
    if (this.mapSince < 0) this.mapSince = now;
    if (now - this.mapSince < ROUND_TIMEOUT_MS) return;
    this.mapSince = -1;
    const open = run.choices().map((n) => n.id);
    const votes = new Map<number, number>();
    for (const id of this.wishes.values()) if (open.indexOf(id) >= 0) votes.set(id, (votes.get(id) ?? 0) + 1);
    let best = -1;
    let top = 0;
    for (const id of open) {
      const v = votes.get(id) ?? 0;
      if (v > top) {
        top = v;
        best = id;
      }
    }
    if (best >= 0 && run.pickNode(best)) return;
    if (!pilotStep(run) && open.length > 0) run.pickNode(open[0]);
  }

  protected hostGone(_why: 'left' | 'lost'): void {
    // 방장 자신이 hostId 다: 일어나지 않는다
  }

  protected roomLost(reason: string): void {
    // 중계와 끊겼다: 손님들은 저마다 혼자 이어 가고, 방장도 혼자 마저 간다
    this.closed = true;
    this.dropAll();
    this.events.closed?.(reason);
  }
}

// ── 손님 ────────────────────────────────────────────────────────────────────

export class CoopGuest extends CoopPeer {
  readonly replica: HostReplica;
  private readonly hostSlot: number;
  /** 이 싸움을 이 기기가 시작한 때 (싸우지 않으면 -1) */
  private fightSince = -1;
  private away = false;
  /** 자리를 비운 방장의 편지가 다시 고르게 오기 시작한 때 (-1 아직) */
  private backSince = -1;

  constructor(o: CoopOptions) {
    super(o, true);
    this.hostSlot = Math.max(0, this.peers.indexOf(o.transport.hostId));
    this.replica = new HostReplica(this.world, this.hostSlot, {
      team: (t) => {
        this.run.xp = t.xp;
      },
      rtt: () => this.rtt.get(this.hostSlot) ?? null,
    });
    for (let s = 0; s < this.peers.length; s++) {
      if (s !== this.slot && s !== this.hostSlot && this.peers[s] !== '') this.actors.set(s, new RemoteActor(this.world, s));
    }
  }

  protected frameKind(): typeof KIND_GUEST {
    return KIND_GUEST;
  }

  protected onFlow(f: RunFlow): void {
    if (f.t !== 'done' && f.t !== 'wish') return;
    // 판을 만드는 동안(super 안)에도 불린다: 이 클래스의 필드는 아직 없을 수 있다
    const host = this.transport.hostId;
    if (this.peers.indexOf(host) >= 0) this.sendControl({ t: 'flow', f }, host);
  }

  protected control(c: Control, slot: number): void {
    if (slot !== this.hostSlot) return;
    switch (c.t) {
      case 'flow':
        if (c.f.t === 'end') this.endedTogether = true;
        if (c.f.t === 'step' && c.f.cleared) {
          // 싸움이 닫혔다: 손님은 곧 싸움을 떠난다. 앞서 온 이 싸움의 편지(마지막 줍기 · 쓰러짐)를 기다리지 않고 받아 적는다
          this.flushPending();
          this.replica.drain();
        }
        this.run.follow(c.f);
        break;
      case 'force':
        if (c.n === this.run.offerRound) this.run.settleLocal();
        break;
      case 'wish':
        this.events.wish?.(c.slot, c.id);
        break;
      default:
        break;
    }
  }

  protected deliver(slot: number, f: Frame): void {
    if (slot === this.hostSlot) {
      if (f.kind === KIND_HOST) this.replica.push(f);
      return;
    }
    if (f.kind !== KIND_GUEST) return;
    this.actors.get(slot)?.push(f);
    // 다른 손님이 맞은 닭의 탄: 이 기기의 복제본도 지운다
    if (f.eaten && f.eaten.length > 0) this.world.applyEatenBullets(f.eaten);
  }

  protected stepRemote(): void {
    this.replica.step();
  }

  protected afterStep(): void {
    this.replica.afterStep();
  }

  protected body(): FrameBody {
    const o = this.world.outbox;
    const b: FrameBody = {
      shots: o.shots,
      zones: o.zones,
      fx: o.fx,
      eaten: o.eatenBullets,
      hits: o.hits,
      takes: o.pickupTakes,
      zoneEnds: o.zoneEnds,
    };
    this.playerBody(b);
    return b;
  }

  protected fightChanged(): void {
    this.replica.reset();
  }

  protected tickRun(now: number): void {
    this.run.pumpFlows();
    this.watchHost(now);
  }

  /**
   * 싸우는 동안 방장의 편지가 HOST_AWAY_MS 넘게 끊기면 방장이 자리를 비운 것으로 본다
   * (숨긴 탭은 1분에 한 번쯤만 깨어 몰아 보낸다). 다시 HOST_BACK_MS 동안 고르게 오면 돌아온 것이다.
   */
  private watchHost(now: number): void {
    if (this.run.phase !== 'combat') {
      // 싸움을 떠났다 (방장의 말로만 떠난다): 알리지 않고 내려놓는다
      this.fightSince = -1;
      this.away = false;
      this.backSince = -1;
      return;
    }
    if (this.fightSince < 0) this.fightSince = now;
    const heard = Math.max(this.heardAt.get(this.hostSlot) ?? -Infinity, this.fightSince);
    if (!this.away) {
      if (now - heard > HOST_AWAY_MS) this.setAway(true);
      return;
    }
    if (now - heard > HOST_GAP_MS) this.backSince = -1;
    else if (this.backSince < 0) this.backSince = heard;
    else if (now - this.backSince >= HOST_BACK_MS) this.setAway(false);
  }

  private setAway(away: boolean): void {
    this.backSince = -1;
    if (this.away === away) return;
    this.away = away;
    this.events.hostAway?.(away);
  }

  /** 방장이 자리를 비웠다 (싸우는 동안 편지가 끊겼다) */
  get hostAway(): boolean {
    return this.away;
  }

  protected hostGone(why: 'left' | 'lost'): void {
    if (this.closed) return;
    this.closed = true;
    this.away = false;
    try {
      this.transport.close();
    } catch {
      /* 이미 닫혔다 */
    }
    // 판이 이미 끝났으면 이어 갈 것이 없다 (결과를 보는 중)
    if (this.run.result !== null) {
      this.events.closed?.(why === 'left' ? 'host-left' : 'lost');
      return;
    }
    this.events.hostLeft?.(this.run.handoff(), why);
  }

  protected roomLost(reason: string): void {
    // 방장이 나갔든 이 기기가 끊겼든, 손님은 이 길목부터 혼자 이어 간다
    this.hostGone(reason === 'host-left' ? 'left' : 'lost');
  }
}
