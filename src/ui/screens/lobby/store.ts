/**
 * 함께하기 장의 상태. 굴의 다른 장을 펴도, 제목으로 나가도 방은 그대로 남는다(모듈에 산다).
 *
 *  choose      방 만들기 / 들어가기를 고른다
 *  connecting  중계에 붙는 중 (5초 안에 답이 없으면 problem)
 *  room        방 안 (lobby.state 를 읽는다)
 *  problem     붙지 못했다 · 방이 닫혔다: 한 줄 까닭과 할 일
 *
 * 판이 열리면(lobby.onBegin) startNetRun 이 이 기기의 판을 세워 지금 판으로 삼고, 여기는 choose 로 돌아온다.
 */
import { signal } from '@preact/signals';
import { notify } from '@/game/state';
import { t } from '@/i18n/ko';
import { ALT_WEAPON_EVERY } from '@/meta';
import { connectRelay, createLobby, relayUrlFor, RelayFailure, startNetRun, type Lobby, type LobbySettings } from '@/net';
import { Characters, Mutators, Weapons } from '@/sim/registry';
import type { CharacterDef } from '@/sim/types';
import { extrasOpen, resolveWeapon, weaponChoices } from '../../logic/depart';
import { meta } from '../../meta';

/** 방이 닫히거나 붙지 못한 까닭 (글은 coop.problem.<why>) */
export type Problem = 'unreachable' | 'noRoom' | 'full' | 'rate' | 'bad' | 'hostLeft' | 'lost' | 'startFailed';

export type Conn =
  | { kind: 'choose' }
  | { kind: 'connecting'; how: 'create' | 'join' }
  | { kind: 'room'; lobby: Lobby }
  | { kind: 'problem'; why: Problem; how: 'create' | 'join'; code: string };

export const conn = signal<Conn>({ kind: 'choose' });
/** 방 들어가기 칸에 적어 둔 번호 (장을 옮겨도 남는다) */
export const codeDraft = signal('');

/** 중계가 붙기를 기다리는 시간 (막힌 곳에서 끝없이 돌지 않게) */
export const CONNECT_TIMEOUT_MS = 5000;
/** 방 번호 글자 (server/relay.ts 의 ROOM_LETTERS 와 같다) */
export const ROOM_LETTERS = 'BCDFGHJKMNPQRSTVWXZ';
export const ROOM_CODE_LENGTH = 5;

/** 적은 글을 방 번호 꼴로: 대문자로, 번호에 없는 글자는 뺀다 */
export function cleanCode(raw: string): string {
  let out = '';
  for (const ch of raw.toUpperCase()) if (ROOM_LETTERS.includes(ch) && out.length < ROOM_CODE_LENGTH) out += ch;
  return out;
}

// ── 중계 주소 ────────────────────────────────────────────────────────────────

/** 페이지 주소의 ?relay= (시험 · 다른 중계를 가리킬 때). 저장하지 않는다 */
export function queryRelay(): string {
  try {
    return new URLSearchParams(location.search).get('relay')?.trim() ?? '';
  } catch {
    return '';
  }
}

/** 이 페이지를 내준 곳의 /relay. 파일로 열었거나 틀 안이면 없다 */
export function pageRelay(): string {
  try {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return '';
    return relayUrlFor(location.origin);
  } catch {
    return '';
  }
}

/** 지금 쓸 중계 주소: ?relay= → 설정에 적어 둔 것 → 이 페이지의 /relay */
export function relayAddress(): string {
  return queryRelay() || meta.save.value.settings.relay || pageRelay();
}

/** 사람이 적은 주소를 웹소켓 주소로: http → ws, 꼴이 없으면 ws(s):// 를 붙인다 */
export function normalizeRelay(raw: string): string {
  const s = raw.trim();
  if (s === '') return '';
  if (/^wss?:\/\//i.test(s)) return s;
  if (/^https?:\/\//i.test(s)) return s.replace(/^http/i, 'ws');
  const secure = typeof location !== 'undefined' && location.protocol === 'https:';
  return `${secure ? 'wss' : 'ws'}://${s}`;
}

// ── 나의 밤손님 ──────────────────────────────────────────────────────────────

export interface MyPick {
  char: CharacterDef;
  weaponId: string;
}

/** 굴에서 마지막으로 고른 밤손님과 연장 (잠긴 것이면 풀린 첫 밤손님) */
export function myPick(): MyPick | null {
  const save = meta.save.value;
  const chars = Characters.all();
  const char = chars.find((c) => c.id === save.last.charId && meta.isUnlocked(c)) ?? chars.find((c) => meta.isUnlocked(c)) ?? chars[0];
  if (!char) return null;
  return { char, weaponId: resolveWeapon(toolsOf(char), save.last.weaponId) };
}

/** 밤손님이 들 수 있는 연장 (굴에서 풀린 것만 open) */
export function toolsOf(char: CharacterDef): Array<{ id: string; open: boolean; need: number }> {
  return weaponChoices(char, meta.altWeaponsUnlocked(char.id), ALT_WEAPON_EVERY)
    .filter((c) => Weapons.has(c.id))
    .map((c) => ({ ...c, open: c.open && meta.isUnlocked(Weapons.get(c.id)) }));
}

/** 방장이 처음 내놓는 판의 규칙: 굴의 마지막 깊이 · 변덕 (첫 승리 전에는 이야기 · 깊이 0) */
function hostDefaults(): LobbySettings {
  const save = meta.save.value;
  if (!extrasOpen(save.counters)) return { mode: 'story', depth: 0, whims: [] };
  const depth = Math.min(Math.max(0, save.last.depth), meta.maxDepth());
  const whims = save.last.whims.filter((id) => {
    const def = Mutators.find(id);
    return def !== undefined && def.kind === 'whim' && meta.isUnlocked(def);
  });
  return { mode: 'story', depth, whims };
}

// ── 붙기 · 떠나기 ────────────────────────────────────────────────────────────

let seq = 0;
let unwatch: (() => void) | null = null;

/** 방을 연다 (방장) */
export function createRoom(): void {
  void open('create', '');
}

/** 이 번호의 방에 든다 (손님) */
export function joinRoom(code: string): void {
  const c = cleanCode(code);
  if (c.length !== ROOM_CODE_LENGTH) return;
  void open('join', c);
}

/** 붙는 중이면 그만두고, 방에 있으면 나간다. 고르는 자리로 돌아온다 */
export function leaveRoom(): void {
  seq++;
  const c = conn.peek();
  unwatch?.();
  unwatch = null;
  if (c.kind === 'room') c.lobby.leave();
  conn.value = { kind: 'choose' };
}

/** 까닭을 보고 고르는 자리로 돌아온다 */
export function backToChoose(): void {
  leaveRoom();
}

/** 실패한 것을 다시 해 본다 */
export function retry(): void {
  const c = conn.peek();
  if (c.kind !== 'problem') return;
  if (c.how === 'join') joinRoom(c.code);
  else createRoom();
}

async function open(how: 'create' | 'join', code: string): Promise<void> {
  leaveRoom();
  const my = ++seq;
  const pick = myPick();
  if (pick === null) return;
  conn.value = { kind: 'connecting', how };
  const url = normalizeRelay(relayAddress());
  let lobby: Lobby;
  try {
    if (url === '') throw new RelayFailure('unreachable');
    const t = await connectRelay(url, { room: how === 'create' ? 'create' : code, timeoutMs: CONNECT_TIMEOUT_MS });
    // 그사이 그만뒀다
    if (my !== seq) {
      t.close();
      return;
    }
    // 붙은 바로 그 차례에 대기실을 세운다 (방장의 첫 편지를 놓치지 않게)
    lobby = createLobby(t, { charId: pick.char.id, weaponId: pick.weaponId, settings: hostDefaults() });
  } catch (err) {
    if (my !== seq) return;
    conn.value = { kind: 'problem', why: relayProblem(err), how, code };
    return;
  }
  lobby.onBegin = (b) => {
    unwatch?.();
    unwatch = null;
    conn.value = { kind: 'choose' };
    try {
      startNetRun(b);
    } catch (err) {
      console.error('[cheotdak] startNetRun failed', err);
      b.transport.close();
      conn.value = { kind: 'problem', why: 'startFailed', how, code };
      notify(t('coop.problem.startFailed'));
    }
  };
  unwatch = lobby.state.subscribe((s) => {
    if (s.phase !== 'closed' || my !== seq) return;
    unwatch?.();
    unwatch = null;
    if (s.closed === 'closed') conn.value = { kind: 'choose' };
    else conn.value = { kind: 'problem', why: closedProblem(s.closed), how, code: how === 'join' ? code : '' };
  });
  conn.value = { kind: 'room', lobby };
}

function relayProblem(err: unknown): Problem {
  if (!(err instanceof RelayFailure)) return 'unreachable';
  switch (err.code) {
    case 'no-room':
      return 'noRoom';
    case 'full':
      return 'full';
    case 'rate':
      return 'rate';
    case 'bad':
      return 'bad';
    default:
      return 'unreachable';
  }
}

function closedProblem(why: string | null): Problem {
  switch (why) {
    case 'host-left':
      return 'hostLeft';
    case 'full':
      return 'full';
    case 'rate':
      return 'rate';
    default:
      return 'lost';
  }
}
