/**
 * 함께하기의 대기실과 판 열기.
 *
 *  createLobby(transport, opts)  방에 든 뒤 부른다. 방장(방을 만든 이)은 자리를 나눠 주고 판의 규칙을 정하고,
 *                                손님은 밤손님 · 연장을 고르고 채비를 마친다. state 신호를 덮판이 읽는다.
 *  lobby.start()                 [방장] 판을 연다: 저마다 제 굴에서 제 몫(kit)을 지어 보내고, 방장이 한 설정으로 묶어
 *                                모두에게 begin 을 보낸다. 그러면 lobby.onBegin(begin) 이 불린다 (모든 기기).
 *  startNetRun(begin)            begin 으로 이 기기의 판을 세워 지금 판으로 삼는다 (그림 · 덧판 · 소리는 혼자 판과 같다).
 *                                방장이 나가면 이 길목부터 혼자 이어 가는 판으로 바꿔 끼운다.
 *
 * 판의 규칙(모드 · 깊이 · 변덕 · 씨앗 · 풀린 것)은 방장의 것이고, 영구 강화 · 특전 · 연장의 허락은 저마다 제 굴의 것이다.
 * 오늘 밤(daily)과 직접 짠 판(custom)은 함께하기에 없다.
 */
import { signal, type ReadonlySignal } from '@preact/signals';
import type { StartOptions } from '@/game/bridge';
import { activeSession, adoptSession, linkRunHooks, RunSession, sessionPorts } from '@/game/session';
import { notify } from '@/game/state';
import coopText from '@/i18n/run/coop';
import { Characters } from '@/sim/registry';
import type { LText, RunConfig } from '@/sim/types';
import { CoopGuest, CoopHost, continueSolo, type Handoff } from './coop';
import { decodeControl, encodeControl, type Control, type LobbySeat, type LobbySettings, type SeatKit } from './protocol';
import type { NetData, Transport } from './transport';

export type { LobbySeat, LobbySettings, SeatKit } from './protocol';

/** 함께하기가 화면에 내는 글 (글은 src/i18n/run/coop.ts 의 toast) */
export const NET_TEXT = {
  /** [손님] 방장이 나갔다 */
  hostLeft: { ko: coopText.toast.hostLeft },
  /** [손님] 판을 하는 중에 중계와 끊겼다 (방장은 남아 있을 수 있다) */
  relayLost: { ko: coopText.toast.relayLost },
  peerLeft: { ko: coopText.toast.peerLeft },
  /** [방장] 중계와 끊겼다 · [손님] 결과를 보는 중에 끊겼다 */
  lost: { ko: coopText.toast.lost },
  /** [손님] 싸우는 동안 방장의 편지가 끊겼다 · 다시 온다 */
  hostAway: { ko: coopText.toast.hostAway },
  hostBack: { ko: coopText.toast.hostBack },
} as const satisfies Record<string, LText>;

export const LOBBY_MAX = 4;
/** 판을 열 때 손님의 몫을 기다리는 시간. 넘으면 그 손님은 영구 강화 없이 든다 */
export const KIT_WAIT_MS = 5000;

export interface LobbyPlayer extends LobbySeat {
  host: boolean;
  /** 이 기기의 자리 */
  self: boolean;
}

export interface LobbyState {
  /** lobby 고르는 중 · starting 몫을 모으는 중 · run 판이 열렸다 · closed 방이 닫혔다 */
  phase: 'lobby' | 'starting' | 'run' | 'closed';
  room: string;
  isHost: boolean;
  /** 이 기기의 자리 (방장이 자리를 정해 주기 전에는 -1) */
  self: number;
  /** 자리 순서 */
  players: LobbyPlayer[];
  settings: LobbySettings;
  /** [방장] 판을 열 수 있다: 둘 이상이고 손님이 모두 채비를 마쳤다 */
  canStart: boolean;
  /** 닫힌 까닭: 'host-left' · 'closed' · 'lost' · 'rate' … (열려 있으면 null) */
  closed: string | null;
}

/** 판이 열렸다: startNetRun 에 그대로 넘긴다 */
export interface NetBegin {
  transport: Transport;
  isHost: boolean;
  /** 이 기기의 자리만 local 인 설정 */
  config: RunConfig;
  /** 자리 → 전송의 번호 */
  peers: string[];
  /** 이 기기가 고른 출발 설정 (결과 화면의 다시 하기는 혼자 판으로 연다) */
  start: StartOptions;
}

export interface LobbyOptions {
  /** 이 기기의 밤손님 이름 (기본: 굴의 별명) */
  name?: string;
  charId: string;
  weaponId?: string | null;
  /** [방장] 처음 판의 규칙 */
  settings?: Partial<LobbySettings>;
  /**
   * 판이 열릴 때 이 기기의 몫을 짓는다. 기본은 굴의 meta.buildRunConfig (게임이 configureSessions 를 부른 뒤).
   * 돌려준 설정의 players[0] · metaMods[0] · perks[0] 을 쓰고, 방장이면 depth · whims · seed · unlocked 도 쓴다.
   */
  build?: (o: StartOptions & { name: string }) => RunConfig;
  /** 몫을 기다리는 타이머 (시험에서 바꾼다) */
  later?: (ms: number, fn: () => void) => void;
}

export interface Lobby {
  readonly state: ReadonlySignal<LobbyState>;
  readonly transport: Transport;
  /** 밤손님 · 연장을 고른다 (판이 열리기 전에만) */
  pick(charId: string, weaponId?: string | null): void;
  /** [손님] 채비를 마쳤다 / 풀었다 */
  setReady(ready: boolean): void;
  /** [방장] 판의 규칙을 바꾼다 */
  setSettings(patch: Partial<LobbySettings>): void;
  /** [방장] 판을 연다. 열 수 없으면 false */
  start(): boolean;
  /** 방을 떠난다 */
  leave(): void;
  /** 판이 열렸다 (모든 기기). 보통 startNetRun(begin) 을 부른다 */
  onBegin: ((begin: NetBegin) => void) | null;
}

const DEFAULT_SETTINGS: LobbySettings = { mode: 'story', depth: 0, whims: [] };

export function createLobby(transport: Transport, opts: LobbyOptions): Lobby {
  const isHost = transport.selfId === transport.hostId;
  const later = opts.later ?? ((ms: number, fn: () => void) => void setTimeout(fn, ms));
  const build = opts.build ?? ((o: StartOptions & { name: string }) => sessionPorts().meta.buildRunConfig(o));
  const myName = opts.name ?? safeNickname();
  let mine = { charId: opts.charId, weaponId: opts.weaponId ?? null };
  let seats: LobbySeat[] = isHost ? [{ slot: 0, peer: transport.selfId, name: myName, charId: mine.charId, weaponId: mine.weaponId, ready: true }] : [];
  let settings: LobbySettings = { ...DEFAULT_SETTINGS, ...opts.settings, whims: [...(opts.settings?.whims ?? [])] };
  let phase: LobbyState['phase'] = 'lobby';
  let closedWhy: string | null = null;
  /** [방장] 판을 열며 모은 몫 (전송 번호 → 몫) */
  let kits = new Map<string, SeatKit>();
  let hostConfig: RunConfig | null = null;
  let myStart: StartOptions | null = null;
  /** [방장] 몇 번째 출발인가 (지난 출발의 몫 타이머가 새 출발을 앞당기지 않게) */
  let startGen = 0;

  const state = signal<LobbyState>(view());

  function view(): LobbyState {
    const ordered = seats.slice().sort((a, b) => a.slot - b.slot);
    const self = ordered.find((s) => s.peer === transport.selfId)?.slot ?? -1;
    return {
      phase,
      room: transport.room,
      isHost,
      self,
      players: ordered.map((s) => ({ ...s, host: s.peer === transport.hostId, self: s.peer === transport.selfId })),
      settings: { ...settings, whims: settings.whims.slice() },
      canStart: isHost && phase === 'lobby' && ordered.length >= 2 && ordered.every((s) => s.ready || s.peer === transport.hostId),
      closed: closedWhy,
    };
  }

  const publish = (): void => {
    state.value = view();
  };

  const send = (c: Control, to?: string): void => transport.send(encodeControl(c), to);
  const broadcast = (): void => {
    send({ t: 'lobby', seats, settings });
    publish();
  };

  const startOptions = (s: LobbySettings): StartOptions => ({ charId: mine.charId, weaponId: mine.weaponId, depth: s.depth, whims: s.whims.slice(), mode: s.mode });

  /** 이 기기의 몫을 제 굴에서 짓는다 */
  const myKit = (s: LobbySettings): { kit: SeatKit; config: RunConfig } => {
    myStart = startOptions(s);
    const config = build({ ...myStart, name: myName });
    const me = config.players[0];
    return { kit: { metaMods: config.metaMods[0] ?? [], perks: config.perks[0] ?? [], weaponId: me?.weaponId ?? null }, config };
  };

  // ── 방장 ──

  function hostControl(c: Control, from: string): void {
    const seat = seats.find((s) => s.peer === from);
    switch (c.t) {
      case 'hello': {
        if (phase !== 'lobby' || seat !== undefined) return;
        const used = new Set(seats.map((s) => s.slot));
        let slot = -1;
        for (let i = 1; i < LOBBY_MAX && slot < 0; i++) if (!used.has(i)) slot = i;
        if (slot < 0) {
          send({ t: 'bye' }, from);
          return;
        }
        const charId = Characters.has(c.charId) ? c.charId : mine.charId;
        seats.push({ slot, peer: from, name: cleanName(c.name), charId, weaponId: typeof c.weaponId === 'string' ? c.weaponId : null, ready: false });
        broadcast();
        return;
      }
      case 'pick':
        // 이 판에 없는 밤손님은 받지 않는다 (판을 열 때 모든 기기가 무너진다)
        if (seat === undefined || phase !== 'lobby' || !Characters.has(c.charId)) return;
        seat.charId = c.charId;
        seat.weaponId = typeof c.weaponId === 'string' ? c.weaponId : null;
        broadcast();
        return;
      case 'ready':
        if (seat === undefined || phase !== 'lobby') return;
        seat.ready = c.ready === true;
        broadcast();
        return;
      case 'kit':
        if (seat === undefined || phase !== 'starting') return;
        kits.set(from, c.kit);
        tryBegin(false);
        return;
      default:
        return;
    }
  }

  /** 몫이 다 모였으면 (또는 시간이 다 됐으면) 판을 묶어 보낸다 */
  function tryBegin(timeUp: boolean): void {
    if (phase !== 'starting' || hostConfig === null) return;
    const ordered = seats.slice().sort((a, b) => a.slot - b.slot);
    if (!timeUp && ordered.some((s) => !kits.has(s.peer))) return;
    const base = hostConfig;
    const config: RunConfig = {
      seed: base.seed,
      mode: base.mode,
      depth: base.depth,
      whims: base.whims.slice(),
      players: ordered.map((s, i) => {
        const kit = kits.get(s.peer);
        const weaponId = kit?.weaponId ?? null;
        return { slot: i, name: s.name, charId: s.charId, local: false, ...(weaponId ? { weaponId } : {}) };
      }),
      metaMods: ordered.map((s) => kits.get(s.peer)?.metaMods ?? []),
      perks: ordered.map((s) => kits.get(s.peer)?.perks ?? []),
      unlocked: base.unlocked.slice(),
    };
    const peers = ordered.map((s) => s.peer);
    // 자리 번호는 판 안에서 0.. 으로 다시 매긴다 (나간 자리가 비어 있었을 수 있다)
    ordered.forEach((s, i) => (s.slot = i));
    phase = 'run';
    send({ t: 'begin', config, peers });
    publish();
    begin(config, peers);
  }

  // ── 손님 ──

  function guestControl(c: Control, from: string): void {
    if (from !== transport.hostId) return;
    switch (c.t) {
      case 'lobby':
        if (phase !== 'lobby' && phase !== 'starting') return;
        // 방장은 판을 여는 동안 대기실 모습을 보내지 않는다: 이것이 오면 누가 나가 대기실로 돌아온 것이다
        phase = 'lobby';
        seats = c.seats.map((s) => ({ ...s }));
        settings = { ...c.settings, whims: c.settings.whims.slice() };
        publish();
        return;
      case 'start': {
        if (phase !== 'lobby') return;
        phase = 'starting';
        settings = { ...c.settings, whims: c.settings.whims.slice() };
        publish();
        let kit: SeatKit = { metaMods: [], perks: [], weaponId: mine.weaponId };
        try {
          kit = myKit(settings).kit;
        } catch (err) {
          // 굴이 몫을 짓지 못하면 영구 강화 없이 든다
          console.error('[첫닭] 함께하기 몫을 짓지 못했다', err);
        }
        send({ t: 'kit', kit }, transport.hostId);
        return;
      }
      case 'begin':
        if (phase !== 'starting' && phase !== 'lobby') return;
        if (myStart === null) myStart = startOptions(settings);
        phase = 'run';
        publish();
        begin(c.config, c.peers);
        return;
      case 'bye':
        close('full');
        return;
      default:
        return;
    }
  }

  function begin(shared: RunConfig, peers: string[]): void {
    const slot = peers.indexOf(transport.selfId);
    if (slot < 0) {
      close('closed');
      return;
    }
    const config: RunConfig = JSON.parse(JSON.stringify(shared)) as RunConfig;
    for (const p of config.players) p.local = p.slot === slot;
    // 이 기기를 떠난다: 이제 판(coop)이 전송을 쥔다
    detach();
    lobby.onBegin?.({ transport, isHost, config, peers, start: myStart ?? startOptions(settings) });
  }

  function close(why: string): void {
    if (phase === 'closed') return;
    phase = 'closed';
    closedWhy = why;
    detach();
    publish();
  }

  function detach(): void {
    transport.onMessage = null;
    transport.onPeerJoin = null;
    transport.onPeerLeave = null;
    transport.onClose = null;
  }

  transport.onMessage = (data: NetData, from: string) => {
    if (typeof data !== 'string') return;
    const c = decodeControl(data);
    if (c === null) return;
    if (isHost) hostControl(c, from);
    else guestControl(c, from);
  };
  transport.onPeerLeave = (id) => {
    if (!isHost) return;
    const before = seats.length;
    seats = seats.filter((s) => s.peer !== id);
    kits.delete(id);
    if (seats.length !== before) {
      // 판을 여는 중에 누가 나갔으면 다시 대기실로
      if (phase === 'starting') {
        phase = 'lobby';
        kits = new Map();
        hostConfig = null;
      }
      broadcast();
    }
  };
  transport.onClose = (reason) => close(reason);

  const lobby: Lobby = {
    state,
    transport,
    pick(charId, weaponId) {
      if (phase !== 'lobby') return;
      mine = { charId, weaponId: weaponId ?? null };
      if (isHost) {
        const s = seats.find((x) => x.peer === transport.selfId)!;
        s.charId = charId;
        s.weaponId = mine.weaponId;
        broadcast();
      } else {
        send({ t: 'pick', charId, weaponId: mine.weaponId }, transport.hostId);
      }
    },
    setReady(ready) {
      if (isHost || phase !== 'lobby') return;
      send({ t: 'ready', ready }, transport.hostId);
    },
    setSettings(patch) {
      if (!isHost || phase !== 'lobby') return;
      settings = {
        mode: patch.mode ?? settings.mode,
        depth: patch.depth ?? settings.depth,
        whims: patch.whims ? [...new Set(patch.whims)] : settings.whims,
      };
      // 규칙이 바뀌면 손님의 채비는 풀린다 (바뀐 규칙을 보고 다시 마친다)
      for (const s of seats) if (s.peer !== transport.hostId) s.ready = false;
      broadcast();
    },
    start() {
      if (!view().canStart) return false;
      let mineBuilt: { kit: SeatKit; config: RunConfig };
      try {
        mineBuilt = myKit(settings);
      } catch (err) {
        console.error('[첫닭] 함께하기 판을 짓지 못했다', err);
        return false;
      }
      phase = 'starting';
      kits = new Map();
      hostConfig = mineBuilt.config;
      // 방장이 고른 규칙을 방장의 굴이 허락한 대로 (깊이 · 변덕)
      settings = { mode: settings.mode, depth: hostConfig.depth, whims: hostConfig.whims.slice() };
      kits.set(transport.selfId, mineBuilt.kit);
      send({ t: 'start', settings });
      publish();
      const gen = ++startGen;
      later(KIT_WAIT_MS, () => {
        if (gen === startGen) tryBegin(true);
      });
      tryBegin(false);
      return true;
    },
    leave() {
      if (phase === 'closed') return;
      try {
        send({ t: 'bye' });
      } catch {
        /* 이미 닫혔다 */
      }
      close('closed');
      transport.close();
    },
    onBegin: null,
  };

  if (!isHost) send({ t: 'hello', name: myName, charId: mine.charId, weaponId: mine.weaponId }, transport.hostId);
  else publish();
  return lobby;
}

function cleanName(raw: string): string {
  const s = String(raw ?? '')
    .replace(/[\u0000-\u001f]/g, '')
    .trim()
    .slice(0, 10);
  return s.length > 0 ? s : '손님';
}

function safeNickname(): string {
  try {
    return sessionPorts().meta.save.peek().settings.nickname;
  } catch {
    return '손님';
  }
}

// ── 판 ──────────────────────────────────────────────────────────────────────

/** 함께하기 판의 겉모습 (덧판의 동료 줄 · 지도의 바람 표시가 읽는다) */
export interface CoopView {
  room: string;
  isHost: boolean;
  slot: number;
  players: Array<{
    slot: number;
    name: string;
    charId: string;
    here: boolean;
    rtt: number | null;
    /** 쓰러져 부축을 기다린다 */
    down: boolean;
    /** 이 판에서 잡은 닭 (무리가 함께 센 것 가운데 이 자리의 몫) */
    kills: number;
  }>;
  /** 자리 → 바라는 길목 */
  wishes: Record<number, number>;
  /** [손님] 싸우는 동안 방장의 편지가 끊겼다 (방장의 탭이 오래 가려졌거나 길이 막혔다) */
  hostAway: boolean;
}

/** 지금 함께하기 판의 겉모습 (혼자 판이면 null) */
export const coopView = signal<CoopView | null>(null);

export interface NetRun {
  readonly coop: CoopHost | CoopGuest;
  readonly session: RunSession;
  /** 방을 떠난다 (판은 그대로 이 기기에 남는다) */
  close(): void;
}

/** 이 간격(ms)으로 전송 · 고르기의 시한을 돌본다 (틱이 서 있는 고르기 동안에도) */
const UPDATE_MS = 50;

/** begin 으로 이 기기의 판을 세워 지금 판으로 삼는다 */
export function startNetRun(b: NetBegin): NetRun {
  const p = sessionPorts();
  const link = linkRunHooks(p.meta);
  const wishes: Record<number, number> = {};
  const here = b.config.players.map(() => true);

  const events = {
    hostLeft: (h: Handoff, why: 'left' | 'lost' = 'left') => {
      stop();
      const soloLink = linkRunHooks(p.meta);
      const solo = continueSolo(h, soloLink.hooks);
      const s = new RunSession(solo, p, { link: soloLink, start: b.start });
      adoptSession(s);
      coopView.value = null;
      notify(why === 'lost' ? NET_TEXT.relayLost.ko : NET_TEXT.hostLeft.ko);
    },
    hostAway: (away: boolean) => {
      // 비운 동안은 덧판의 부축 알림 자리에 한 줄이 남는다 (coopView.hostAway). 돌아오면 쪽지로
      if (!away) notify(NET_TEXT.hostBack.ko);
      publish();
    },
    peerLeft: (slot: number) => {
      here[slot] = false;
      delete wishes[slot];
      notify(NET_TEXT.peerLeft.ko);
      publish();
    },
    wish: (slot: number, id: number) => {
      wishes[slot] = id;
      publish();
    },
    closed: (reason: string) => {
      // 판이 끝난 뒤(결과를 보는 중) 방이 닫힌 것은 알릴 일이 아니다
      if (reason !== 'closed' && coop.run.result === null) notify(NET_TEXT.lost.ko);
      publish();
    },
  };
  const opts = { transport: b.transport, config: b.config, peers: b.peers, hooks: link.hooks, events };
  const coop = b.isHost ? new CoopHost(opts) : new CoopGuest(opts);
  // 자리마다 잡은 닭: 세계는 누가 잡았든 판의 셈(hooks.kill)에 자리를 붙여 알린다 (방장은 제 판에서, 손님은 방장의 쓰러짐 편지로)
  const kills = b.config.players.map(() => 0);
  const w = coop.run.world;
  const countKill = w.hooks.kill;
  w.hooks.kill = (ev, slot) => {
    if (ev.egg !== true && slot >= 0 && slot < kills.length) kills[slot]!++;
    countKill(ev, slot);
  };
  const session = new RunSession(coop.run, p, { link, start: b.start, coop: true });
  session.onTick(
    () => coop.beforeTick(),
    () => coop.afterTick(),
  );

  let lastKey = '';
  function publish(): void {
    const v: CoopView = {
      room: b.transport.room,
      isHost: b.isHost,
      slot: coop.slot,
      players: b.config.players.map((pl) => {
        const body = w.players.find((x) => x.slot === pl.slot);
        return {
          slot: pl.slot,
          name: pl.name,
          charId: pl.charId,
          here: here[pl.slot] === true,
          rtt: pl.slot === coop.slot ? null : (coop.rtt.get(pl.slot) ?? null),
          down: body !== undefined && body.alive && body.downed,
          kills: kills[pl.slot] ?? 0,
        };
      }),
      wishes: { ...wishes },
      hostAway: coop instanceof CoopGuest && coop.hostAway,
    };
    // 지도를 떠나면 바람은 지운다
    if (coop.run.phase !== 'map') v.wishes = {};
    const key = JSON.stringify(v);
    if (key !== lastKey) {
      lastKey = key;
      coopView.value = v;
    }
  }

  let ticks = 0;
  const timer = setInterval(() => {
    try {
      coop.update();
      // 쓰러짐 · 부축 알림이 늦지 않게 0.2초마다 (값이 같으면 신호를 갈지 않는다)
      if (++ticks % 4 === 0) publish();
    } catch (err) {
      session.fail(err, 'net');
    }
  }, UPDATE_MS);

  let stopped = false;
  function stop(): void {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    unsubscribe();
    if (!coop.isClosed) coop.close();
  }

  adoptSession(session);
  publish();
  // 판이 닫히면 (굴로, 다시 하기) 방도 떠난다
  const unsubscribe = activeSession.subscribe((cur) => {
    if (cur !== session && !stopped) {
      stop();
      coopView.value = null;
    }
  });

  return {
    coop,
    session,
    close: () => {
      stop();
      coopView.value = null;
    },
  };
}
