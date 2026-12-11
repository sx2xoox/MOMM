/**
 * 전송: 편지를 남에게 건네는 일만 한다. 무엇을 보내는지는 모른다(protocol.ts 가 안다).
 *
 *  WsRelayTransport  중계 서버(server/relay.ts)에 웹소켓 하나로 붙는다.
 *  LoopbackTransport 한 프로세스 안의 가짜 방. 지연·흔들림을 흉내 내되 순서는 지킨다(시험용, 개발 도구용).
 *
 * 받는 이(to)를 비우면 나 빼고 모두에게 간다. 편지는 순서대로, 빠짐없이 간다(웹소켓이 그렇다).
 */
import { Rng } from '@/core/rng';

export type NetData = ArrayBuffer | string;

export interface Transport {
  /** 이 기기의 번호 (방 안에서만 뜻이 있다) */
  readonly selfId: string;
  /** 방장의 번호 */
  readonly hostId: string;
  /** 나를 뺀, 지금 방에 있는 사람들 */
  readonly peers: readonly string[];
  /** 방 번호 (가짜 방은 'LOOP') */
  readonly room: string;
  send(data: NetData, to?: string): void;
  onMessage: ((data: NetData, from: string) => void) | null;
  onPeerJoin: ((id: string) => void) | null;
  onPeerLeave: ((id: string) => void) | null;
  /** 방에서 떨어졌다. reason: 'host-left' · 'closed'(스스로 닫음) · 'lost'(연결이 끊김) · 'kicked' 따위 */
  onClose: ((reason: string) => void) | null;
  close(): void;
}

/** 중계 서버의 대답 가운데 실패 */
export type RelayError = 'unreachable' | 'timeout' | 'no-room' | 'full' | 'bad' | 'rate';

export class RelayFailure extends Error {
  constructor(readonly code: RelayError) {
    super(`[net] 중계: ${code}`);
  }
}

/** 이진 편지의 받는 이 바이트 "나 빼고 모두" (server/relay.ts 와 같다. 0 = 방장도 있지만 번호를 알므로 쓰지 않는다) */
const TO_ALL = 255;

// ── 중계 서버 ───────────────────────────────────────────────────────────────

export interface RelayConnectOptions {
  /** 방을 만든다 / 이 번호의 방에 들어간다 */
  room: 'create' | string;
  /** 이 안에 방에 들지 못하면 timeout (기본 5초) */
  timeoutMs?: number;
  /** 웹소켓 생성기 (Node 시험에서 ws 를 꽂는다). 기본은 전역 WebSocket */
  WebSocketImpl?: new (url: string) => WebSocket;
  /** 방에 든 뒤 조용함을 지켜보는 간격 (RelayWatch) */
  watch?: RelayWatch;
}

/**
 * 반쯤 열린 소켓 지키기: 끊긴 줄 모르는 웹소켓(중계가 멎었다, 길이 끊겼다)은 onclose 가 오지 않는다.
 * 아무것도 오지 않은 지 quietMs 이면 중계에 {op:'ping'} 을 묻고, 그 뒤 answerMs 안에 아무것도 오지 않으면 끊긴 것('lost')으로 본다.
 * Node 중계는 pong 으로, Cloudflare 중계는 잠든 채로도 같은 pong 으로 답한다. 판을 하는 동안은 기기끼리 1초마다 핑을 주고받아 묻는 일이 드물다.
 * 답을 받고서야 끊긴 것으로 보므로, 가려진 탭에서 타이머가 늦게 깨도 멀쩡한 연결을 끊지 않는다.
 */
export interface RelayWatch {
  /** 기본 5초. 0 이면 지켜보지 않는다 */
  quietMs?: number;
  /** 기본 5초 */
  answerMs?: number;
}

/** 중계에 묻는 말. Cloudflare 중계의 자동 응답은 이 글과 한 자도 다르지 않아야 답한다 */
const RELAY_PING = JSON.stringify({ op: 'ping' });
const relayNow = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);

/** 페이지 주소에서 중계 주소를 짓는다: http(s)://host/x → ws(s)://host/relay */
export function relayUrlFor(origin: string): string {
  const u = new URL(origin);
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
  u.pathname = '/relay';
  u.search = '';
  u.hash = '';
  return u.toString();
}

/**
 * 방 번호(또는 create)를 주소의 ?room= 에도 적는다. 말은 첫 편지({op:'create'|'join'})가 하고,
 * 이것은 길잡이다: Node 중계는 보지 않고, Cloudflare 중계(server/cloudflare)는 이것으로 방의 Durable Object 를 고른다.
 */
export function withRoomHint(url: string, room: string): string {
  try {
    const u = new URL(url);
    u.searchParams.set('room', room === 'create' ? 'create' : room.replace(/[\s-]/g, '').toUpperCase());
    return u.toString();
  } catch {
    return url;
  }
}

export function connectRelay(url: string, opts: RelayConnectOptions): Promise<WsRelayTransport> {
  const Impl = opts.WebSocketImpl ?? (typeof WebSocket === 'function' ? WebSocket : null);
  if (Impl === null) return Promise.reject(new RelayFailure('unreachable'));
  return new Promise((ok, fail) => {
    let ws: WebSocket;
    try {
      ws = new Impl(withRoomHint(url, opts.room));
    } catch {
      fail(new RelayFailure('unreachable'));
      return;
    }
    ws.binaryType = 'arraybuffer';
    let settled = false;
    const timer = setTimeout(() => finish(new RelayFailure('timeout')), opts.timeoutMs ?? 5000);
    const finish = (err: RelayFailure | null, t?: WsRelayTransport): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      ws.onopen = null;
      if (err) {
        ws.onmessage = null;
        ws.onclose = null;
        ws.onerror = null;
        try {
          ws.close();
        } catch {
          /* 이미 닫혔다 */
        }
        fail(err);
      } else ok(t!);
    };
    ws.onopen = () => {
      ws.send(JSON.stringify(opts.room === 'create' ? { op: 'create' } : { op: 'join', room: opts.room }));
    };
    ws.onerror = () => finish(new RelayFailure('unreachable'));
    ws.onclose = () => finish(new RelayFailure('unreachable'));
    ws.onmessage = (ev: MessageEvent) => {
      if (typeof ev.data !== 'string') return;
      let msg: { op?: string; code?: RelayError; room?: string; self?: string; host?: string; peers?: string[] };
      try {
        msg = JSON.parse(ev.data) as typeof msg;
      } catch {
        return;
      }
      if (msg.op === 'error') finish(new RelayFailure(msg.code ?? 'bad'));
      else if (msg.op === 'room') finish(null, new WsRelayTransport(ws, msg.room ?? '', msg.self ?? '', msg.host ?? '', msg.peers ?? [], opts.watch));
    };
  });
}

export class WsRelayTransport implements Transport {
  onMessage: ((data: NetData, from: string) => void) | null = null;
  onPeerJoin: ((id: string) => void) | null = null;
  onPeerLeave: ((id: string) => void) | null = null;
  onClose: ((reason: string) => void) | null = null;
  /** 보낸 바이트 (재기용) */
  bytesOut = 0;
  bytesIn = 0;

  private readonly list: string[];
  private closed = false;
  private closeReason: string | null = null;
  /** 마지막으로 무엇이든 받은 때 · 중계에 물은 때 (-1 묻지 않았다) */
  private heardAt = relayNow();
  private askedAt = -1;
  private watchTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly ws: WebSocket,
    readonly room: string,
    readonly selfId: string,
    readonly hostId: string,
    peers: string[],
    watch: RelayWatch = {},
  ) {
    this.list = peers.slice();
    ws.onmessage = (ev: MessageEvent) => this.receive(ev.data as ArrayBuffer | string);
    ws.onclose = () => this.end(this.closeReason ?? 'lost');
    ws.onerror = () => {
      /* onclose 가 뒤따른다 */
    };
    const quietMs = watch.quietMs ?? 5000;
    const answerMs = watch.answerMs ?? 5000;
    if (quietMs > 0) {
      this.watchTimer = setInterval(() => this.watchQuiet(quietMs, answerMs), Math.max(50, Math.min(1000, quietMs / 2, answerMs / 2)));
      // Node 에서는 이 타이머가 프로세스를 붙잡지 않게
      (this.watchTimer as { unref?: () => void }).unref?.();
    }
  }

  private watchQuiet(quietMs: number, answerMs: number): void {
    if (this.closed) return;
    const now = relayNow();
    if (this.askedAt >= 0) {
      if (this.heardAt >= this.askedAt) this.askedAt = -1;
      else if (now - this.askedAt >= answerMs) {
        // 물어도 답이 없다: 반쯤 열린 소켓이다
        this.closeReason = 'lost';
        try {
          this.ws.close();
        } catch {
          /* 이미 닫혔다 */
        }
        this.end('lost');
        return;
      } else return;
    }
    if (now - this.heardAt < quietMs || this.ws.readyState !== 1) return;
    this.askedAt = now;
    try {
      this.ws.send(RELAY_PING);
    } catch {
      /* 닫히는 중이다: onclose 가 뒤따른다 */
    }
  }

  get peers(): readonly string[] {
    return this.list;
  }

  send(data: NetData, to?: string): void {
    if (this.closed || this.ws.readyState !== 1) return;
    if (typeof data === 'string') {
      const line = `${to === undefined ? '*' : to}:${data}`;
      this.bytesOut += line.length;
      this.ws.send(line);
      return;
    }
    const out = new Uint8Array(data.byteLength + 1);
    out[0] = to === undefined ? TO_ALL : Number(to) & 0xff;
    out.set(new Uint8Array(data), 1);
    this.bytesOut += out.byteLength;
    this.ws.send(out.buffer);
  }

  close(): void {
    if (this.closed) return;
    this.closeReason = 'closed';
    try {
      if (this.ws.readyState === 1) this.ws.send(JSON.stringify({ op: 'leave' }));
      this.ws.close(1000);
    } catch {
      /* 이미 닫혔다 */
    }
    this.end('closed');
  }

  private receive(data: ArrayBuffer | string): void {
    if (this.closed) return;
    this.heardAt = relayNow();
    if (typeof data === 'string') {
      this.bytesIn += data.length;
      if (data.charCodeAt(0) === 123) {
        this.relayMessage(data);
        return;
      }
      const cut = data.indexOf(':');
      if (cut > 0) this.onMessage?.(data.slice(cut + 1), data.slice(0, cut));
      return;
    }
    const bytes = new Uint8Array(data);
    if (bytes.length < 1) return;
    this.bytesIn += bytes.length;
    this.onMessage?.(data.slice(1), String(bytes[0]));
  }

  private relayMessage(text: string): void {
    let msg: { op?: string; id?: string; reason?: string; code?: string };
    try {
      msg = JSON.parse(text) as typeof msg;
    } catch {
      return;
    }
    switch (msg.op) {
      case 'peer-join':
        if (msg.id && this.list.indexOf(msg.id) < 0) {
          this.list.push(msg.id);
          this.onPeerJoin?.(msg.id);
        }
        break;
      case 'peer-leave': {
        const i = msg.id ? this.list.indexOf(msg.id) : -1;
        if (i >= 0) {
          this.list.splice(i, 1);
          this.onPeerLeave?.(msg.id!);
        }
        break;
      }
      case 'closed':
        this.closeReason = msg.reason ?? 'closed';
        try {
          this.ws.close(1000);
        } catch {
          /* 이미 닫혔다 */
        }
        this.end(this.closeReason);
        break;
      case 'error':
        // 너무 잦게 보냈다: 중계가 곧 끊는다
        if (msg.code === 'rate') this.closeReason = 'rate';
        break;
    }
  }

  private end(reason: string): void {
    if (this.closed) return;
    this.closed = true;
    if (this.watchTimer !== null) clearInterval(this.watchTimer);
    this.watchTimer = null;
    this.list.length = 0;
    this.onClose?.(reason);
  }
}

// ── 가짜 방 ─────────────────────────────────────────────────────────────────

/** 가짜 방의 시계. 시험에서는 ManualScheduler 로 시간을 손으로 민다 */
export interface Scheduler {
  /** 밀리초 */
  now(): number;
  at(time: number, fn: () => void): void;
}

/** 손으로 미는 시계: advance(ms) 가 그 사이에 닿을 편지를 순서대로 건넨다 */
export class ManualScheduler implements Scheduler {
  private t = 0;
  private seq = 0;
  private readonly queue: Array<{ time: number; seq: number; fn: () => void }> = [];

  now(): number {
    return this.t;
  }

  at(time: number, fn: () => void): void {
    const item = { time: Math.max(time, this.t), seq: this.seq++, fn };
    // 대부분 끝에 붙는다: 뒤에서부터 자리를 찾는다
    let i = this.queue.length;
    while (i > 0 && (this.queue[i - 1].time > item.time || (this.queue[i - 1].time === item.time && this.queue[i - 1].seq > item.seq))) i--;
    this.queue.splice(i, 0, item);
  }

  advance(ms: number): void {
    const end = this.t + ms;
    while (this.queue.length > 0 && this.queue[0].time <= end) {
      const item = this.queue.shift()!;
      this.t = item.time;
      item.fn();
    }
    this.t = end;
  }

  get pending(): number {
    return this.queue.length;
  }
}

export const realScheduler = (): Scheduler => ({
  now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  at(time, fn) {
    setTimeout(fn, Math.max(0, time - this.now()));
  },
});

export interface LoopbackOptions {
  /** 한쪽 지연(ms) */
  latencyMs?: number;
  /** 지연에 더해지는 흔들림의 폭(ms). 순서는 지킨다 */
  jitterMs?: number;
  scheduler?: Scheduler;
  seed?: number;
  maxPeers?: number;
}

/** 한 프로세스 안의 방. connect() 가 처음 부른 쪽이 방장이다 */
export class LoopbackRoom {
  readonly scheduler: Scheduler;
  latencyMs: number;
  jitterMs: number;
  /** 보낸 바이트 (보낸 이 → 합계, 받는 이마다 따로 센다). 대역폭 재기용 */
  readonly bytes = new Map<string, number>();
  readonly messages = new Map<string, number>();
  /** 받은 바이트 (받는 이 → 합계) */
  readonly received = new Map<string, number>();

  private readonly members = new Map<string, LoopbackTransport>();
  private readonly lastAt = new Map<string, number>();
  private readonly rng: Rng;
  private nextId = 1;
  private hostId = '';
  private readonly maxPeers: number;

  constructor(opts: LoopbackOptions = {}) {
    this.scheduler = opts.scheduler ?? realScheduler();
    this.latencyMs = opts.latencyMs ?? 0;
    this.jitterMs = opts.jitterMs ?? 0;
    this.rng = new Rng(opts.seed ?? 1);
    this.maxPeers = opts.maxPeers ?? 4;
  }

  connect(): LoopbackTransport {
    if (this.members.size >= this.maxPeers) throw new Error('[net] 가짜 방이 꽉 찼다');
    const id = String(this.nextId++);
    if (this.hostId === '') this.hostId = id;
    const others = [...this.members.keys()];
    const t = new LoopbackTransport(this, id, this.hostId, others);
    this.members.set(id, t);
    for (const o of this.members.values()) if (o !== t) this.post(id, o.selfId, () => o.peerJoined(id));
    return t;
  }

  /** @internal */
  deliver(from: string, data: NetData, to: string | undefined): void {
    const copy = typeof data === 'string' ? data : data.slice(0);
    const size = typeof data === 'string' ? data.length : data.byteLength;
    for (const [id, m] of this.members) {
      if (id === from || (to !== undefined && to !== id)) continue;
      this.bytes.set(from, (this.bytes.get(from) ?? 0) + size);
      this.messages.set(from, (this.messages.get(from) ?? 0) + 1);
      this.received.set(id, (this.received.get(id) ?? 0) + size);
      this.post(from, id, () => m.received(copy, from));
    }
  }

  /** @internal */
  leave(t: LoopbackTransport): void {
    if (!this.members.delete(t.selfId)) return;
    const hostGone = t.selfId === this.hostId;
    for (const o of [...this.members.values()]) {
      if (hostGone) {
        this.members.delete(o.selfId);
        this.post(t.selfId, o.selfId, () => o.ended('host-left'));
      } else {
        this.post(t.selfId, o.selfId, () => o.peerLeft(t.selfId));
      }
    }
  }

  /** 편지 하나를 (보낸 이, 받는 이) 길의 순서를 지켜 건넨다 */
  private post(from: string, to: string, fn: () => void): void {
    const now = this.scheduler.now();
    const key = `${from}>${to}`;
    let at = now + this.latencyMs + (this.jitterMs > 0 ? this.rng.next() * this.jitterMs : 0);
    const last = this.lastAt.get(key) ?? 0;
    if (at < last) at = last;
    this.lastAt.set(key, at);
    this.scheduler.at(at, fn);
  }
}

export class LoopbackTransport implements Transport {
  onMessage: ((data: NetData, from: string) => void) | null = null;
  onPeerJoin: ((id: string) => void) | null = null;
  onPeerLeave: ((id: string) => void) | null = null;
  onClose: ((reason: string) => void) | null = null;
  readonly room = 'LOOP';

  private readonly list: string[];
  private open = true;

  constructor(
    private readonly hub: LoopbackRoom,
    readonly selfId: string,
    readonly hostId: string,
    peers: string[],
  ) {
    this.list = peers.slice();
  }

  get peers(): readonly string[] {
    return this.list;
  }

  get isOpen(): boolean {
    return this.open;
  }

  send(data: NetData, to?: string): void {
    if (!this.open) return;
    this.hub.deliver(this.selfId, data, to);
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.hub.leave(this);
    this.list.length = 0;
    this.onClose?.('closed');
  }

  /** @internal */
  received(data: NetData, from: string): void {
    if (this.open) this.onMessage?.(data, from);
  }

  /** @internal */
  peerJoined(id: string): void {
    if (!this.open || this.list.indexOf(id) >= 0) return;
    this.list.push(id);
    this.onPeerJoin?.(id);
  }

  /** @internal */
  peerLeft(id: string): void {
    const i = this.list.indexOf(id);
    if (!this.open || i < 0) return;
    this.list.splice(i, 1);
    this.onPeerLeave?.(id);
  }

  /** @internal */
  ended(reason: string): void {
    if (!this.open) return;
    this.open = false;
    this.list.length = 0;
    this.onClose?.(reason);
  }
}
