/**
 * 함께하기의 남은 고장 (net-fix): 싸움이 닫힐 때 남은 줍는 것 · 보상 중에 방장이 나감 · 중계가 죽음과 방장이 나감의 구별 ·
 * 반쯤 열린 소켓 · 방장의 편지가 끊김 · 아군 그림의 data 몫 · 대기실의 글과 낡은 꾸밈.
 */
import '@/content';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WebSocket, { WebSocketServer } from 'ws';
import { startRelay, type Relay } from '../../server/relay';
import { closeRun, configureSessions, currentSession } from '@/game/session';
import * as S from '@/game/state';
import { t } from '@/i18n/ko';
import type { UiKey } from '@/i18n/ko';
import { createMeta } from '@/meta';
import { CoopGuest, CoopHost, HOST_AWAY_MS, HOST_BACK_MS, type Handoff } from '@/net/coop';
import { createLobby, NET_TEXT, startNetRun, type NetBegin } from '@/net/session';
import { connectRelay, LoopbackRoom, ManualScheduler, type WsRelayTransport } from '@/net/transport';
import { spawnPickup } from '@/sim/pickups';
import { pilotStep } from '@/sim/run';
import type { InputFrame } from '@/input/types';
import type { RunConfig } from '@/sim/types';
import { playerCtx } from '@/sim/testkit';
import { botInputs } from '../../tools/bot/bot';
import { freeChars, makeRig, TICK_MS, type Machine, type Rig } from './rig';

/** 봇이 버티게 */
function tough(c: RunConfig): void {
  for (const m of c.metaMods) m.push({ stat: 'maxHp', add: 400 }, { stat: 'damage', pct: 0.5 }, { stat: 'regen', add: 2 });
}

/** 한 기기만 한 틱 (다른 기기가 멎은 것을 흉내 낼 때). onStep 은 편지를 보내기 전 */
function tickOne(m: Machine, onStep?: (m: Machine) => void): void {
  const coop = m.coop;
  coop.update();
  const run = coop.run;
  if (run.phase !== 'combat') return;
  coop.beforeTick();
  m.frames.length = 0;
  run.step(m.frames);
  onStep?.(m);
  coop.afterTick();
  run.world.fx.length = 0;
}

afterEach(() => {
  closeRun(null);
  vi.useRealTimers();
});

// ── 1. 싸움이 닫힐 때 남은 줍는 것 ─────────────────────────────────────────

describe('싸움이 닫히면 남은 줍는 것은 가장 가까운 밤손님에게 간다 (남의 기기의 밤손님도)', () => {
  const setUp = (
    seed: string,
  ): { rig: Rig; host: Machine; guest: Machine; X: number; goneTo: Map<number, number>; seen: { coinFx: number }; record: (m: Machine) => void } => {
    // 방장이 장부에 올린 것: 줍는 것의 번호 → 자리. 손님 기기에서 손님이 엽전을 주운 연출의 수
    const goneTo = new Map<number, number>();
    const seen = { coinFx: 0 };
    const record = (m: Machine): void => {
      if (m.slot === 0) for (const g of m.coop.run.world.outbox.pickupGone) goneTo.set(g.id, g.slot);
      if (m.slot === 1) for (const f of m.coop.run.world.fx) if (f.kind === 'pickupCoin' && f.id === 1) seen.coinFx++;
    };
    const rig = makeRig({ players: 2, seed, tune: tough, afk: (m) => m.slot === 1, onStep: record });
    const [host, guest] = rig.machines;
    expect(rig.until(() => host.coop.run.phase === 'combat' && guest.coop.run.phase === 'combat', 60 * 20)).toBe(true);
    rig.bots = false;
    const hw = host.coop.run.world;
    const gw = guest.coop.run.world;
    const X = hw.arena.w * 0.35;
    // 저마다 제 기기에서 제 밤손님을 세운다: 방장은 왼쪽 끝, 손님은 오른쪽 끝
    for (let i = 0; i < 30; i++) {
      const a = hw.bySlot[0]!;
      a.x = -X;
      a.y = 0;
      const b = gw.bySlot[1]!;
      b.x = X;
      b.y = 0;
      rig.tick();
    }
    expect(Math.abs(hw.bySlot[1]!.x - X)).toBeLessThan(40);
    // 싸움에서 떨어진 것은 치운다: 이 아래에서 놓는 엽전 셋만 센다
    for (const pk of hw.pickups.slice()) if (!pk.dead) hw.removePickupById(pk.id);
    for (const pk of gw.pickups.slice()) if (!pk.dead) gw.removePickupById(pk.id);
    seen.coinFx = 0;
    return { rig, host, guest, X, goneTo, seen, record };
  };

  for (const [name, clearT, guestStill] of [
    ['정리 시간 동안 날아간다', 1.2, false],
    ['손님 기기가 스스로 줍지 못해도 방장이 손님의 몫으로 올린다', 1.2, true],
    ['정리 시간이 끝날 때 그 자리에서 줍는다', 1 / 60, true],
  ] as const) {
    it(name, () => {
      const { rig, host, guest, X, goneTo, seen, record } = setUp(`net-fix-pickups-${clearT}-${guestStill}`);
      const hw = host.coop.run.world;
      const gw = guest.coop.run.world;
      const guestCoins = gw.bySlot[1]!.coins;
      const guestOnHost = hw.bySlot[1]!.coins;
      // 손님의 줍는 범위 밖, 방장에게서는 멀리
      const ids = [0, 1, 2].map((k) => spawnPickup(hw, 'coin', X - 160, -40 + 40 * k, 5, 0).id);
      // 손님 화면에도 놓였다 (복제본은 조금 늦게 따라온다)
      expect(rig.until(() => gw.pickups.filter((p) => !p.dead && ids.includes(p.id)).length === 3, 30)).toBe(true);
      hw.combat.cleared = true;
      hw.director!.clearT = clearT;
      const gone = (): boolean => ids.every((id) => !hw.pickups.some((p) => p.id === id && !p.dead));
      if (!guestStill) {
        // 손님 기기도 싸움이 닫힌 것을 보면 같은 길로 날려 보인다 (가장 가까운 이 = 손님)
        expect(rig.until(() => gw.combat.cleared, 60)).toBe(true);
        const left = gw.pickups.filter((p) => !p.dead && ids.includes(p.id));
        expect(left.length).toBeGreaterThan(0);
        for (const p of left) expect(p.towardId).toBe(1);
      }
      if (guestStill) {
        // 손님 기기의 틱이 늦다 (편지는 받는다): 방장만 돈다
        for (let i = 0; i < 60 * 3 && !gone(); i++) {
          tickOne(host, record);
          rig.scheduler.advance(TICK_MS);
        }
      }
      expect(rig.until(gone, 60 * 3)).toBe(true);
      // 닿는 대로 장부에 오른다 (정리 시간이 끝날 때 한꺼번에가 아니다)
      if (clearT > 0.5) expect(hw.director!.done).toBe(false);
      // 엽전은 손님의 몫으로 방장의 장부에 오른다 (바닥에 남아 있던 다른 것은 저마다 가까운 이에게 간다)
      expect(ids.map((id) => goneTo.get(id))).toEqual([1, 1, 1]);
      expect(hw.bySlot[1]!.coins - guestOnHost).toBeGreaterThanOrEqual(3);
      // 손님의 판에도 올랐다 (pickupGone → 제 주머니). 손님은 고르지 않고 기다린다
      expect(rig.until(() => gw.bySlot[1]!.coins - guestCoins >= 3 && !gw.pickups.some((p) => !p.dead && ids.includes(p.id)), 30)).toBe(true);
      // 손님 화면에서도 엽전 셋을 저마다 한 번 주웠다 (스스로 주웠든, 방장이 먼저 올렸든).
      // 싸움을 떠난 뒤에 낸 연출은 틱이 서 있어 아직 판에 남아 있다
      rig.until(() => false, 5);
      expect(seen.coinFx + gw.fx.filter((f) => f.kind === 'pickupCoin' && f.id === 1).length).toBe(3);
    });
  }

  it('손님이 스스로 주운 것은 방장의 장부가 와도 주운 연출을 다시 내지 않는다', () => {
    const { rig, host, guest, X, goneTo, seen } = setUp('net-fix-pickups-own');
    const hw = host.coop.run.world;
    const gw = guest.coop.run.world;
    const guestCoins = gw.bySlot[1]!.coins;
    // 손님의 발밑: 손님 기기가 먼저 줍고(pickupTakes) 방장이 그 몫으로 올린다(pickupGone, 이미 치워져 있다)
    const id = spawnPickup(hw, 'coin', X, 0, 5, 0).id;
    expect(rig.until(() => goneTo.get(id) === 1 && gw.bySlot[1]!.coins > guestCoins, 60 * 2)).toBe(true);
    rig.until(() => false, 5);
    expect(seen.coinFx).toBe(1);
  });
});

// ── 2. 보상을 고르는 중에 방장이 나간다 ─────────────────────────────────────

describe('싸움을 마친 뒤 방장이 나가면 손님은 닫힌 길목을 다시 싸우지 않는다', () => {
  /** 혼자 판이 처음 싸움에 들 때의 길목 */
  const nextFightAt = (rig: Rig, g: Machine): number => {
    const s = g.solo!;
    expect(rig.until(() => s.phase === 'combat' || s.phase === 'ended', 60 * 120)).toBe(true);
    return s.map.at;
  };

  it('보상을 고르는 중: 남은 보상부터 잇고 지도로 간다', () => {
    let afk = false;
    const rig = makeRig({ players: 2, seed: 'net-fix-reward', tune: tough, afk: (m) => afk && m.slot === 1 });
    const [host, guest] = rig.machines;
    const gr = guest.coop.run;
    expect(rig.until(() => gr.phase === 'combat', 60 * 20)).toBe(true);
    const node = gr.map.at;
    afk = true;
    expect(rig.until(() => gr.phase === 'offer' && gr.offer?.kind === 'reward', 60 * 240)).toBe(true);
    expect(gr.map.at).toBe(node);
    const shown = { ...gr.world.combat };
    host.coop.close();
    expect(rig.until(() => guest.solo !== null, 60 * 2)).toBe(true);
    const s = guest.solo!;
    expect(s.phase).toBe('offer');
    expect(s.offer?.kind).toBe('reward');
    expect(s.map.at).toBe(node);
    // 보상 뒤의 HUD 는 닫힌 싸움의 목표 쪽지를 그대로 보인다 (새 판의 빈 목표가 아니다)
    expect(s.world.combat.cleared).toBe(true);
    expect(s.world.combat.objective).toBe(shown.objective);
    expect(s.world.combat.time).toBe(shown.time);
    afk = false;
    expect(nextFightAt(rig, guest)).not.toBe(node);
  });

  it('싸움이 막 닫힌 정리 시간: 보상을 받고 지도로 간다', () => {
    const rig = makeRig({ players: 2, seed: 'net-fix-cleared', tune: tough });
    const [host, guest] = rig.machines;
    const gr = guest.coop.run;
    expect(rig.until(() => gr.phase === 'combat', 60 * 20)).toBe(true);
    const node = gr.map.at;
    expect(rig.until(() => gr.phase === 'combat' && gr.world.combat.cleared, 60 * 240)).toBe(true);
    host.coop.close();
    expect(rig.until(() => guest.solo !== null, 60 * 2)).toBe(true);
    const s = guest.solo!;
    expect(s.map.at).toBe(node);
    expect(['levelup', 'offer']).toContain(s.phase);
    expect(s.world.combat.cleared).toBe(true);
    expect(nextFightAt(rig, guest)).not.toBe(node);
  });
});

// ── 3. 중계가 죽은 것과 방장이 나간 것 ──────────────────────────────────────

describe('중계와 끊긴 손님의 쪽지는 방장이 나갔다고 하지 않는다', () => {
  it('글이 따로 있다', () => {
    expect(NET_TEXT.relayLost.ko).not.toBe(NET_TEXT.hostLeft.ko);
    expect(NET_TEXT.relayLost.ko).not.toContain('방장');
    expect(NET_TEXT.relayLost.ko).toBe(t('coop.toast.relayLost'));
  });

  it('판(coop): 방장이 나가면 left, 이 기기가 중계와 끊기면 lost', () => {
    for (const how of ['left', 'lost'] as const) {
      const sched = new ManualScheduler();
      const room = new LoopbackRoom({ latencyMs: 10, scheduler: sched });
      const ht = room.connect();
      const gt = room.connect();
      sched.advance(30);
      const chars = freeChars();
      const config: RunConfig = {
        seed: 'net-fix-why',
        mode: 'story',
        depth: 0,
        whims: [],
        players: [0, 1].map((slot) => ({ slot, name: `손${slot}`, charId: chars[slot % chars.length], local: false })),
        metaMods: [[], []],
        perks: [[], []],
        unlocked: [],
      };
      const mine = (slot: number): RunConfig => {
        const c = JSON.parse(JSON.stringify(config)) as RunConfig;
        c.players[slot].local = true;
        return c;
      };
      const peers = [ht.selfId, gt.selfId];
      const host = new CoopHost({ transport: ht, config: mine(0), peers, clock: () => sched.now() });
      const whys: string[] = [];
      new CoopGuest({ transport: gt, config: mine(1), peers, clock: () => sched.now(), events: { hostLeft: (_h: Handoff, why) => whys.push(why) } });
      sched.advance(30);
      if (how === 'left') host.close();
      else gt.ended('lost');
      sched.advance(30);
      expect(whys).toEqual([how]);
    }
  });

  it('세션: 중계와 끊긴 손님은 혼자 이어 가며 중계의 쪽지를 본다', () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'] });
    const meta = createMeta({ storage: null, page: null, host: () => null });
    meta.load();
    configureSessions({ meta });
    const sched = new ManualScheduler();
    const r = new LoopbackRoom({ latencyMs: 30, scheduler: sched });
    const flush = (): void => sched.advance(90);
    const chars = freeChars();
    const later = (ms: number, fn: () => void): void => sched.at(sched.now() + ms, fn);
    const ht = r.connect();
    const hostLobby = createLobby(ht, { name: '방장', charId: chars[0], later });
    const gt = r.connect();
    flush();
    const guestLobby = createLobby(gt, { name: '손님', charId: chars[1 % chars.length], later });
    flush();
    guestLobby.setReady(true);
    flush();
    let hb: NetBegin | null = null;
    let gb: NetBegin | null = null;
    hostLobby.onBegin = (b) => (hb = b);
    guestLobby.onBegin = (b) => (gb = b);
    hostLobby.start();
    flush();
    expect(hb).not.toBeNull();
    expect(gb).not.toBeNull();
    const host = new CoopHost({ transport: ht, config: hb!.config, peers: hb!.peers, clock: () => sched.now() });
    const net = startNetRun(gb!);
    const frames: Array<InputFrame | null> = [];
    for (let i = 0; i < 60 * 10 && net.coop.run.phase !== 'combat'; i++) {
      host.update();
      if (host.run.phase === 'combat') {
        host.beforeTick();
        botInputs(host.run.world, frames, 0.95);
        host.run.step(frames);
        host.afterTick();
      } else if (host.run.phase !== 'ended') pilotStep(host.run);
      net.session.tick();
      sched.advance(TICK_MS);
      vi.advanceTimersByTime(TICK_MS);
    }
    // 중계가 이 기기와 끊겼다 (방장은 남아 있다)
    gt.ended('lost');
    flush();
    expect(currentSession()).not.toBe(net.session);
    expect(currentSession()!.run.world.players.length).toBe(1);
    expect(S.toast.value?.text).toBe(NET_TEXT.relayLost.ko);
  });
});

// ── 6. 반쯤 열린 소켓 ───────────────────────────────────────────────────────

describe('중계 소켓을 지켜본다', () => {
  const Impl = WebSocket as unknown as new (url: string) => globalThis.WebSocket;
  let relay: Relay | null = null;
  let wss: WebSocketServer | null = null;
  let open: WsRelayTransport[] = [];
  afterEach(async () => {
    for (const x of open) x.close();
    open = [];
    await relay?.close();
    relay = null;
    await new Promise<void>((ok) => (wss ? wss.close(() => ok()) : ok()));
    wss = null;
  });
  const closedWithin = (tr: WsRelayTransport, ms: number): Promise<string | null> =>
    new Promise((ok) => {
      const timer = setTimeout(() => ok(null), ms);
      tr.onClose = (why) => {
        clearTimeout(timer);
        ok(why);
      };
    });

  it('아무것도 오지 않고 물어도 답이 없으면 끊긴 것(lost)으로 닫는다', async () => {
    // 방은 열어 주고 그 뒤로는 입을 닫는 중계 (멎은 프로세스 · 끊긴 길: 소켓은 닫히지 않는다)
    wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
    await new Promise<void>((ok) => wss!.once('listening', () => ok()));
    const port = (wss.address() as AddressInfo).port;
    const asked: string[] = [];
    wss.on('connection', (ws) => {
      ws.on('message', (d, bin) => {
        if (bin) return;
        const s = String(d);
        if (s.includes('"op":"create"')) ws.send(JSON.stringify({ op: 'room', room: 'BCDFG', self: '1', host: '1', peers: [] }));
        else asked.push(s);
      });
    });
    const tr = await connectRelay(`ws://127.0.0.1:${port}/relay`, { room: 'create', WebSocketImpl: Impl, timeoutMs: 2000, watch: { quietMs: 150, answerMs: 150 } });
    open.push(tr);
    expect(await closedWithin(tr, 2500)).toBe('lost');
    // Cloudflare 중계의 자동 응답이 알아듣는 글 그대로 물었다
    expect(asked).toContain('{"op":"ping"}');
  });

  it('조용한 방이라도 중계가 답하면 닫지 않는다', async () => {
    relay = await startRelay({ port: 0, host: '127.0.0.1' });
    const tr = await connectRelay(`ws://127.0.0.1:${relay.port}/relay`, { room: 'create', WebSocketImpl: Impl, timeoutMs: 2000, watch: { quietMs: 100, answerMs: 600 } });
    open.push(tr);
    // 여러 번 묻고 답을 받는다 (답을 기다리는 600ms 는 바쁜 기계에서 한 번 늦은 답에도 넉넉하다)
    expect(await closedWithin(tr, 2000)).toBeNull();
  });
});

// ── 7. 방장의 편지가 끊긴다 ─────────────────────────────────────────────────

describe('싸우는 동안 방장의 편지가 끊기면 손님은 방장이 자리를 비운 것을 안다', () => {
  it('끊기면 알고, 1분에 한 번 몰아 오는 것은 돌아온 것으로 치지 않고, 고르게 오면 돌아온 것이다', () => {
    const rig = makeRig({ players: 2, seed: 'net-fix-away', tune: tough });
    const [host, guest] = rig.machines;
    const g = guest.coop as CoopGuest;
    expect(rig.until(() => host.coop.run.phase === 'combat' && guest.coop.run.phase === 'combat', 60 * 20)).toBe(true);
    rig.until(() => false, 60);
    expect(g.hostAway).toBe(false);
    // 방장의 탭이 잠들었다: 손님만 돈다
    const guestOnly = (ms: number): void => {
      for (let i = 0; i < ms / TICK_MS; i++) {
        tickOne(guest);
        rig.scheduler.advance(TICK_MS);
      }
    };
    guestOnly(HOST_AWAY_MS - 500);
    expect(g.hostAway).toBe(false);
    guestOnly(1000);
    expect(g.hostAway).toBe(true);
    // 가려진 탭이 깨어 2초어치를 한꺼번에 민다 (편지가 한순간에 몰려 온다)
    for (let i = 0; i < 120; i++) tickOne(host);
    guestOnly(HOST_BACK_MS + 500);
    expect(g.hostAway).toBe(true);
    // 돌아왔다
    expect(rig.until(() => !g.hostAway, 60 * 4)).toBe(true);
  });
});

// ── 8. 아군 그림의 data 몫 ──────────────────────────────────────────────────

describe('아군의 그림이 읽는 data 몫이 다른 기기에도 간다', () => {
  it('방장이 띄운 연의 줄 길이(short)와 쫓는 닭(c)이 손님의 복제본에 있다', () => {
    const rig = makeRig({ players: 2, seed: 'net-fix-kite', tune: tough });
    const [host, guest] = rig.machines;
    expect(rig.until(() => host.coop.run.phase === 'combat' && guest.coop.run.phase === 'combat', 60 * 20)).toBe(true);
    const hw = host.coop.run.world;
    const gw = guest.coop.run.world;
    const pl = hw.bySlot[0]!;
    const kite = playerCtx(pl).summon('yeon', pl.x, pl.y, Infinity)!;
    expect(kite).not.toBeNull();
    kite.data.short = 1;
    kite.data.c = -1;
    kite.data.g = 0;
    const copy = () => gw.allies.find((a) => a.id === kite.id && !a.auth);
    expect(rig.until(() => copy() !== undefined, 60)).toBe(true);
    rig.until(() => false, 20);
    expect(copy()!.data.short).toBe(1);
    expect(copy()!.data.c).toBe(kite.data.c);
    // 바뀌면 따라온다
    kite.data.short = 0;
    rig.until(() => false, 20);
    expect(copy()!.data.short).toBe(0);
    // 그림이 읽지 않는 몫은 보내지 않는다
    expect(copy()!.data.g).toBeUndefined();
  });
});

// ── 4 · 5 · 9. 대기실 ───────────────────────────────────────────────────────

describe('대기실의 글과 꾸밈', () => {
  it('중계에 닿지 않을 때의 할 일은 노는 이의 말이고, 띄우는 법은 더 보기에만 있다', () => {
    const lobby = readFileSync('src/ui/screens/Lobby.tsx', 'utf8');
    const keys = [...lobby.matchAll(/'(coop\.problem\.[A-Za-z]+)'/g)].map((m) => m[1]!);
    const shown = keys.filter((k) => !k.endsWith('Detail'));
    expect(shown).toContain('coop.problem.unreachableDo');
    for (const k of shown) expect(t(k as UiKey), k).not.toMatch(/npm|serve|localhost/);
    expect(t('coop.problem.unreachableDetail')).toContain('npm run serve');
    expect(lobby).toMatch(/detail: \[t\(detail\)\]/);
  });

  it('방장도 손님처럼 고른 판의 한 줄을 본다', () => {
    const lobby = readFileSync('src/ui/screens/Lobby.tsx', 'utf8');
    const body = (name: string): string => {
      const at = lobby.indexOf(`function ${name}(`);
      const next = lobby.indexOf('\nfunction ', at + 1);
      return lobby.slice(at, next < 0 ? undefined : next);
    };
    const line = '{t(`mode.${st.mode}Line` as UiKey)}';
    expect(body('GuestRules')).toContain(line);
    expect(body('HostRules')).toContain(line);
    expect(body('HostRules')).not.toContain('noDaily');
  });

  it('쓰지 않는 .lobby 꾸밈이 없다 (대기실은 .lobby-page 를 쓴다)', () => {
    const css = readFileSync('src/styles/screens.css', 'utf8');
    expect(css).not.toMatch(/(^|[\s,}])\.lobby\s*\{/m);
    expect(css).not.toMatch(/\.lobby p \+ p/);
  });
});
