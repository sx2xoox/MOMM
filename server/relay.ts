/**
 * 함께하기 중계 서버. 방을 만들고, 들어오고, 편지를 나른다. 게임은 모른다.
 *
 *   npm run relay                 중계만 (PORT, 기본 8787)
 *   npm run serve                 빌드한 게임(dist)도 같은 포트로 내준다 (--static dist)
 *
 * 규약 (웹소켓 하나, 경로 /relay):
 *  글 편지 가운데 '{' 로 시작하는 것은 중계 서버와의 말이다.
 *   손님 → 서버  {op:'create'} · {op:'join', room} · {op:'leave'}
 *   서버 → 손님  {op:'room', room, self, host, peers} · {op:'peer-join', id} · {op:'peer-leave', id}
 *               {op:'closed', reason} · {op:'error', code}
 *  나머지는 나를 편지다. 받는 이를 앞에 붙여 보내면, 보낸 이를 앞에 붙여 건네준다.
 *   이진  [받는 이 u8][내용] → [보낸 이 u8][내용]       받는 이: 0 = 방장, 255 = 나 빼고 모두, 그 밖 = 그 사람
 *   글    "h:내용" · "*:내용" · "3:내용" → "1:내용"
 *  방 번호는 홀소리를 뺀 헷갈리지 않는 글자 다섯. 방장(만든 사람)이 1번, 들어오는 차례로 2, 3, 4.
 *  한 방에 넷까지. 방장이 나가면 방이 닫히고 남은 사람에게 알린다.
 *  연결마다: 편지 하나 64 KiB, 1초에 120통을 넘으면 끊는다. 20초 동안 아무 소식이 없으면 끊는다.
 *
 * 쓰는 것은 ws 와 Node 기본 모듈뿐이다.
 */
import { randomInt } from 'node:crypto';
import { createReadStream, statSync, type Stats } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WebSocket, WebSocketServer, type RawData } from 'ws';

/** 헷갈리기 쉬운 L 과 반홀소리 Y 도 뺐다 */
export const ROOM_LETTERS = 'BCDFGHJKMNPQRSTVWXZ';
export const ROOM_CODE_LENGTH = 5;
export const MAX_PEERS = 4;
export const MAX_MESSAGE = 64 * 1024;
export const MAX_RATE = 120;
export const TO_HOST = 0;
export const TO_ALL = 255;

export interface RelayOptions {
  port?: number;
  host?: string;
  /** 빌드한 게임을 내줄 폴더 (없으면 중계만) */
  staticDir?: string | null;
  /** 살아 있는지 묻는 간격 (기본 5초) */
  heartbeatMs?: number;
  /** 이만큼 소식이 없으면 끊는다 (기본 20초) */
  timeoutMs?: number;
  /** 1초에 받는 편지 한도 (기본 120) */
  maxRate?: number;
  log?: (line: string) => void;
}

export interface Relay {
  readonly server: Server;
  readonly port: number;
  /** 지금 열린 방 수 · 연결 수 */
  stats(): { rooms: number; peers: number };
  close(): Promise<void>;
}

interface Peer {
  ws: WebSocket;
  id: number;
  room: Room | null;
  lastSeen: number;
  windowStart: number;
  windowCount: number;
}

interface Room {
  code: string;
  host: Peer;
  peers: Map<number, Peer>;
  nextId: number;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

export function mimeOf(path: string): string {
  return MIME[extname(path).toLowerCase()] ?? 'application/octet-stream';
}

export function makeRoomCode(taken: (code: string) => boolean): string {
  for (;;) {
    let code = '';
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += ROOM_LETTERS[randomInt(ROOM_LETTERS.length)];
    if (!taken(code)) return code;
  }
}

/** 손님이 적은 방 번호를 고른다: 대문자로, 빈칸 · 붙임표 없이 */
export function normalizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.replace(/[\s-]/g, '').toUpperCase();
  if (code.length !== ROOM_CODE_LENGTH) return null;
  for (const ch of code) if (ROOM_LETTERS.indexOf(ch) < 0) return null;
  return code;
}

export function startRelay(opts: RelayOptions = {}): Promise<Relay> {
  const heartbeatMs = opts.heartbeatMs ?? 5000;
  const timeoutMs = opts.timeoutMs ?? 20000;
  const maxRate = opts.maxRate ?? MAX_RATE;
  const log = opts.log ?? (() => {});
  const staticRoot = opts.staticDir ? resolve(opts.staticDir) : null;
  const rooms = new Map<string, Room>();
  const peers = new Set<Peer>();

  const server = createServer((req, res) => handleHttp(req, res));
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE });

  server.on('upgrade', (req, socket, head) => {
    const path = (req.url ?? '/').split('?')[0];
    if (path !== '/relay' && path !== '/relay/' && path !== '/') {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  wss.on('connection', (ws: WebSocket) => {
    const now = Date.now();
    const peer: Peer = { ws, id: 0, room: null, lastSeen: now, windowStart: now, windowCount: 0 };
    peers.add(peer);
    ws.on('pong', () => {
      peer.lastSeen = Date.now();
    });
    ws.on('message', (data: RawData, isBinary: boolean) => onMessage(peer, data, isBinary));
    ws.on('close', () => drop(peer));
    ws.on('error', () => drop(peer));
  });

  const beat = setInterval(() => {
    const now = Date.now();
    for (const p of peers) {
      if (now - p.lastSeen > timeoutMs) {
        log(`[relay] 소식 없음: ${p.room?.code ?? '-'}#${p.id}`);
        p.ws.terminate();
        drop(p);
        continue;
      }
      if (p.ws.readyState === WebSocket.OPEN) p.ws.ping();
    }
  }, heartbeatMs);

  function sendJson(p: Peer, msg: object): void {
    if (p.ws.readyState === WebSocket.OPEN) p.ws.send(JSON.stringify(msg));
  }

  function onMessage(p: Peer, data: RawData, isBinary: boolean): void {
    const now = Date.now();
    p.lastSeen = now;
    if (now - p.windowStart >= 1000) {
      p.windowStart = now;
      p.windowCount = 0;
    }
    if (++p.windowCount > maxRate) {
      log(`[relay] 너무 잦다: ${p.room?.code ?? '-'}#${p.id}`);
      sendJson(p, { op: 'error', code: 'rate' });
      p.ws.close(1008, 'rate');
      drop(p);
      return;
    }
    const buf = toBuffer(data);
    if (!isBinary) {
      const text = buf.toString('utf8');
      if (text.charCodeAt(0) === 123 /* { */) {
        control(p, text);
        return;
      }
      const cut = text.indexOf(':');
      if (cut <= 0 || p.room === null) return;
      route(p, text.slice(0, cut), (from) => `${from}:${text.slice(cut + 1)}`, false);
      return;
    }
    if (buf.length < 1 || p.room === null) return;
    const to = buf[0];
    const body = buf.subarray(1);
    route(
      p,
      to === TO_HOST ? 'h' : to === TO_ALL ? '*' : String(to),
      (from) => {
        const out = Buffer.allocUnsafe(body.length + 1);
        out[0] = from;
        body.copy(out, 1);
        return out;
      },
      true,
    );
  }

  /** to: 'h' 방장 · '*' 나 빼고 모두 · 번호 */
  function route(p: Peer, to: string, wrap: (from: number) => string | Buffer, binary: boolean): void {
    const room = p.room!;
    const out = wrap(p.id);
    const deliver = (q: Peer): void => {
      if (q !== p && q.ws.readyState === WebSocket.OPEN) q.ws.send(out, { binary });
    };
    if (to === '*') {
      for (const q of room.peers.values()) deliver(q);
    } else if (to === 'h') {
      deliver(room.host);
    } else {
      const q = room.peers.get(Number(to));
      if (q) deliver(q);
    }
  }

  function control(p: Peer, text: string): void {
    let msg: { op?: unknown; room?: unknown };
    try {
      msg = JSON.parse(text) as typeof msg;
    } catch {
      sendJson(p, { op: 'error', code: 'bad' });
      return;
    }
    switch (msg.op) {
      case 'create': {
        if (p.room !== null) return sendJson(p, { op: 'error', code: 'bad' });
        const code = makeRoomCode((c) => rooms.has(c));
        const room: Room = { code, host: p, peers: new Map(), nextId: 1 };
        p.id = room.nextId++;
        p.room = room;
        room.peers.set(p.id, p);
        rooms.set(code, room);
        log(`[relay] 방 ${code} 열림`);
        sendJson(p, { op: 'room', room: code, self: String(p.id), host: String(p.id), peers: [] });
        return;
      }
      case 'join': {
        if (p.room !== null) return sendJson(p, { op: 'error', code: 'bad' });
        const code = normalizeRoomCode(msg.room);
        const room = code !== null ? rooms.get(code) : undefined;
        if (!room) return sendJson(p, { op: 'error', code: 'no-room' });
        if (room.peers.size >= MAX_PEERS) return sendJson(p, { op: 'error', code: 'full' });
        p.id = freeId(room);
        p.room = room;
        const others = [...room.peers.keys()].map(String);
        room.peers.set(p.id, p);
        sendJson(p, { op: 'room', room: room.code, self: String(p.id), host: String(room.host.id), peers: others });
        for (const q of room.peers.values()) if (q !== p) sendJson(q, { op: 'peer-join', id: String(p.id) });
        return;
      }
      case 'leave':
        leave(p);
        return;
      case 'ping':
        sendJson(p, { op: 'pong' });
        return;
      default:
        sendJson(p, { op: 'error', code: 'bad' });
    }
  }

  /** 방 안의 번호 1..254 (이진 편지의 한 바이트에 들고, 255 는 "모두"). 나간 번호는 한 바퀴 돌고서야 다시 쓴다 */
  function freeId(room: Room): number {
    for (let i = 0; i < 254; i++) {
      const id = ((room.nextId - 1 + i) % 254) + 1;
      if (!room.peers.has(id)) {
        room.nextId = (id % 254) + 1;
        return id;
      }
    }
    return -1;
  }

  function leave(p: Peer): void {
    const room = p.room;
    if (room === null) return;
    p.room = null;
    room.peers.delete(p.id);
    if (room.host === p) {
      rooms.delete(room.code);
      log(`[relay] 방 ${room.code} 닫힘 (방장이 나갔다)`);
      for (const q of room.peers.values()) {
        q.room = null;
        sendJson(q, { op: 'closed', reason: 'host-left' });
      }
      room.peers.clear();
      return;
    }
    for (const q of room.peers.values()) sendJson(q, { op: 'peer-leave', id: String(p.id) });
  }

  function drop(p: Peer): void {
    if (!peers.has(p)) return;
    peers.delete(p);
    leave(p);
  }

  function handleHttp(req: IncomingMessage, res: ServerResponse): void {
    let path: string;
    try {
      path = decodeURIComponent((req.url ?? '/').split('?')[0]);
    } catch {
      res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('bad path');
      return;
    }
    if (path === '/health') {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ok: true, rooms: rooms.size, peers: peers.size }));
      return;
    }
    if (staticRoot === null || (req.method !== 'GET' && req.method !== 'HEAD')) {
      res.writeHead(staticRoot === null ? 404 : 405, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(staticRoot === null ? 'relay only' : 'method');
      return;
    }
    const file = staticFile(staticRoot, path);
    if (file === null) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('not found');
      return;
    }
    res.writeHead(200, {
      'content-type': mimeOf(file.path),
      'content-length': String(file.size),
      // 이름에 해시가 붙은 묶음은 오래 두고, index.html 은 늘 새로 읽는다
      'cache-control': /[.-][A-Za-z0-9_-]{8,}\.(js|css|woff2?)$/.test(file.path) ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    createReadStream(file.path).pipe(res);
  }

  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(opts.port ?? 8787, opts.host, () => {
      server.off('error', fail);
      const addr = server.address();
      const port = typeof addr === 'object' && addr !== null ? addr.port : (opts.port ?? 8787);
      ok({
        server,
        port,
        stats: () => ({ rooms: rooms.size, peers: peers.size }),
        close: () =>
          new Promise<void>((done) => {
            clearInterval(beat);
            for (const p of peers) p.ws.terminate();
            peers.clear();
            rooms.clear();
            wss.close();
            server.close(() => done());
            server.closeAllConnections?.();
          }),
      });
    });
  });
}

/** 정적 파일: 폴더 밖으로 나가지 못하게 하고, 확장자 없는 길은 index.html 로 */
function staticFile(root: string, urlPath: string): { path: string; size: number } | null {
  const rel = normalize(urlPath).replace(/^([/\\])+/, '');
  let path = join(root, rel);
  if (path !== root && !path.startsWith(root + sep)) return null;
  const st = statOf(path);
  if (st?.isDirectory()) path = join(path, 'index.html');
  else if (st === null) {
    if (extname(rel) !== '') return null;
    path = join(root, 'index.html');
  }
  const f = statOf(path);
  return f !== null && f.isFile() ? { path, size: f.size } : null;
}

function statOf(path: string): Stats | null {
  try {
    return statSync(path);
  } catch {
    return null;
  }
}

function toBuffer(data: RawData): Buffer {
  if (Buffer.isBuffer(data)) return data;
  if (Array.isArray(data)) return Buffer.concat(data);
  return Buffer.from(data as ArrayBuffer);
}

// ── 명령줄 ──────────────────────────────────────────────────────────────────

function main(argv: string[]): void {
  let staticDir: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--static') staticDir = argv[++i] ?? null;
  }
  const port = Number(process.env.PORT ?? 8787);
  startRelay({ port: Number.isFinite(port) ? port : 8787, staticDir, log: (l) => console.log(l) }).then(
    (r) => {
      const where = `http://localhost:${r.port}`;
      console.log(staticDir ? `[relay] 게임과 중계: ${where}  (중계: ${where.replace('http', 'ws')}/relay)` : `[relay] 중계: ${where.replace('http', 'ws')}/relay`);
    },
    (err: unknown) => {
      console.error('[relay] 띄우지 못했다', err);
      process.exit(1);
    },
  );
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(resolve(entry)).href) main(process.argv.slice(2));
