import { afterEach, describe, expect, it } from 'vitest';
import { request } from 'node:http';
import { resolve } from 'node:path';
import WebSocket from 'ws';
import { makeRoomCode, MAX_MESSAGE, mimeOf, normalizeRoomCode, ROOM_LETTERS, startRelay, type Relay, type RelayOptions } from '../../server/relay';
import { connectRelay, RelayFailure, relayUrlFor, type NetData, type WsRelayTransport } from '@/net/transport';

const Impl = WebSocket as unknown as new (url: string) => globalThis.WebSocket;

let relay: Relay | null = null;
const open: WsRelayTransport[] = [];

afterEach(async () => {
  for (const t of open.splice(0)) t.close();
  await relay?.close();
  relay = null;
});

async function boot(o: RelayOptions = {}): Promise<string> {
  relay = await startRelay({ port: 0, host: '127.0.0.1', ...o });
  return `ws://127.0.0.1:${relay.port}/relay`;
}

async function join(url: string, room: string): Promise<WsRelayTransport> {
  const t = await connectRelay(url, { room, WebSocketImpl: Impl, timeoutMs: 2000 });
  open.push(t);
  return t;
}

/** 받은 편지를 모은다 */
function inbox(t: WsRelayTransport): Array<{ data: NetData; from: string }> {
  const got: Array<{ data: NetData; from: string }> = [];
  t.onMessage = (data, from) => got.push({ data, from });
  return got;
}

async function until(cond: () => boolean, ms = 2000): Promise<void> {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error('기다리다 지쳤다');
    await new Promise((r) => setTimeout(r, 5));
  }
}

const bytes = (...b: number[]): ArrayBuffer => new Uint8Array(b).buffer;
const arr = (d: NetData): number[] => (typeof d === 'string' ? [] : [...new Uint8Array(d)]);

function get(port: number, path: string): Promise<{ status: number; type: string; body: string }> {
  return new Promise((ok, fail) => {
    const req = request({ host: '127.0.0.1', port, path, method: 'GET' }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c: string) => (body += c));
      res.on('end', () => ok({ status: res.statusCode ?? 0, type: String(res.headers['content-type'] ?? ''), body }));
    });
    req.on('error', fail);
    req.end();
  });
}

describe('relay: 방 번호', () => {
  it('모음 없는, 헷갈리지 않는 글자 다섯', () => {
    expect(ROOM_LETTERS).not.toMatch(/[AEIOUYLO01]/);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const c = makeRoomCode((x) => seen.has(x));
      expect(c).toMatch(new RegExp(`^[${ROOM_LETTERS}]{5}$`));
      expect(seen.has(c)).toBe(false);
      seen.add(c);
    }
    expect(normalizeRoomCode(' bcd-fg ')).toBe('BCDFG');
    expect(normalizeRoomCode('BCDF')).toBeNull();
    expect(normalizeRoomCode('ABCDE')).toBeNull();
    expect(normalizeRoomCode(42)).toBeNull();
  });
});

describe('relay: 세 손으로', () => {
  it('만들기 · 들기 · 방장에게 · 모두에게 · 하나에게 (이진 · 글)', async () => {
    const url = await boot();
    const host = await join(url, 'create');
    expect(host.room).toMatch(/^[A-Z]{5}$/);
    expect(host.selfId).toBe(host.hostId);
    const joined: string[] = [];
    host.onPeerJoin = (id) => joined.push(id);

    const a = await join(url, host.room.toLowerCase());
    const b = await join(url, host.room);
    expect(a.hostId).toBe(host.selfId);
    expect(a.peers).toEqual([host.selfId]);
    expect(b.peers).toEqual([host.selfId, a.selfId]);
    await until(() => joined.length === 2);
    expect(joined).toEqual([a.selfId, b.selfId]);
    expect([...host.peers]).toEqual([a.selfId, b.selfId]);

    const hIn = inbox(host);
    const aIn = inbox(a);
    const bIn = inbox(b);

    // 손님 → 방장
    a.send(bytes(1, 2, 3), a.hostId);
    a.send('{"v":1,"t":"bye"}', a.hostId);
    // 방장 → 모두 (나는 빼고)
    host.send(bytes(9, 9));
    host.send('모두에게');
    // 방장 → 하나
    host.send(bytes(7), b.selfId);
    host.send('너에게', b.selfId);
    // 손님 → 손님
    b.send(bytes(5), a.selfId);

    await until(() => hIn.length === 2 && aIn.length === 3 && bIn.length === 4);
    expect(hIn.map((m) => m.from)).toEqual([a.selfId, a.selfId]);
    expect(arr(hIn[0].data)).toEqual([1, 2, 3]);
    expect(hIn[1].data).toBe('{"v":1,"t":"bye"}');
    expect(aIn.map((m) => [m.from, typeof m.data === 'string' ? m.data : arr(m.data)])).toEqual([
      [host.selfId, [9, 9]],
      [host.selfId, '모두에게'],
      [b.selfId, [5]],
    ]);
    expect(bIn.map((m) => [m.from, typeof m.data === 'string' ? m.data : arr(m.data)])).toEqual([
      [host.selfId, [9, 9]],
      [host.selfId, '모두에게'],
      [host.selfId, [7]],
      [host.selfId, '너에게'],
    ]);
    expect(host.bytesOut).toBeGreaterThan(0);
    expect(a.bytesIn).toBeGreaterThan(0);
    expect(relay!.stats()).toEqual({ rooms: 1, peers: 3 });
  });

  it('없는 방 · 가득 찬 방', async () => {
    const url = await boot();
    await expect(join(url, 'ZZZZZ')).rejects.toMatchObject({ code: 'no-room' });
    const host = await join(url, 'create');
    await join(url, host.room);
    await join(url, host.room);
    await join(url, host.room);
    const fifth = join(url, host.room);
    await expect(fifth).rejects.toBeInstanceOf(RelayFailure);
    await expect(fifth).rejects.toMatchObject({ code: 'full' });
  });

  it('손님이 나가면 남은 이에게 알리고, 방장이 나가면 방이 닫힌다', async () => {
    const url = await boot();
    const host = await join(url, 'create');
    const a = await join(url, host.room);
    const b = await join(url, host.room);
    const left: string[] = [];
    host.onPeerLeave = (id) => left.push(id);
    const aLeft: string[] = [];
    a.onPeerLeave = (id) => aLeft.push(id);
    b.close();
    await until(() => left.length === 1 && aLeft.length === 1);
    expect(left).toEqual([b.selfId]);
    expect(host.peers).toEqual([a.selfId]);

    let why = '';
    a.onClose = (r) => (why = r);
    host.close();
    await until(() => why !== '');
    expect(why).toBe('host-left');
    await until(() => relay!.stats().rooms === 0);
    // 닫힌 방에는 들 수 없다
    await expect(join(url, host.room)).rejects.toMatchObject({ code: 'no-room' });
  });

  it('64 KiB 를 넘는 편지는 끊는다', async () => {
    const url = await boot();
    const host = await join(url, 'create');
    const a = await join(url, host.room);
    const hIn = inbox(host);
    a.send(new Uint8Array(MAX_MESSAGE - 1).buffer, a.hostId); // 받는 이 바이트를 더해 딱 64 KiB
    await until(() => hIn.length === 1);
    expect((hIn[0].data as ArrayBuffer).byteLength).toBe(MAX_MESSAGE - 1);
    let why = '';
    a.onClose = (r) => (why = r);
    const left: string[] = [];
    host.onPeerLeave = (id) => left.push(id);
    a.send(new Uint8Array(MAX_MESSAGE).buffer, a.hostId);
    await until(() => why !== '' && left.length === 1);
    expect(why).toBe('lost');
    expect(hIn.length).toBe(1);
  });

  it('1초에 120 통을 넘기면 끊는다', async () => {
    const url = await boot();
    const host = await join(url, 'create');
    const a = await join(url, host.room);
    const hIn = inbox(host);
    let why = '';
    a.onClose = (r) => (why = r);
    for (let i = 0; i < 100; i++) a.send(bytes(i), a.hostId);
    await until(() => hIn.length === 100);
    expect(why).toBe('');
    for (let i = 0; i < 40; i++) a.send(bytes(i), a.hostId);
    await until(() => why !== '');
    expect(why).toBe('rate');
    expect(hIn.length).toBeLessThanOrEqual(120);
  });

  it('숨이 멎은 연결은 끊는다 (심장 박동)', async () => {
    const url = await boot({ heartbeatMs: 30, timeoutMs: 150 });
    const host = await join(url, 'create');
    // 핑에 대답하지 않는 손님
    const mute = new WebSocket(url, { autoPong: false });
    await new Promise<void>((ok) => mute.once('open', () => ok()));
    mute.send(JSON.stringify({ op: 'join', room: host.room }));
    const left: string[] = [];
    host.onPeerLeave = (id) => left.push(id);
    await until(() => left.length === 1, 3000);
    // 대답하는 방장은 남는다
    expect(relay!.stats()).toEqual({ rooms: 1, peers: 1 });
    mute.terminate();
  });

  it('잘못된 제어 편지에는 bad 로 답하고, 방 밖의 편지는 버린다', async () => {
    const url = await boot();
    const raw = new WebSocket(url);
    const got: string[] = [];
    raw.on('message', (d: Buffer) => got.push(d.toString('utf8')));
    await new Promise<void>((ok) => raw.once('open', () => ok()));
    raw.send('{nope');
    raw.send(JSON.stringify({ op: 'dance' }));
    raw.send(Buffer.from([0, 1, 2]));
    raw.send('*:hello');
    raw.send(JSON.stringify({ op: 'ping' }));
    await until(() => got.length === 3);
    expect(got.map((s) => (JSON.parse(s) as { op: string; code?: string }).code ?? (JSON.parse(s) as { op: string }).op)).toEqual(['bad', 'bad', 'pong']);
    raw.terminate();
  });
});

describe('relay: http', () => {
  it('/health · 정적 파일 · 폴더 밖은 막는다', async () => {
    await boot({ staticDir: resolve(__dirname, '../..') });
    const port = relay!.port;
    const health = await get(port, '/health');
    expect(health.status).toBe(200);
    expect(JSON.parse(health.body)).toMatchObject({ ok: true, rooms: 0, peers: 0 });
    const index = await get(port, '/');
    expect(index.status).toBe(200);
    expect(index.type).toContain('text/html');
    const spa = await get(port, '/some/where');
    expect(spa.status).toBe(200);
    expect(spa.body).toBe(index.body);
    // 폴더 밖의 길은 폴더 안으로 접힌다 (없는 것은 첫 화면)
    expect((await get(port, '/%2e%2e/%2e%2e/etc/passwd')).body).toBe(index.body);
    expect((await get(port, '/nope.js')).status).toBe(404);
    expect((await get(port, '/%E0%A4%A')).status).toBe(400);
    expect(mimeOf('a/b.js')).toContain('javascript');
    expect(mimeOf('x.unknown')).toBe('application/octet-stream');
  });

  it('정적 폴더 밖의 파일은 내주지 않는다', async () => {
    await boot({ staticDir: resolve(__dirname, '../../server') });
    const port = relay!.port;
    expect((await get(port, '/relay.ts')).status).toBe(200);
    for (const path of ['/%2e%2e/package.json', '/..%2fpackage.json', '/a/%2e%2e/%2e%2e/package.json']) {
      const r = await get(port, path);
      expect(r.status).toBe(404);
      expect(r.body).not.toContain('"scripts"');
    }
  });

  it('정적 폴더가 없으면 중계만', async () => {
    await boot();
    expect((await get(relay!.port, '/')).status).toBe(404);
    expect((await get(relay!.port, '/health')).status).toBe(200);
  });

  it('페이지 주소에서 중계 주소', () => {
    expect(relayUrlFor('http://localhost:8787/play?x=1#y')).toBe('ws://localhost:8787/relay');
    expect(relayUrlFor('https://example.com')).toBe('wss://example.com/relay');
  });

  it('중계가 없으면 unreachable', async () => {
    const free = await startRelay({ port: 0, host: '127.0.0.1' });
    const port = free.port;
    await free.close();
    await expect(connectRelay(`ws://127.0.0.1:${port}/relay`, { room: 'create', WebSocketImpl: Impl, timeoutMs: 2000 })).rejects.toMatchObject({
      code: 'unreachable',
    });
  });
});
