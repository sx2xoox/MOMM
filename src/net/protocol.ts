/**
 * 함께하기의 편지 꼴. 전송(transport.ts)은 바이트만 나르고, 무슨 뜻인지는 여기서 정한다.
 *
 * 이진 편지 (잦은 것, DataView):
 *   [판 u8 = PROTOCOL_VERSION][종류 u8][...]
 *   HOST  방장 → 모두   [틱 u32][싸움 u32][글자표][토막...]   닭 스냅숏 · 일(등장·쓰러짐·탄·장판·…) · 방장의 밤손님
 *   GUEST 손님 → 모두   [틱 u32][싸움 u32][글자표][토막...]   제 밤손님 · 제 탄·장판·아군 · 타격 보고 · 주운 것 · 먹은 탄
 *   PING / PONG        [번호 u32][보낸 때 f64]               (PONG 은 방장의 틱 u32 를 덧붙인다)
 *   틱은 보낸 기기의 world.tick, 싸움은 world.spec.seed (같은 싸움인지 가린다).
 *   글자표: 이 편지에 나온 글자(정의 id·원소·연출 이름…)를 한 번씩만 싣고, 본문은 번호로 가리킨다.
 *   토막: [토막 번호 u8][내용]. 있는 것만 싣는다. 모르는 토막 번호가 나오면 그 뒤를 버린다.
 *
 * 글 편지 (드문 것, JSON): { v: PROTOCOL_VERSION, t: '…', … } — 대기실 · 판의 흐름(RunFlow) · 재촉 · 작별.
 *
 * 닭 스냅숏 한 마리 ≈ 10바이트: 번호 varuint, x·y i16(½ 단위), 체력 비율 u8, 모습 u8(움직임 4비트 · 보는 쪽 ·
 * 대장 · 공중 · 달아남), 상태이상 비트 u8, 울음 u8. 기절 틈·머리 숫자·우두머리 값은 따로 붙는 목록에.
 * (번호는 u16 이 아니라 varuint 다: 세계의 번호는 탄과 함께 매겨져 한 싸움에서 65535 를 넘는다.)
 */
import type { Anim } from '@/render/look';
import type { RunFlow } from '@/sim/run';
import type {
  NetAllyData,
  NetAllySpawn,
  NetAllyState,
  NetEnemyDeath,
  NetEnemySpawn,
  NetFlockEvent,
  NetHit,
  NetPickup,
  NetPlayerState,
  NetShot,
  NetStatus,
  NetStrike,
  NetZone,
} from '@/sim/net';
import { ALLY_RIG_DATA_MAX } from '@/sim/net';
import type { CombatState, Element, FxEvent, KillEvent, LText, ObjectiveKind, PickupKind, RunConfig, SourceRef, StatusId, ZoneShape } from '@/sim/types';
import type { ZoneVisual } from '@/render/look';

export const PROTOCOL_VERSION = 1;

export const KIND_HOST = 2;
export const KIND_GUEST = 3;
export const KIND_PING = 4;
export const KIND_PONG = 5;

// ── 바이트 쓰기 · 읽기 ──────────────────────────────────────────────────────

export class Writer {
  private buf = new Uint8Array(1024);
  private view = new DataView(this.buf.buffer);
  pos = 0;
  readonly strings: string[] = [];
  private readonly strIndex = new Map<string, number>();

  private room(n: number): void {
    if (this.pos + n <= this.buf.length) return;
    let size = this.buf.length * 2;
    while (size < this.pos + n) size *= 2;
    const next = new Uint8Array(size);
    next.set(this.buf.subarray(0, this.pos));
    this.buf = next;
    this.view = new DataView(next.buffer);
  }

  u8(v: number): void {
    this.room(1);
    this.buf[this.pos++] = v & 0xff;
  }
  u16(v: number): void {
    this.room(2);
    this.view.setUint16(this.pos, v & 0xffff, true);
    this.pos += 2;
  }
  u32(v: number): void {
    this.room(4);
    this.view.setUint32(this.pos, v >>> 0, true);
    this.pos += 4;
  }
  i16(v: number): void {
    this.room(2);
    this.view.setInt16(this.pos, Math.max(-32768, Math.min(32767, Math.round(v))), true);
    this.pos += 2;
  }
  f32(v: number): void {
    this.room(4);
    this.view.setFloat32(this.pos, v, true);
    this.pos += 4;
  }
  f64(v: number): void {
    this.room(8);
    this.view.setFloat64(this.pos, v, true);
    this.pos += 8;
  }
  /** 0 이상의 정수 (7비트씩) */
  vu(v: number): void {
    let n = Math.max(0, Math.floor(v));
    while (n >= 0x80) {
      this.u8((n % 0x80) | 0x80);
      n = Math.floor(n / 0x80);
    }
    this.u8(n);
  }
  /** 부호 있는 정수 (지그재그) */
  vi(v: number): void {
    const n = Math.round(v);
    this.vu(n >= 0 ? n * 2 : -n * 2 - 1);
  }
  /** 글자표의 번호로 쓴다 */
  str(s: string): void {
    let i = this.strIndex.get(s);
    if (i === undefined) {
      i = this.strings.length;
      this.strings.push(s);
      this.strIndex.set(s, i);
    }
    this.vu(i);
  }
  /** 글자를 그 자리에 쓴다 (UTF-8) */
  text(s: string): void {
    const b = encoder.encode(s);
    this.vu(b.length);
    this.room(b.length);
    this.buf.set(b, this.pos);
    this.pos += b.length;
  }
  bytes(b: Uint8Array): void {
    this.room(b.length);
    this.buf.set(b, this.pos);
    this.pos += b.length;
  }
  /** 지금까지 쓴 것 (복사본) */
  finish(): Uint8Array {
    return this.buf.slice(0, this.pos);
  }
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export class NetDecodeError extends Error {}

export class Reader {
  private readonly view: DataView;
  pos = 0;
  strings: string[] = [];

  constructor(private readonly buf: Uint8Array) {
    this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  }

  get left(): number {
    return this.buf.length - this.pos;
  }

  private need(n: number): void {
    if (this.pos + n > this.buf.length) throw new NetDecodeError('[net] 편지가 짧다');
  }

  u8(): number {
    this.need(1);
    return this.buf[this.pos++];
  }
  u16(): number {
    this.need(2);
    const v = this.view.getUint16(this.pos, true);
    this.pos += 2;
    return v;
  }
  u32(): number {
    this.need(4);
    const v = this.view.getUint32(this.pos, true);
    this.pos += 4;
    return v;
  }
  i16(): number {
    this.need(2);
    const v = this.view.getInt16(this.pos, true);
    this.pos += 2;
    return v;
  }
  f32(): number {
    this.need(4);
    const v = this.view.getFloat32(this.pos, true);
    this.pos += 4;
    return v;
  }
  f64(): number {
    this.need(8);
    const v = this.view.getFloat64(this.pos, true);
    this.pos += 8;
    return v;
  }
  vu(): number {
    let n = 0;
    let mul = 1;
    for (let i = 0; i < 8; i++) {
      const b = this.u8();
      n += (b & 0x7f) * mul;
      if ((b & 0x80) === 0) return n;
      mul *= 0x80;
    }
    throw new NetDecodeError('[net] 수가 너무 길다');
  }
  vi(): number {
    const n = this.vu();
    return n % 2 === 0 ? n / 2 : -(n + 1) / 2;
  }
  str(): string {
    const i = this.vu();
    const s = this.strings[i];
    if (s === undefined) throw new NetDecodeError('[net] 글자표에 없는 번호');
    return s;
  }
  text(): string {
    const n = this.vu();
    this.need(n);
    const s = decoder.decode(this.buf.subarray(this.pos, this.pos + n));
    this.pos += n;
    return s;
  }
}

// ── 짜 맞추는 꼴 (codec) ────────────────────────────────────────────────────

export interface Codec<T> {
  w(wr: Writer, v: T): void;
  r(rd: Reader): T;
}

const codec = <T>(w: (wr: Writer, v: T) => void, r: (rd: Reader) => T): Codec<T> => ({ w, r });

export const U8 = codec<number>((w, v) => w.u8(v), (r) => r.u8());
export const U32 = codec<number>((w, v) => w.u32(v), (r) => r.u32());
export const F32 = codec<number>((w, v) => w.f32(v), (r) => r.f32());
export const F64 = codec<number>((w, v) => w.f64(v), (r) => r.f64());
export const VU = codec<number>((w, v) => w.vu(v), (r) => r.vu());
export const VI = codec<number>((w, v) => w.vi(v), (r) => r.vi());
export const BOOL = codec<boolean>((w, v) => w.u8(v ? 1 : 0), (r) => r.u8() !== 0);
export const STR = codec<string>((w, v) => w.str(v), (r) => r.str());
/** 글자표의 글자를 좁은 꼴로 (원소 · 상태이상 이름처럼 정해진 것) */
const ENUM = <T extends string>(): Codec<T> => STR as unknown as Codec<T>;

export function arr<T>(c: Codec<T>): Codec<T[]> {
  return codec(
    (w, v) => {
      w.vu(v.length);
      for (const x of v) c.w(w, x);
    },
    (r) => {
      const n = r.vu();
      if (n > r.left) throw new NetDecodeError('[net] 목록이 편지보다 길다');
      const out: T[] = [];
      for (let i = 0; i < n; i++) out.push(c.r(r));
      return out;
    },
  );
}

/** null 일 수 있다 */
export function nul<T>(c: Codec<T>): Codec<T | null> {
  return codec(
    (w, v) => {
      w.u8(v === null ? 0 : 1);
      if (v !== null) c.w(w, v);
    },
    (r) => (r.u8() === 0 ? null : c.r(r)),
  );
}

type Fields<T> = { [K in keyof T]-?: Codec<T[K]> };

/**
 * 필드 차례대로. 빠질 수 있는 필드(?:)는 opt 로 감싼 꼴을 주고, 앞에 붙는 "있음" 비트로 가린다.
 * 받은 객체에는 있던 필드만 생긴다 (보낸 것과 같은 꼴).
 */
export function obj<T extends object>(fields: Fields<T>, optional: ReadonlyArray<keyof T> = []): Codec<T> {
  const keys = Object.keys(fields) as Array<keyof T>;
  const opts = keys.filter((k) => optional.indexOf(k) >= 0);
  if (opts.length > 8) throw new Error('[net] 빠질 수 있는 필드는 여덟까지');
  return codec(
    (w, v) => {
      if (opts.length > 0) {
        let bits = 0;
        for (let i = 0; i < opts.length; i++) if (v[opts[i]] !== undefined) bits |= 1 << i;
        w.u8(bits);
      }
      for (const k of keys) {
        const val = v[k];
        if (val === undefined && opts.indexOf(k) >= 0) continue;
        fields[k].w(w, val);
      }
    },
    (r) => {
      const bits = opts.length > 0 ? r.u8() : 0;
      const out = {} as T;
      for (const k of keys) {
        const oi = opts.indexOf(k);
        if (oi >= 0 && (bits & (1 << oi)) === 0) continue;
        out[k] = fields[k].r(r);
      }
      return out;
    },
  );
}

/** 빠질 수 있는 필드의 꼴 (obj 의 optional 과 함께 쓴다) */
const opt = <T>(c: Codec<T>): Codec<T | undefined> => c as Codec<T | undefined>;

// ── 시뮬레이션의 편지들 ─────────────────────────────────────────────────────

const LTEXT: Codec<LText> = obj<LText>({ ko: STR, en: opt(STR) }, ['en']);
const SOURCE: Codec<SourceRef> = obj<SourceRef>({ kind: ENUM<SourceRef['kind']>(), id: STR });
export const STATUS: Codec<NetStatus> = obj<NetStatus>({ id: ENUM<StatusId>(), power: F32, duration: F32, stacks: VU });
const STATUSES = nul(arr(STATUS));

export const SHOT: Codec<NetShot> = obj<NetShot>({
  id: VU,
  ownerId: VI,
  proj: STR,
  x: F32,
  y: F32,
  angle: F32,
  speed: F32,
  life: F32,
  damage: F32,
  element: ENUM<Element>(),
  size: F32,
  pierce: VI,
  bounce: VI,
  args: arr(F32),
  tx: F32,
  ty: F32,
  seed: F64,
  status: STATUSES,
});

/** 장판의 모양: 종류 이름 + 수 둘 */
const SHAPE: Codec<ZoneShape> = codec(
  (w, s) => {
    w.str(s.kind);
    switch (s.kind) {
      case 'circle':
        w.f32(s.r);
        break;
      case 'ring':
        w.f32(s.r);
        w.f32(s.width);
        break;
      case 'rect':
        w.f32(s.w);
        w.f32(s.h);
        break;
      case 'cone':
        w.f32(s.r);
        w.f32(s.arc);
        break;
      case 'line':
        w.f32(s.len);
        w.f32(s.width);
        break;
    }
  },
  (r) => {
    const kind = r.str();
    switch (kind) {
      case 'circle':
        return { kind, r: r.f32() };
      case 'ring':
        return { kind, r: r.f32(), width: r.f32() };
      case 'rect':
        return { kind, w: r.f32(), h: r.f32() };
      case 'cone':
        return { kind, r: r.f32(), arc: r.f32() };
      case 'line':
        return { kind, len: r.f32(), width: r.f32() };
      default:
        throw new NetDecodeError(`[net] 모르는 장판 모양 ${kind}`);
    }
  },
);

/**
 * 장판 하나. NetZone.outlive 는 여기에 싣지 않고 끝 토막(zoneMarks)으로 따로 보낸다:
 * 이 꼴에 필드를 더하면 그것을 모르는 판이 뒤의 장판을 어긋나게 읽는다
 */
export const ZONE: Codec<NetZone> = obj<Omit<NetZone, 'outlive'>>(
  {
    id: VU,
    team: U8 as Codec<0 | 1>,
    ownerId: VI,
    x: F32,
    y: F32,
    angle: F32,
    shape: SHAPE,
    visual: ENUM<ZoneVisual>(),
    color: nul(STR),
    delay: F32,
    duration: F32,
    tick: F32,
    damage: F32,
    status: STATUSES,
    follow: BOOL,
    grow: F32,
    slow: F32,
    sweep: BOOL,
    attacker: nul(STR),
    gauge: opt(F32),
  },
  ['gauge'],
) as Codec<NetZone>;

export const SPAWN: Codec<NetEnemySpawn> = obj<NetEnemySpawn>(
  {
    id: VU,
    defId: STR,
    boss: BOOL,
    x: F32,
    y: F32,
    maxHp: F32,
    flockId: VI,
    rank: VI,
    leader: BOOL,
    elite: BOOL,
    affixes: arr(STR),
    scale: F32,
    spawnT: F32,
    egg: opt(STR),
  },
  ['egg'],
);

export const KILL: Codec<KillEvent> = obj<KillEvent>(
  {
    defId: STR,
    enemyId: VU,
    flockId: VI,
    x: F32,
    y: F32,
    elite: BOOL,
    leader: BOOL,
    boss: BOOL,
    usurp: VU,
    maxHp: F32,
    source: SOURCE,
    statuses: arr(ENUM<StatusId>()),
    egg: opt(BOOL),
  },
  ['egg'],
);

export const DEATH: Codec<NetEnemyDeath> = obj<NetEnemyDeath>({ id: VU, slot: VI, kill: nul(KILL), crowCut: BOOL });

export const STRIKE: Codec<NetStrike> = obj<NetStrike>(
  {
    x: F32,
    y: F32,
    r: F32,
    damage: F32,
    status: STATUSES,
    attackerId: VI,
    attacker: nul(STR),
    touchOff: opt(BOOL),
  },
  ['touchOff'],
);

export const PICKUP: Codec<NetPickup> = obj<NetPickup>({ id: VU, kind: ENUM<PickupKind>(), x: F32, y: F32, value: F32 });
export const GONE: Codec<{ id: number; slot: number }> = obj({ id: VU, slot: VI });

export const FLOCK: Codec<NetFlockEvent> = codec(
  (w, ev) => {
    w.str(ev.type);
    switch (ev.type) {
      case 'leaderDown':
        w.vi(ev.flockId);
        w.vu(ev.usurp);
        w.f32(ev.x);
        w.f32(ev.y);
        break;
      case 'promote':
        w.vi(ev.flockId);
        w.vu(ev.enemyId);
        w.f32(ev.maxHp);
        w.f32(ev.scale);
        arr(STR).w(w, ev.affixes);
        break;
      case 'crowCut':
        w.vi(ev.slot);
        w.f32(ev.x);
        w.f32(ev.y);
        break;
      case 'dawn':
        break;
    }
  },
  (r) => {
    const type = r.str();
    switch (type) {
      case 'leaderDown':
        return { type, flockId: r.vi(), usurp: r.vu(), x: r.f32(), y: r.f32() };
      case 'promote':
        return { type, flockId: r.vi(), enemyId: r.vu(), maxHp: r.f32(), scale: r.f32(), affixes: arr(STR).r(r) };
      case 'crowCut':
        return { type, slot: r.vi(), x: r.f32(), y: r.f32() };
      case 'dawn':
        return { type };
      default:
        throw new NetDecodeError(`[net] 모르는 무리의 일 ${type}`);
    }
  },
);

export const FX: Codec<FxEvent> = obj<FxEvent>(
  { kind: STR, x: F32, y: F32, a: opt(F32), s: opt(F32), n: opt(F32), c: opt(STR), str: opt(STR), id: opt(VU) },
  ['a', 's', 'n', 'c', 'str', 'id'],
);

export const PLAYER: Codec<NetPlayerState> = obj<NetPlayerState>({
  slot: U8,
  x: F32,
  y: F32,
  vx: F32,
  vy: F32,
  aim: F32,
  hp: F32,
  maxHp: F32,
  shield: F32,
  alive: BOOL,
  downed: BOOL,
  revive: F32,
  dashT: F32,
  iframes: F32,
});

const FROM = obj({ x: F32, y: F32, dir: F32 });

export const HIT: Codec<NetHit> = obj<NetHit>(
  {
    enemyId: VU,
    damage: F32,
    element: ENUM<Element>(),
    crit: BOOL,
    kx: F32,
    ky: F32,
    statuses: STATUSES,
    slot: U8,
    source: SOURCE,
    from: opt(FROM),
  },
  ['from'],
);

export const ALLY_SPAWN: Codec<NetAllySpawn> = obj<NetAllySpawn>({ id: VU, defId: STR, ownerId: U8, x: F32, y: F32, life: F32, hp: F32 });
export const ALLY_STATE: Codec<NetAllyState> = obj<NetAllyState>({
  id: VU,
  x: F32,
  y: F32,
  facing: codec<1 | -1>((w, v) => w.u8(v < 0 ? 1 : 0), (r) => (r.u8() === 1 ? -1 : 1)),
  anim: ENUM<Anim>(),
  hp: F32,
});
/** 아군 그림의 data 몫: [수 u8][이름 · 값 f64]... 이름은 ALLY_RIG_DATA_MAX 개까지 (넘으면 깨진 편지) */
const RIG_DATA = codec<Record<string, number>>(
  (w, v) => {
    const keys = Object.keys(v).slice(0, ALLY_RIG_DATA_MAX);
    w.u8(keys.length);
    for (const k of keys) {
      w.str(k);
      w.f64(v[k]!);
    }
  },
  (r) => {
    const n = r.u8();
    if (n > ALLY_RIG_DATA_MAX) throw new NetDecodeError('[net] 아군 data 가 너무 많다');
    const out: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const k = r.str();
      out[k] = r.f64();
    }
    return out;
  },
);
export const ALLY_DATA: Codec<NetAllyData> = obj<NetAllyData>({ id: VU, data: RIG_DATA });

export const COMBAT: Codec<CombatState> = obj<CombatState>({
  objective: ENUM<ObjectiveKind>(),
  progress: F32,
  count: F32,
  goal: F32,
  time: F32,
  cleared: BOOL,
  dawn: F32,
  bossId: VI,
  flocks: VU,
});

/** 팀의 낟알 · 단계 (방장) */
export interface TeamState {
  xp: number;
  level: number;
}
export const TEAM: Codec<TeamState> = obj<TeamState>({ xp: F32, level: VU });

// ── 닭 스냅숏 ───────────────────────────────────────────────────────────────

/** 움직임 이름 ↔ 4비트 번호. 모르는 것은 0(idle) */
export const ANIMS: readonly Anim[] = ['idle', 'walk', 'windup', 'attack', 'crow', 'stun', 'hurt', 'spawn', 'fly', 'burrow'];

/** 우두머리 체력바가 읽는 값 (체력은 줄지 않게 그대로) */
export interface WireBoss {
  hp: number;
  phase: number;
  invuln: boolean;
  introT: number;
  barkT: number;
  bark: LText | null;
}

/** 스냅숏의 닭 하나 (전선 위의 꼴) */
export interface WireEnemy {
  id: number;
  /** ½ 단위로 반올림된다 */
  x: number;
  y: number;
  /** 체력 비율 0..255 (0 = 쓰러짐, 살아 있으면 1 이상) */
  hp: number;
  anim: Anim;
  facing: 1 | -1;
  leader: boolean;
  air: boolean;
  flee: boolean;
  /** 상태이상 비트 (STATUS_BIT) */
  status: number;
  /** 울음 0..255 */
  crow: number;
  lock?: number;
  head?: number;
  boss?: WireBoss;
}

const BOSS: Codec<WireBoss> = obj<WireBoss>({ hp: F64, phase: U8, invuln: BOOL, introT: F32, barkT: F32, bark: nul(LTEXT) });
const EXTRA = obj<{ id: number; lock?: number; head?: number; boss?: WireBoss }>(
  { id: VU, lock: opt(F32), head: opt(F64), boss: opt(BOSS) },
  ['lock', 'head', 'boss'],
);

export const SNAP: Codec<WireEnemy[]> = codec(
  (w, list) => {
    w.vu(list.length);
    let extras = 0;
    for (const e of list) {
      w.vu(e.id);
      w.i16(e.x * 2);
      w.i16(e.y * 2);
      w.u8(e.hp);
      const a = ANIMS.indexOf(e.anim);
      w.u8((a < 0 ? 0 : a) | (e.facing < 0 ? 16 : 0) | (e.leader ? 32 : 0) | (e.air ? 64 : 0) | (e.flee ? 128 : 0));
      w.u8(e.status);
      w.u8(e.crow);
      if (e.lock !== undefined || e.head !== undefined || e.boss !== undefined) extras++;
    }
    w.vu(extras);
    for (const e of list) {
      if (e.lock === undefined && e.head === undefined && e.boss === undefined) continue;
      EXTRA.w(w, { id: e.id, lock: e.lock, head: e.head, boss: e.boss });
    }
  },
  (r) => {
    const n = r.vu();
    if (n * 9 > r.left) throw new NetDecodeError('[net] 스냅숏이 편지보다 길다');
    const list: WireEnemy[] = [];
    const byId = new Map<number, WireEnemy>();
    for (let i = 0; i < n; i++) {
      const id = r.vu();
      const x = r.i16() / 2;
      const y = r.i16() / 2;
      const hp = r.u8();
      const f = r.u8();
      const e: WireEnemy = {
        id,
        x,
        y,
        hp,
        anim: ANIMS[f & 15] ?? 'idle',
        facing: (f & 16) !== 0 ? -1 : 1,
        leader: (f & 32) !== 0,
        air: (f & 64) !== 0,
        flee: (f & 128) !== 0,
        status: r.u8(),
        crow: r.u8(),
      };
      list.push(e);
      byId.set(id, e);
    }
    const extras = r.vu();
    for (let i = 0; i < extras; i++) {
      const x = EXTRA.r(r);
      const e = byId.get(x.id);
      if (e === undefined) continue;
      if (x.lock !== undefined) e.lock = x.lock;
      if (x.head !== undefined) e.head = x.head;
      if (x.boss !== undefined) e.boss = x.boss;
    }
    return list;
  },
);

/** 체력을 비율 바이트로: 살아 있으면 1 이상 (복제본이 쓰러진 듯 보이지 않게) */
export function hpByte(hp: number, maxHp: number): number {
  if (!(hp > 0)) return 0;
  if (!(maxHp > 0)) return 255;
  return Math.max(1, Math.min(255, Math.ceil((hp / maxHp) * 255)));
}

export function crowByte(crow: number): number {
  return Math.max(0, Math.min(255, Math.round(crow * 255)));
}

// ── 편지 한 통 (토막들) ─────────────────────────────────────────────────────

/** 편지 한 통에 실을 수 있는 것. 빈 목록 · 없는 것은 싣지 않는다 */
export interface FrameBody {
  snap?: WireEnemy[];
  spawns?: NetEnemySpawn[];
  deaths?: NetEnemyDeath[];
  enemyShots?: NetShot[];
  shots?: NetShot[];
  enemyZones?: NetZone[];
  zones?: NetZone[];
  strikes?: NetStrike[];
  pickupSpawns?: NetPickup[];
  pickupGone?: Array<{ id: number; slot: number }>;
  flock?: NetFlockEvent[];
  props?: number[];
  fx?: FxEvent[];
  eaten?: number[];
  players?: NetPlayerState[];
  hits?: NetHit[];
  takes?: number[];
  allySpawns?: NetAllySpawn[];
  allyStates?: NetAllyState[];
  allyGone?: number[];
  combat?: CombatState;
  team?: TeamState;
  /** 아군 그림의 data 몫 (설 때 · 바뀔 때). 끝 토막이라 이것을 모르는 판도 앞의 것은 읽는다 */
  allyData?: NetAllyData[];
  /** 일찍 걷은 장판의 id (편지함의 zoneEnds). 끝 토막이다. 받는 쪽은 world.endZoneById */
  zoneEnds?: number[];
}

export interface Frame extends FrameBody {
  kind: typeof KIND_HOST | typeof KIND_GUEST;
  /** 보낸 기기의 world.tick */
  tick: number;
  /** 보낸 기기의 싸움 (world.spec.seed). 싸움 밖이면 0 */
  fight: number;
}

/**
 * 토막의 이름. zoneMarks 는 편지 안에서만 쓰는 토막이다: 이 편지의 장판(enemyZones · zones) 가운데
 * 제 수명대로 꺼지는 것(NetZone.outlive)의 id. encodeFrame 이 NetZone.outlive 에서 채우고, decodeFrame 이 장판에 되돌려 넣는다
 */
type SectionKey = keyof FrameBody | 'zoneMarks';

/** 토막 번호 → 이름 · 꼴. 번호는 바꾸지 않는다 (새 것은 끝에 붙인다) */
const SECTIONS: ReadonlyArray<[number, SectionKey, Codec<never>]> = (
  [
    [1, 'snap', SNAP],
    [2, 'spawns', arr(SPAWN)],
    [3, 'deaths', arr(DEATH)],
    [4, 'enemyShots', arr(SHOT)],
    [5, 'shots', arr(SHOT)],
    [6, 'enemyZones', arr(ZONE)],
    [7, 'zones', arr(ZONE)],
    [8, 'strikes', arr(STRIKE)],
    [9, 'pickupSpawns', arr(PICKUP)],
    [10, 'pickupGone', arr(GONE)],
    [11, 'flock', arr(FLOCK)],
    [12, 'props', arr(VU)],
    [13, 'fx', arr(FX)],
    [14, 'eaten', arr(VU)],
    [15, 'players', arr(PLAYER)],
    [16, 'hits', arr(HIT)],
    [17, 'takes', arr(VU)],
    [18, 'allySpawns', arr(ALLY_SPAWN)],
    [19, 'allyStates', arr(ALLY_STATE)],
    [20, 'allyGone', arr(VU)],
    [21, 'combat', COMBAT],
    [22, 'team', TEAM],
    [23, 'allyData', arr(ALLY_DATA)],
    [24, 'zoneMarks', arr(VU)],
    [25, 'zoneEnds', arr(VU)],
  ] as Array<[number, SectionKey, Codec<unknown>]>
).map(([n, k, c]) => [n, k, c as Codec<never>]);

const SECTION_BY_ID = new Map(SECTIONS.map((s) => [s[0], s]));

/** 실을 것이 있는가 (빈 목록은 없는 것) */
function present(v: unknown): boolean {
  return v !== undefined && v !== null && (!Array.isArray(v) || v.length > 0);
}

export function frameIsEmpty(f: FrameBody): boolean {
  for (const [, key] of SECTIONS) if (key !== 'zoneMarks' && present(f[key])) return false;
  return true;
}

/** 편지의 장판 가운데 제 수명대로 꺼지는 것의 id */
function outliveIds(f: FrameBody): number[] {
  const out: number[] = [];
  for (const list of [f.enemyZones, f.zones]) if (list) for (const z of list) if (z.outlive === true) out.push(z.id);
  return out;
}

export function encodeFrame(f: Frame): ArrayBuffer {
  const body = new Writer();
  const marks = outliveIds(f);
  for (const [id, key, c] of SECTIONS) {
    const v = key === 'zoneMarks' ? marks : f[key];
    if (!present(v)) continue;
    body.u8(id);
    c.w(body, v as never);
  }
  const head = new Writer();
  head.u8(PROTOCOL_VERSION);
  head.u8(f.kind);
  head.u32(f.tick);
  head.u32(f.fight);
  head.vu(body.strings.length);
  for (const s of body.strings) head.text(s);
  head.bytes(body.finish());
  const out = head.finish();
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
}

/** 이진 편지의 종류 (판이 다르거나 비었으면 -1) */
export function binaryKind(data: ArrayBuffer): number {
  if (data.byteLength < 2) return -1;
  const b = new Uint8Array(data, 0, 2);
  return b[0] === PROTOCOL_VERSION ? b[1] : -1;
}

export function decodeFrame(data: ArrayBuffer): Frame {
  const r = new Reader(new Uint8Array(data));
  if (r.u8() !== PROTOCOL_VERSION) throw new NetDecodeError('[net] 판이 다른 편지');
  const kind = r.u8();
  if (kind !== KIND_HOST && kind !== KIND_GUEST) throw new NetDecodeError('[net] 싸움 편지가 아니다');
  const f: Frame = { kind, tick: r.u32(), fight: r.u32() };
  const n = r.vu();
  if (n > r.left) throw new NetDecodeError('[net] 글자표가 편지보다 길다');
  const strings: string[] = [];
  for (let i = 0; i < n; i++) strings.push(r.text());
  r.strings = strings;
  while (r.left > 0) {
    const sec = SECTION_BY_ID.get(r.u8());
    // 모르는 토막(새 판의 것): 그 뒤는 읽을 수 없으니 버린다
    if (sec === undefined) break;
    (f as unknown as Record<string, unknown>)[sec[1]] = (sec[2] as Codec<unknown>).r(r);
  }
  const raw = f as Frame & { zoneMarks?: number[] };
  const marks = raw.zoneMarks;
  if (marks !== undefined) {
    delete raw.zoneMarks;
    for (const list of [f.enemyZones, f.zones]) if (list) for (const z of list) if (marks.indexOf(z.id) >= 0) z.outlive = true;
  }
  return f;
}

// ── 핑 ──────────────────────────────────────────────────────────────────────

export interface Ping {
  kind: typeof KIND_PING | typeof KIND_PONG;
  id: number;
  /** 보낸 이의 시계(ms) */
  sent: number;
  /** PONG: 대답한 이의 world.tick */
  tick?: number;
}

export function encodePing(p: Ping): ArrayBuffer {
  const w = new Writer();
  w.u8(PROTOCOL_VERSION);
  w.u8(p.kind);
  w.u32(p.id);
  w.f64(p.sent);
  if (p.kind === KIND_PONG) w.u32(p.tick ?? 0);
  const out = w.finish();
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
}

export function decodePing(data: ArrayBuffer): Ping {
  const r = new Reader(new Uint8Array(data));
  if (r.u8() !== PROTOCOL_VERSION) throw new NetDecodeError('[net] 판이 다른 편지');
  const kind = r.u8();
  if (kind !== KIND_PING && kind !== KIND_PONG) throw new NetDecodeError('[net] 핑이 아니다');
  const p: Ping = { kind, id: r.u32(), sent: r.f64() };
  if (kind === KIND_PONG) p.tick = r.u32();
  return p;
}

// ── 글 편지 (드문 것) ───────────────────────────────────────────────────────

/** 대기실의 자리 하나 */
export interface LobbySeat {
  /** 자리 번호 0..3 (방장 = 0) */
  slot: number;
  /** 전송의 번호 */
  peer: string;
  name: string;
  charId: string;
  weaponId: string | null;
  ready: boolean;
}

/** 방장이 정하는 판 (오늘 밤 · 직접 짠 판은 함께하기에 없다) */
export interface LobbySettings {
  mode: 'story' | 'endless';
  depth: number;
  whims: string[];
}

/** 판이 열릴 때 기기마다 제 굴에서 짓는 몫: 영구 강화 · 특전, 그리고 그 굴이 허락한 연장 */
export interface SeatKit {
  metaMods: RunConfig['metaMods'][number];
  perks: string[];
  weaponId: string | null;
}

export type Control =
  /** 손님 → 방장: 들어왔다 */
  | { t: 'hello'; name: string; charId: string; weaponId: string | null }
  /** 손님 → 방장: 밤손님 · 연장을 바꿨다, 채비를 마쳤다(또는 풀었다) */
  | { t: 'pick'; charId: string; weaponId: string | null }
  | { t: 'ready'; ready: boolean }
  /** 방장 → 모두: 대기실의 모습 */
  | { t: 'lobby'; seats: LobbySeat[]; settings: LobbySettings }
  /** 방장 → 모두: 판을 연다. 저마다 제 몫(kit)을 지어 방장에게 보낸다 */
  | { t: 'start'; settings: LobbySettings }
  /** 손님 → 방장: 제 몫 */
  | { t: 'kit'; kit: SeatKit }
  /** 방장 → 모두: 판의 설정 (모두 local=false). 받는 이는 제 자리를 local 로 하여 같은 판을 만든다. peers: 자리 → 전송 번호 */
  | { t: 'begin'; config: RunConfig; peers: string[] }
  /** 판의 흐름 (방장 → 손님: node·step·event·wait·go·end·sync / 손님 → 방장: done·wish) */
  | { t: 'flow'; f: RunFlow }
  /** 방장 → 손님: 고르기 n 의 시간이 다 됐다. 첫 것으로 마저 끝내라 */
  | { t: 'force'; n: number }
  /** 지도에서 바라는 길목 (모두에게 보이려고 방장이 되돌려 보낸다) */
  | { t: 'wish'; slot: number; id: number }
  /** 방을 떠난다 (말없이 끊겨도 같은 일이 된다) */
  | { t: 'bye' };

const CONTROL_KINDS: ReadonlySet<string> = new Set<Control['t']>(['hello', 'pick', 'ready', 'lobby', 'start', 'kit', 'begin', 'flow', 'force', 'wish', 'bye']);

export function encodeControl(c: Control): string {
  return JSON.stringify({ v: PROTOCOL_VERSION, ...c });
}

/** 글 편지를 읽는다. 판이 다르거나 깨졌으면 null */
export function decodeControl(text: string): Control | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const m = raw as { v?: unknown; t?: unknown };
  if (m.v !== PROTOCOL_VERSION || typeof m.t !== 'string' || !CONTROL_KINDS.has(m.t)) return null;
  const { v: _v, ...rest } = m as Record<string, unknown>;
  // 꼴이 어긋난 편지(다른 판의 게임 · 깨진 기기)는 받지 않는다: 받는 쪽이 필드를 믿고 쓴다
  return controlShapeOk(rest) ? (rest as unknown as Control) : null;
}

// 글 편지의 꼴 검사. 숫자는 유한한 정수, 글은 짧게, 목록은 짧게 (한 편지가 기기를 멈추게 하지 못하게)
const isInt = (v: unknown, lo: number, hi: number): boolean => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const isStr = (v: unknown, max = 200): boolean => typeof v === 'string' && v.length <= max;
const isStrOrNull = (v: unknown): boolean => v === null || isStr(v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isList = (v: unknown, max: number, each: (x: unknown) => boolean): boolean => Array.isArray(v) && v.length <= max && v.every(each);
/** 판 안의 번호 · 단계 · 고르기 번호가 넘지 않을 값 */
const BIG = 1_000_000;

function statModOk(v: unknown): boolean {
  if (!isObj(v) || !isStr(v.stat, 64)) return false;
  for (const k of ['add', 'pct', 'mult'] as const) if (v[k] !== undefined && !(typeof v[k] === 'number' && Number.isFinite(v[k]))) return false;
  return true;
}

function settingsOk(v: unknown): boolean {
  return isObj(v) && (v.mode === 'story' || v.mode === 'endless') && isInt(v.depth, 0, 99) && isList(v.whims, 64, (x) => isStr(x, 64));
}

function flowOk(f: unknown): boolean {
  if (!isObj(f)) return false;
  switch (f.t) {
    case 'node':
    case 'wish':
      return isInt(f.id, -1, 4096);
    case 'step':
      return isInt(f.level, 0, 9999) && typeof f.cleared === 'boolean' && (f.crows === undefined || isInt(f.crows, 0, BIG));
    case 'event':
      return isInt(f.index, -1, 64);
    case 'wait':
      return isInt(f.n, 0, BIG) && isList(f.slots, 8, (x) => isInt(x, 0, 7));
    case 'go':
    case 'done':
      return isInt(f.n, 0, BIG);
    case 'end':
      return typeof f.won === 'boolean' && isStrOrNull(f.killedBy);
    case 'sync':
      return isInt(f.act, 0, 999) && isInt(f.depth, 0, 999) && isStr(f.biomeId, 64) && isInt(f.level, 0, 9999) && typeof f.xp === 'number' && Number.isFinite(f.xp) && isObj(f.map) && Array.isArray(f.map.nodes);
    default:
      return false;
  }
}

/** 글 편지 하나의 꼴이 맞는가 (t 는 이미 알려진 종류) */
export function controlShapeOk(c: Record<string, unknown>): boolean {
  switch (c.t) {
    case 'hello':
      return isStr(c.name) && isStr(c.charId, 64) && isStrOrNull(c.weaponId);
    case 'pick':
      return isStr(c.charId, 64) && isStrOrNull(c.weaponId);
    case 'ready':
      return typeof c.ready === 'boolean';
    case 'lobby':
      return (
        settingsOk(c.settings) &&
        isList(c.seats, 8, (x) => isObj(x) && isInt(x.slot, 0, 7) && isStr(x.peer, 16) && isStr(x.name) && isStr(x.charId, 64) && isStrOrNull(x.weaponId) && typeof x.ready === 'boolean')
      );
    case 'start':
      return settingsOk(c.settings);
    case 'kit':
      return isObj(c.kit) && isList(c.kit.metaMods, 512, statModOk) && isList(c.kit.perks, 256, (x) => isStr(x, 64)) && isStrOrNull(c.kit.weaponId);
    case 'begin':
      return isObj(c.config) && Array.isArray(c.config.players) && isList(c.peers, 8, (x) => isStr(x, 16));
    case 'flow':
      return flowOk(c.f);
    case 'force':
      return isInt(c.n, 0, BIG);
    case 'wish':
      return isInt(c.slot, 0, 7) && isInt(c.id, -1, 4096);
    case 'bye':
      return true;
    default:
      return false;
  }
}
