/**
 * 대기실(createLobby)과 판 열기(startNetRun)를 가짜 방 위에서.
 * 대기실: 자리 나눔 · 고르기 · 채비 · 규칙 · 몫 모으기 · 늦은 손님 돌려보내기 · 방장이 나감.
 * 판: 손님 기기의 게임 세션이 함께하기 판을 지금 판으로 삼고, 싸움 틱이 방장에게 가고, 방장이 나가면 혼자 판으로 바뀐다.
 */
import '@/content';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeRun, configureSessions, currentSession } from '@/game/session';
import * as S from '@/game/state';
import { createMeta } from '@/meta';
import { CoopHost } from '@/net/coop';
import { coopView, createLobby, KIT_WAIT_MS, NET_TEXT, startNetRun, type Lobby, type NetBegin } from '@/net/session';
import { decodeControl, type Control } from '@/net/protocol';
import { LoopbackRoom, ManualScheduler, type LoopbackTransport } from '@/net/transport';
import { pilotStep } from '@/sim/run';
import type { InputFrame } from '@/input/types';
import type { RunConfig } from '@/sim/types';
import { botInputs } from '../../tools/bot/bot';
import { freeChars, TICK_MS } from './rig';

const LATENCY = 30;

function room(): { sched: ManualScheduler; room: LoopbackRoom; flush: () => void } {
  const sched = new ManualScheduler();
  const r = new LoopbackRoom({ latencyMs: LATENCY, scheduler: sched });
  return { sched, room: r, flush: () => sched.advance(LATENCY * 3) };
}

/** 굴 대신: 기기마다 다른 영구 강화 · 특전을 지어 준다 */
function fakeBuild(tag: number) {
  return (o: { charId: string; weaponId?: string | null; depth: number; whims: string[]; mode: RunConfig['mode']; name: string }): RunConfig => ({
    seed: `seed-${tag}`,
    mode: o.mode,
    depth: Math.min(o.depth, 2),
    whims: o.whims.filter((w) => w !== 'locked'),
    players: [{ slot: 0, name: o.name, charId: o.charId, local: true, ...(o.weaponId ? { weaponId: o.weaponId } : {}) }],
    metaMods: [[{ stat: 'maxHp', add: tag * 10 }]],
    perks: [[`perk-${tag}`]],
    unlocked: [`unlocked-${tag}`],
  });
}

function lobbyOf(t: LoopbackTransport, sched: ManualScheduler, tag: number, charId: string, real = false): Lobby {
  return createLobby(t, {
    name: `이름${tag}`,
    charId,
    ...(real ? {} : { build: fakeBuild(tag) }),
    later: (ms, fn) => sched.at(sched.now() + ms, fn),
  });
}

/** 진짜 굴을 세워 판의 몫을 짓게 한다 (createLobby 의 기본 build) */
function realMeta(): void {
  const meta = createMeta({ storage: null, page: null, host: () => null });
  meta.load();
  configureSessions({ meta });
}

afterEach(() => {
  closeRun(null);
  vi.useRealTimers();
});

describe('대기실', () => {
  it('자리 · 고르기 · 채비 · 규칙, 그리고 몫을 모아 같은 판을 연다', () => {
    const { sched, room: r, flush } = room();
    const chars = freeChars();
    const ht = r.connect();
    const host = lobbyOf(ht, sched, 0, chars[0]);
    const g1t = r.connect();
    const g2t = r.connect();
    flush();
    const g1 = lobbyOf(g1t, sched, 1, chars[1 % chars.length]);
    const g2 = lobbyOf(g2t, sched, 2, chars[2 % chars.length]);
    flush();

    const hs = host.state.value;
    expect(hs.isHost).toBe(true);
    expect(hs.self).toBe(0);
    expect(hs.players.map((p) => [p.slot, p.name, p.host, p.ready])).toEqual([
      [0, '이름0', true, true],
      [1, '이름1', false, false],
      [2, '이름2', false, false],
    ]);
    expect(g2.state.value.self).toBe(2);
    expect(g2.state.value.players.map((p) => p.self)).toEqual([false, false, true]);
    expect(hs.canStart).toBe(false);
    expect(host.start()).toBe(false);

    // 손님은 규칙을 못 바꾸고, 방장의 규칙은 모두에게 간다
    g1.setSettings({ depth: 5 });
    host.setSettings({ mode: 'endless', depth: 4, whims: ['fog', 'fog', 'locked'] });
    g1.pick(chars[0], 'some-weapon');
    g1.setReady(true);
    g2.setReady(true);
    flush();
    expect(g1.state.value.settings).toEqual({ mode: 'endless', depth: 4, whims: ['fog', 'locked'] });
    expect(host.state.value.players[1]).toMatchObject({ charId: chars[0], weaponId: 'some-weapon', ready: true });
    expect(host.state.value.canStart).toBe(true);

    // 규칙이 바뀌면 채비가 풀린다
    host.setSettings({ depth: 1 });
    flush();
    expect(host.state.value.players.filter((p) => p.ready).length).toBe(1);
    expect(host.state.value.canStart).toBe(false);
    g1.setReady(true);
    g2.setReady(true);
    flush();

    const begins: NetBegin[] = [];
    for (const l of [host, g1, g2]) l.onBegin = (b) => begins.push(b);
    expect(host.start()).toBe(true);
    expect(host.state.value.phase).toBe('starting');
    flush();
    expect(begins.length).toBe(3);
    const [hb, b1, b2] = begins;
    // 판의 규칙은 방장의 굴이 허락한 대로, 몫은 기기마다 제 것
    expect(hb.config.seed).toBe('seed-0');
    expect(hb.config.depth).toBe(1);
    expect(hb.config.whims).toEqual(['fog']);
    expect(hb.config.unlocked).toEqual(['unlocked-0']);
    expect(hb.config.perks).toEqual([['perk-0'], ['perk-1'], ['perk-2']]);
    expect(hb.config.metaMods.map((m) => m[0]?.add)).toEqual([0, 10, 20]);
    expect(hb.config.players.map((p) => [p.slot, p.name, p.charId, p.weaponId])).toEqual([
      [0, '이름0', chars[0], undefined],
      [1, '이름1', chars[0], 'some-weapon'],
      [2, '이름2', chars[2 % chars.length], undefined],
    ]);
    // 모두 같은 판, 제 자리만 local
    for (const [i, b] of begins.entries()) {
      expect(b.peers).toEqual([ht.selfId, g1t.selfId, g2t.selfId]);
      expect(b.config.players.map((p) => p.local)).toEqual([0, 1, 2].map((s) => s === i));
      expect({ ...b.config, players: b.config.players.map((p) => ({ ...p, local: false })) }).toEqual({
        ...hb.config,
        players: hb.config.players.map((p) => ({ ...p, local: false })),
      });
      expect(b.start).toMatchObject({ mode: 'endless', depth: 1 });
    }
    expect(b1.isHost).toBe(false);
    expect(b2.transport).toBe(g2t);
    for (const l of [host, g1, g2]) expect(l.state.value.phase).toBe('run');
    // 대기실은 전송에서 손을 뗐다
    expect(ht.onMessage).toBeNull();
  });

  it('몫이 오지 않는 손님은 기다리다 영구 강화 없이 들인다', () => {
    const { sched, room: r, flush } = room();
    const chars = freeChars();
    const ht = r.connect();
    const host = lobbyOf(ht, sched, 0, chars[0]);
    const gt = r.connect();
    flush();
    const g = lobbyOf(gt, sched, 1, chars[0]);
    flush();
    g.setReady(true);
    flush();
    // 손님의 몫 편지를 막는다
    const send = gt.send.bind(gt);
    gt.send = (data, to) => {
      if (typeof data === 'string' && decodeControl(data)?.t === 'kit') return;
      send(data, to);
    };
    const begins: NetBegin[] = [];
    host.onBegin = (b) => begins.push(b);
    g.onBegin = (b) => begins.push(b);
    expect(host.start()).toBe(true);
    flush();
    expect(begins.length).toBe(0);
    sched.advance(KIT_WAIT_MS);
    flush();
    expect(begins.length).toBe(2);
    expect(begins[0].config.perks).toEqual([['perk-0'], []]);
    expect(begins[0].config.metaMods[1]).toEqual([]);
  });

  it('판이 열린 뒤 들어온 손님은 돌려보낸다', () => {
    realMeta();
    const { sched, room: r, flush } = room();
    const chars = freeChars();
    const ht = r.connect();
    const host = lobbyOf(ht, sched, 0, chars[0], true);
    const gt = r.connect();
    flush();
    const g = lobbyOf(gt, sched, 1, chars[0], true);
    flush();
    g.setReady(true);
    flush();
    let hb: NetBegin | null = null;
    host.onBegin = (b) => (hb = b);
    host.start();
    flush();
    expect(hb).not.toBeNull();
    const coop = new CoopHost({ transport: ht, config: hb!.config, peers: hb!.peers, clock: () => sched.now() });
    const late = r.connect();
    const lateLobby = lobbyOf(late, sched, 3, chars[0]);
    flush();
    expect(lateLobby.state.value.phase).toBe('closed');
    expect(lateLobby.state.value.closed).toBe('full');
    expect(coop.isClosed).toBe(false);
  });

  it('손님이 나가면 자리가 비고, 방장이 나가면 대기실이 닫힌다', () => {
    const { sched, room: r, flush } = room();
    const chars = freeChars();
    const ht = r.connect();
    const host = lobbyOf(ht, sched, 0, chars[0]);
    const at = r.connect();
    const bt = r.connect();
    flush();
    const a = lobbyOf(at, sched, 1, chars[0]);
    const b = lobbyOf(bt, sched, 2, chars[0]);
    flush();
    a.setReady(true);
    b.setReady(true);
    flush();
    expect(host.state.value.canStart).toBe(true);
    b.leave();
    flush();
    expect(b.state.value.phase).toBe('closed');
    expect(host.state.value.players.map((p) => p.slot)).toEqual([0, 1]);
    expect(a.state.value.players.length).toBe(2);
    expect(host.state.value.canStart).toBe(true);
    // 빈 자리는 다음 손님이 채운다
    const ct = r.connect();
    flush();
    const c = lobbyOf(ct, sched, 3, chars[0]);
    flush();
    expect(c.state.value.self).toBe(2);
    ht.close();
    flush();
    expect(a.state.value).toMatchObject({ phase: 'closed', closed: 'host-left' });
    expect(c.state.value).toMatchObject({ phase: 'closed', closed: 'host-left' });
  });

  it('넷이 차면 다섯째는 돌려보낸다', () => {
    const sched = new ManualScheduler();
    const r = new LoopbackRoom({ latencyMs: LATENCY, scheduler: sched, maxPeers: 5 });
    const flush = (): void => sched.advance(LATENCY * 3);
    const chars = freeChars();
    const ts = Array.from({ length: 5 }, () => r.connect());
    flush();
    const ls = ts.map((t, i) => lobbyOf(t, sched, i, chars[0]));
    flush();
    expect(ls[0].state.value.players.map((p) => p.slot)).toEqual([0, 1, 2, 3]);
    expect(ls[4].state.value).toMatchObject({ phase: 'closed', closed: 'full' });
    expect(ls[3].state.value.self).toBe(3);
    // 기본 가짜 방도 넷까지
    const small = new LoopbackRoom({ scheduler: sched });
    for (let i = 0; i < 4; i++) small.connect();
    expect(() => small.connect()).toThrow();
  });
});

describe('판 열기 (startNetRun)', () => {
  it('손님 기기의 세션이 함께하기 판을 돌리고, 방장이 나가면 혼자 이어 간다', () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'] });
    realMeta();
    const { sched, room: r, flush } = room();
    const chars = freeChars();
    const ht = r.connect();
    const hostLobby = lobbyOf(ht, sched, 0, chars[0], true);
    const gt = r.connect();
    flush();
    // 손님은 진짜 굴로 몫을 짓는다
    const guestLobby = createLobby(gt, { name: '손님', charId: chars[1 % chars.length], later: (ms, fn) => sched.at(sched.now() + ms, fn) });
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

    // 방장은 이 시험에서 세션 없이 판만 돌린다
    const host = new CoopHost({ transport: ht, config: hb!.config, peers: hb!.peers, clock: () => sched.now() });
    const net = startNetRun(gb!);
    expect(currentSession()).toBe(net.session);
    expect(coopView.value).toMatchObject({ isHost: false, slot: 1 });
    expect(coopView.value!.players.map((p) => p.slot)).toEqual([0, 1]);
    net.session.setInputSource((w, frames) => botInputs(w, frames, 0.95));

    const hostFrames: Array<InputFrame | null> = [];
    let combatTicks = 0;
    let gap = 0;
    let samples = 0;
    for (let i = 0; i < 60 * 30 && combatTicks < 60 * 6; i++) {
      host.update();
      const hr = host.run;
      if (hr.phase === 'combat') {
        host.beforeTick();
        botInputs(hr.world, hostFrames, 0.95);
        hr.step(hostFrames);
        host.afterTick();
        hr.world.fx.length = 0;
      } else if (hr.phase !== 'ended') {
        pilotStep(hr);
      }
      net.session.tick();
      if (net.coop.run.phase === 'combat') combatTicks++;
      if (combatTicks > 30 && hr.phase === 'combat' && net.coop.run.phase === 'combat') {
        const mine = net.coop.run.world.players.find((p) => p.slot === 1)!;
        const there = hr.world.players.find((p) => p.slot === 1)!;
        gap += Math.hypot(mine.x - there.x, mine.y - there.y);
        samples++;
      }
      sched.advance(TICK_MS);
      vi.advanceTimersByTime(TICK_MS);
    }
    expect(combatTicks).toBeGreaterThan(60 * 5);
    // 손님의 밤손님이 방장 쪽에서 따라 움직였다 (100ms 뒤 + 지연만큼)
    expect(samples).toBeGreaterThan(200);
    expect(gap / samples).toBeLessThan(40);
    expect(net.coop.stats.bytesOut).toBeGreaterThan(1000);
    expect(r.bytes.get(gt.selfId) ?? 0).toBeGreaterThan(1000);
    // 둘 다 같은 싸움에 있다
    expect(net.coop.run.world.spec?.seed).toBe(host.run.world.spec?.seed);

    // 방장이 나간다 → 손님 기기는 혼자 판으로
    host.close();
    flush();
    const solo = currentSession();
    expect(solo).not.toBe(net.session);
    expect(solo).not.toBeNull();
    expect(solo!.run.world.players.length).toBe(1);
    expect(solo!.run.world.players[0].charId).toBe(chars[1 % chars.length]);
    expect(S.toast.value?.text).toBe(NET_TEXT.hostLeft.ko);
    expect(coopView.value).toBeNull();
    expect(net.coop.isClosed).toBe(true);
    // 혼자 판은 지도에서 이 길목을 다시 고른 채로 이어 간다
    expect(['combat', 'offer', 'map', 'story', 'levelup']).toContain(solo!.run.phase);
  });

  it('판을 닫으면 (굴로) 방도 떠난다', () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'] });
    realMeta();
    const { sched, room: r, flush } = room();
    const chars = freeChars();
    const ht = r.connect();
    const hostLobby = lobbyOf(ht, sched, 0, chars[0], true);
    const gt = r.connect();
    flush();
    const guestLobby = lobbyOf(gt, sched, 1, chars[0], true);
    flush();
    guestLobby.setReady(true);
    flush();
    const begins: NetBegin[] = [];
    hostLobby.onBegin = (b) => begins.push(b);
    guestLobby.onBegin = (b) => begins.push(b);
    hostLobby.start();
    flush();
    const hostBegin = begins.find((b) => b.isHost)!;
    const net = startNetRun(hostBegin);
    expect(net.coop).toBeInstanceOf(CoopHost);
    const left: string[] = [];
    gt.onPeerLeave = (id) => left.push(id);
    const got: Control[] = [];
    gt.onMessage = (d) => {
      if (typeof d === 'string') got.push(decodeControl(d)!);
    };
    closeRun('hub');
    flush();
    expect(net.coop.isClosed).toBe(true);
    expect(coopView.value).toBeNull();
    // 방장이 나가면 가짜 방은 손님에게 host-left 로 닫는다 (bye 가 먼저 닿는다)
    expect(got.some((c) => c.t === 'bye')).toBe(true);
    expect(gt.isOpen).toBe(false);
  });
});
