/**
 * 함께하기 (최대 넷). 덧판은 여기서만 가져다 쓴다.
 *
 *   const t = await connectRelay(relayUrlFor(location.origin), { room: 'create' }); // 방을 만든다 (방장)
 *   const t = await connectRelay(url, { room: 'BCDFG' });  // 방에 든다 (손님)
 *   const lobby = createLobby(t, { charId, weaponId });
 *   lobby.onBegin = (b) => startNetRun(b);
 */
export {
  connectRelay,
  relayUrlFor,
  RelayFailure,
  WsRelayTransport,
  LoopbackRoom,
  LoopbackTransport,
  ManualScheduler,
  realScheduler,
  type Transport,
  type NetData,
  type RelayError,
  type RelayConnectOptions,
  type Scheduler,
} from './transport';
export {
  createLobby,
  startNetRun,
  coopView,
  NET_TEXT,
  LOBBY_MAX,
  KIT_WAIT_MS,
  type Lobby,
  type LobbyOptions,
  type LobbyState,
  type LobbyPlayer,
  type LobbySeat,
  type LobbySettings,
  type SeatKit,
  type NetBegin,
  type NetRun,
  type CoopView,
} from './session';
export { CoopHost, CoopGuest, continueSolo, type Handoff, type CoopEvents, type CoopStats } from './coop';
