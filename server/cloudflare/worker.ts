/**
 * 함께하기 중계를 Cloudflare 에 올린다: Worker 하나 + 방마다 Durable Object 하나 + dist 의 정적 파일.
 *
 * 규약은 server/relay.ts 와 같다 (그 머리말을 본다). 웹소켓 경로 /relay, 첫 편지 {op:'create'} · {op:'join', room},
 * 글 편지 "받는이:내용" → "보낸이:내용", 이진 편지 [받는이 u8][내용] → [보낸이 u8][내용], 방장 1번, 넷까지,
 * 편지 하나 64 KiB, 1초에 120통, 방장이 나가면 {op:'closed', reason:'host-left'}.
 *
 * 다른 점:
 *  - 손님은 주소에 ?room=create · ?room=번호 를 붙여 온다 (src/net/transport.ts 의 withRoomHint).
 *    Worker 는 이것만 보고 방의 Durable Object 를 고른다. 말은 여전히 첫 편지가 한다.
 *  - 웹소켓 휴면 API 를 쓴다. 조용한 방은 잠들고 편지가 오면 깬다. 방 안의 번호와 방장 표시는
 *    소켓마다 붙인 쪽지(attachment)에 두어 잠들었다 깨도 남는다. {op:'ping'} 에는 깨지 않고 런타임이 {op:'pong'} 한다.
 *  - 프로토콜 수준의 ping 을 보낼 수 없으므로 15초마다 {op:'beat'} 를 보낸다 (손님은 모르는 op 를 지나친다).
 *    보내지 못한 연결은 나간 것으로 친다. 그 밖의 죽은 연결은 Cloudflare 가 닫을 때 정리한다.
 *  - /health 는 {ok, relay:'cloudflare'} 만 돌려준다 (방이 Durable Object 마다 흩어져 있어 셀 곳이 없다).
 *
 * 쓰는 것은 Workers 런타임뿐이다. 패키지를 더하지 않는다.
 */

const ROOM_LETTERS = 'BCDFGHJKMNPQRSTVWXZ';
const ROOM_CODE_LENGTH = 5;
const MAX_PEERS = 4;
const MAX_MESSAGE = 64 * 1024;
const MAX_RATE = 120;
const TO_HOST = 0;
const TO_ALL = 255;
const BEAT_MS = 15_000;
/** 새 방 번호가 이미 쓰이고 있으면 다시 뽑는 횟수 (19^5 ≈ 248만 가지라 거의 한 번에 된다) */
const CREATE_TRIES = 8;

const BEAT = JSON.stringify({ op: 'beat' });

export interface Env {
  ROOMS: DurableObjectNamespace;
  ASSETS: { fetch(req: Request): Promise<Response> };
}

type Intent = 'create' | 'join' | 'gone';

/** 소켓마다 붙여 두는 쪽지. id 0 = 아직 방에 들지 않았다 */
interface Tag {
  code: string;
  intent: Intent;
  id: number;
  host: boolean;
}

interface Member {
  ws: WebSocket;
  tag: Tag;
}

// ── Worker: 길을 나눈다 ──────────────────────────────────────────────────────

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;
    if (path === '/health') {
      return new Response(JSON.stringify({ ok: true, relay: 'cloudflare' }), {
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
    if (path === '/relay' || path === '/relay/') {
      if ((req.headers.get('Upgrade') ?? '').toLowerCase() !== 'websocket') {
        return new Response('websocket only', { status: 426, headers: { 'content-type': 'text/plain; charset=utf-8' } });
      }
      return connect(req, env, url.searchParams.get('room'));
    }
    return env.ASSETS.fetch(req);
  },
};

async function connect(req: Request, env: Env, hint: string | null): Promise<Response> {
  if (hint === 'create') {
    for (let i = 0; i < CREATE_TRIES; i++) {
      const res = await toRoom(req, env, makeRoomCode(), 'create');
      if (res.status !== 409) return res;
    }
    return refuse('bad');
  }
  const code = normalizeRoomCode(hint);
  if (code === null) return refuse(hint === null ? 'bad' : 'no-room');
  return toRoom(req, env, code, 'join');
}

function toRoom(req: Request, env: Env, code: string, intent: 'create' | 'join'): Promise<Response> {
  const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
  const headers = new Headers(req.headers);
  headers.set('X-Relay-Room', code);
  headers.set('X-Relay-Intent', intent);
  return stub.fetch(new Request(req.url, { method: 'GET', headers }));
}

/** 방을 고를 수 없는 연결: 받아 두고, 첫 편지에 실패를 알린다 (Node 중계와 같은 모양으로) */
function refuse(code: 'no-room' | 'bad'): Response {
  const pair = new WebSocketPair();
  const client = pair[0];
  const server = pair[1];
  server.accept();
  server.addEventListener('message', () => sendJson(server, { op: 'error', code }));
  return new Response(null, { status: 101, webSocket: client });
}

function makeRoomCode(): string {
  // 19 의 배수(247) 아래 바이트만 써서 글자마다 고르게 뽑는다
  let code = '';
  const buf = new Uint8Array(16);
  while (code.length < ROOM_CODE_LENGTH) {
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && code.length < ROOM_CODE_LENGTH; i++) {
      const b = buf[i]!;
      if (b < 247) code += ROOM_LETTERS[b % ROOM_LETTERS.length];
    }
  }
  return code;
}

/** 손님이 적은 방 번호를 고른다: 대문자로, 빈칸 · 붙임표 없이 (server/relay.ts 와 같다) */
function normalizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.replace(/[\s-]/g, '').toUpperCase();
  if (code.length !== ROOM_CODE_LENGTH) return null;
  for (const ch of code) if (ROOM_LETTERS.indexOf(ch) < 0) return null;
  return code;
}

// ── Durable Object: 방 하나 ─────────────────────────────────────────────────

export class RelayRoom {
  /** 잠들면 사라지는 것들: 쪽지 사본과 1초 창. 깨면 쪽지에서 다시 읽는다 */
  private readonly tags = new Map<WebSocket, Tag>();
  private readonly rate = new Map<WebSocket, { start: number; count: number }>();
  private nextId = 0;

  constructor(
    private readonly state: DurableObjectState,
    _env: Env,
  ) {
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair(JSON.stringify({ op: 'ping' }), JSON.stringify({ op: 'pong' })));
  }

  async fetch(req: Request): Promise<Response> {
    if ((req.headers.get('Upgrade') ?? '').toLowerCase() !== 'websocket') return new Response('websocket only', { status: 426 });
    const code = normalizeRoomCode(req.headers.get('X-Relay-Room')) ?? '';
    const intent: Intent = req.headers.get('X-Relay-Intent') === 'create' ? 'create' : 'join';
    // 이 번호를 이미 누가 만들었다(만드는 중이다): Worker 가 다른 번호를 뽑는다
    if (intent === 'create' && this.state.getWebSockets().some((ws) => this.tagOf(ws).intent === 'create')) {
      return new Response('taken', { status: 409 });
    }
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.state.acceptWebSocket(server);
    this.setTag(server, { code, intent, id: 0, host: false });
    if ((await this.state.storage.getAlarm()) === null) await this.state.storage.setAlarm(Date.now() + BEAT_MS);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws: WebSocket, msg: string | ArrayBuffer): void {
    const now = Date.now();
    let r = this.rate.get(ws);
    if (r === undefined) {
      r = { start: now, count: 0 };
      this.rate.set(ws, r);
    }
    if (now - r.start >= 1000) {
      r.start = now;
      r.count = 0;
    }
    if (++r.count > MAX_RATE) {
      sendJson(ws, { op: 'error', code: 'rate' });
      this.drop(ws, 1008, 'rate');
      return;
    }
    if (sizeOf(msg) > MAX_MESSAGE) {
      this.drop(ws, 1009, 'too big');
      return;
    }
    const me = this.tagOf(ws);
    if (typeof msg === 'string') {
      if (msg.charCodeAt(0) === 123 /* { */) {
        this.control(ws, me, msg);
        return;
      }
      const cut = msg.indexOf(':');
      if (cut <= 0 || me.id === 0) return;
      this.route(ws, msg.slice(0, cut), `${me.id}:${msg.slice(cut + 1)}`);
      return;
    }
    if (msg.byteLength < 1 || me.id === 0) return;
    const out = new Uint8Array(msg.byteLength);
    out.set(new Uint8Array(msg));
    const to = out[0]!;
    out[0] = me.id;
    this.route(ws, to === TO_HOST ? 'h' : to === TO_ALL ? '*' : String(to), out.buffer);
  }

  webSocketClose(ws: WebSocket, _code: number, _reason: string, _wasClean: boolean): void {
    this.drop(ws, 1000, '');
  }

  webSocketError(ws: WebSocket, _err: unknown): void {
    this.drop(ws, 1011, 'error');
  }

  /** 살아 있는 연결이 있는 동안만 15초마다 깬다 */
  async alarm(): Promise<void> {
    const list = this.state.getWebSockets();
    if (list.length === 0) return;
    for (const ws of list) {
      try {
        ws.send(BEAT);
      } catch {
        this.drop(ws, 1011, 'gone');
      }
    }
    await this.state.storage.setAlarm(Date.now() + BEAT_MS);
  }

  // ── 안쪽 ──

  private control(ws: WebSocket, me: Tag, text: string): void {
    let msg: { op?: unknown; room?: unknown };
    try {
      msg = JSON.parse(text) as typeof msg;
    } catch {
      sendJson(ws, { op: 'error', code: 'bad' });
      return;
    }
    switch (msg.op) {
      case 'create': {
        if (me.intent !== 'create' || me.id !== 0 || me.code === '') return sendJson(ws, { op: 'error', code: 'bad' });
        this.setTag(ws, { ...me, id: 1, host: true });
        this.nextId = 2;
        sendJson(ws, { op: 'room', room: me.code, self: '1', host: '1', peers: [] });
        return;
      }
      case 'join': {
        if (me.intent !== 'join' || me.id !== 0) return sendJson(ws, { op: 'error', code: 'bad' });
        const members = this.members();
        const host = members.find((m) => m.tag.host);
        if (normalizeRoomCode(msg.room) !== me.code || host === undefined) return sendJson(ws, { op: 'error', code: 'no-room' });
        if (members.length >= MAX_PEERS) return sendJson(ws, { op: 'error', code: 'full' });
        const id = this.freeId(members);
        if (id < 0) return sendJson(ws, { op: 'error', code: 'full' });
        this.setTag(ws, { ...me, id, host: false });
        sendJson(ws, { op: 'room', room: me.code, self: String(id), host: String(host.tag.id), peers: members.map((m) => String(m.tag.id)) });
        for (const m of members) sendJson(m.ws, { op: 'peer-join', id: String(id) });
        return;
      }
      case 'leave':
        this.leave(ws);
        return;
      case 'ping':
        sendJson(ws, { op: 'pong' });
        return;
      default:
        sendJson(ws, { op: 'error', code: 'bad' });
    }
  }

  /** to: 'h' 방장 · '*' 나 빼고 모두 · 번호 */
  private route(from: WebSocket, to: string, out: string | ArrayBuffer): void {
    const n = to === 'h' || to === '*' ? -1 : Number(to);
    for (const m of this.members()) {
      if (m.ws === from) continue;
      if (to === '*' || (to === 'h' ? m.tag.host : m.tag.id === n)) trySend(m.ws, out);
    }
  }

  /** 방 안의 번호 1..254. 나간 번호는 한 바퀴 돌고서야 다시 쓴다 (잠들었다 깨면 가장 큰 번호 다음부터) */
  private freeId(members: Member[]): number {
    const used = new Set(members.map((m) => m.tag.id));
    if (this.nextId < 1) this.nextId = (Math.max(1, ...used) % 254) + 1;
    for (let i = 0; i < 254; i++) {
      const id = ((this.nextId - 1 + i) % 254) + 1;
      if (!used.has(id)) {
        this.nextId = (id % 254) + 1;
        return id;
      }
    }
    return -1;
  }

  private leave(ws: WebSocket): void {
    const me = this.tagOf(ws);
    if (me.intent === 'gone') return;
    this.setTag(ws, { ...me, intent: 'gone', id: 0, host: false });
    if (me.id === 0) return;
    const rest = this.members();
    if (me.host) {
      for (const m of rest) {
        sendJson(m.ws, { op: 'closed', reason: 'host-left' });
        this.setTag(m.ws, { ...m.tag, intent: 'gone', id: 0, host: false });
      }
      this.nextId = 0;
      return;
    }
    for (const m of rest) sendJson(m.ws, { op: 'peer-leave', id: String(me.id) });
  }

  private drop(ws: WebSocket, code: number, reason: string): void {
    this.leave(ws);
    this.rate.delete(ws);
    this.tags.delete(ws);
    try {
      ws.close(code, reason);
    } catch {
      /* 이미 닫혔다 */
    }
  }

  private members(): Member[] {
    const out: Member[] = [];
    for (const ws of this.state.getWebSockets()) {
      const tag = this.tagOf(ws);
      if (tag.id !== 0) out.push({ ws, tag });
    }
    return out;
  }

  private tagOf(ws: WebSocket): Tag {
    let tag = this.tags.get(ws);
    if (tag === undefined) {
      const saved = ws.deserializeAttachment() as Partial<Tag> | null;
      tag = {
        code: typeof saved?.code === 'string' ? saved.code : '',
        intent: saved?.intent === 'create' || saved?.intent === 'join' ? saved.intent : 'gone',
        id: typeof saved?.id === 'number' ? saved.id : 0,
        host: saved?.host === true,
      };
      this.tags.set(ws, tag);
    }
    return tag;
  }

  private setTag(ws: WebSocket, tag: Tag): void {
    this.tags.set(ws, tag);
    ws.serializeAttachment(tag);
  }
}

function sendJson(ws: WebSocket, msg: object): void {
  trySend(ws, JSON.stringify(msg));
}

function trySend(ws: WebSocket, out: string | ArrayBuffer): void {
  try {
    ws.send(out);
  } catch {
    /* 닫히는 중이다. 닫힘 처리에서 정리한다 */
  }
}

function sizeOf(msg: string | ArrayBuffer): number {
  if (typeof msg !== 'string') return msg.byteLength;
  // UTF-8 로 한 글자는 많아야 3바이트(서로게이트 쌍은 두 칸에 4바이트)
  return msg.length * 3 <= MAX_MESSAGE ? msg.length : new TextEncoder().encode(msg).length;
}

// ── Workers 런타임의 타입 (패키지 없이 쓰는 만큼만) ─────────────────────────

declare global {
  interface DurableObjectId {
    toString(): string;
  }
  interface DurableObjectStub {
    fetch(req: Request): Promise<Response>;
  }
  interface DurableObjectNamespace {
    idFromName(name: string): DurableObjectId;
    get(id: DurableObjectId): DurableObjectStub;
  }
  interface DurableObjectState {
    acceptWebSocket(ws: WebSocket, tags?: string[]): void;
    getWebSockets(tag?: string): WebSocket[];
    setWebSocketAutoResponse(pair?: WebSocketRequestResponsePair): void;
    readonly storage: {
      getAlarm(): Promise<number | null>;
      setAlarm(at: number): Promise<void>;
    };
  }
  interface WebSocket {
    accept(): void;
    serializeAttachment(value: unknown): void;
    deserializeAttachment(): unknown;
  }
  interface ResponseInit {
    webSocket?: WebSocket | null;
  }
  class WebSocketPair {
    0: WebSocket;
    1: WebSocket;
  }
  class WebSocketRequestResponsePair {
    constructor(request: string, response: string);
  }
}
