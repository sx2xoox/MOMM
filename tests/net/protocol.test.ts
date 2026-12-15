import { describe, expect, it } from 'vitest';
import {
  ALLY_SPAWN,
  ALLY_STATE,
  binaryKind,
  COMBAT,
  crowByte,
  decodeControl,
  decodeFrame,
  decodePing,
  DEATH,
  encodeControl,
  encodeFrame,
  encodePing,
  frameIsEmpty,
  FX,
  HIT,
  hpByte,
  KIND_GUEST,
  KIND_HOST,
  KIND_PING,
  KIND_PONG,
  NetDecodeError,
  PICKUP,
  PLAYER,
  Reader,
  SHOT,
  SNAP,
  SPAWN,
  STRIKE,
  TEAM,
  Writer,
  ZONE,
  FLOCK,
  type Codec,
  type Control,
  type Frame,
  type FrameBody,
  type WireEnemy,
} from '@/net/protocol';
import type { NetFlockEvent, NetShot, NetZone } from '@/sim/net';

/** 값 하나를 쓰고 읽는다 (글자표까지 거친다) */
function trip<T>(c: Codec<T>, v: T): T {
  const w = new Writer();
  c.w(w, v);
  const body = w.finish();
  const r = new Reader(body);
  r.strings = w.strings.slice();
  const out = c.r(r);
  expect(r.left).toBe(0);
  return out;
}

// f32 로 그대로 돌아오는 수만 쓴다
const shot: NetShot = {
  id: 70001,
  ownerId: -1,
  proj: 'pellet',
  x: 12.5,
  y: -40.25,
  angle: 1.5,
  speed: 420,
  life: 0.75,
  damage: 18.5,
  element: 'fire',
  size: 1.25,
  pierce: 2,
  bounce: -1,
  args: [0.5, -2],
  tx: 100,
  ty: 200,
  seed: 123456789.5,
  status: [{ id: 'burn', power: 3.5, duration: 2, stacks: 1 }],
};

const zone = (shape: NetZone['shape'], gauge?: number): NetZone => ({
  id: 9,
  team: 1,
  ownerId: 4242,
  x: 1,
  y: 2,
  angle: 0.5,
  shape,
  visual: 'slam',
  color: null,
  delay: 0.75,
  duration: 0,
  tick: 0.25,
  damage: 12,
  status: null,
  follow: true,
  grow: 0,
  slow: 0.5,
  sweep: false,
  attacker: 'rooster',
  ...(gauge !== undefined ? { gauge } : {}),
});

const kill = {
  defId: 'hen',
  enemyId: 3,
  flockId: -1,
  x: 5,
  y: 6,
  elite: false,
  leader: true,
  boss: false,
  usurp: 2,
  maxHp: 80,
  source: { kind: 'weapon' as const, id: 'sling' },
  statuses: ['burn' as const],
};

describe('protocol: 값 하나씩 되돌리기', () => {
  it('수 · 글', () => {
    const w = new Writer();
    w.vu(0);
    w.vu(300);
    w.vu(2 ** 31 + 5);
    w.vi(-70000);
    w.vi(70000);
    w.f64(Math.PI);
    w.str('한글 글자');
    w.str('한글 글자'); // 같은 글은 표에 한 번
    w.i16(-32768);
    w.i16(40000); // 넘치면 잘린다
    const r = new Reader(w.finish());
    r.strings = w.strings.slice();
    expect(w.strings).toEqual(['한글 글자']);
    expect([r.vu(), r.vu(), r.vu(), r.vi(), r.vi(), r.f64(), r.str(), r.str(), r.i16(), r.i16()]).toEqual([
      0,
      300,
      2 ** 31 + 5,
      -70000,
      70000,
      Math.PI,
      '한글 글자',
      '한글 글자',
      -32768,
      32767,
    ]);
  });

  it('탄 · 장판 (모양 다섯)', () => {
    expect(trip(SHOT, shot)).toEqual(shot);
    const noStatus = { ...shot, status: null };
    expect(trip(SHOT, noStatus)).toEqual(noStatus);
    const shapes: NetZone['shape'][] = [
      { kind: 'circle', r: 30 },
      { kind: 'ring', r: 30, width: 8 },
      { kind: 'rect', w: 40, h: 12 },
      { kind: 'cone', r: 60, arc: 0.5 },
      { kind: 'line', len: 200, width: 10 },
    ];
    for (const s of shapes) expect(trip(ZONE, zone(s))).toEqual(zone(s));
    expect(trip(ZONE, zone({ kind: 'circle', r: 5 }, 48))).toEqual(zone({ kind: 'circle', r: 5 }, 48));
  });

  it('닭이 섬 (알 · 대장 포함)', () => {
    const s = { id: 1, defId: 'hen', boss: false, x: 1, y: 2, maxHp: 50, flockId: 3, rank: 1, leader: true, elite: true, affixes: ['swift'], scale: 1.25, spawnT: 0.5 };
    expect(trip(SPAWN, s)).toEqual(s);
    const egg = { ...s, egg: 'chick' };
    expect(trip(SPAWN, egg)).toEqual(egg);
  });

  it('쓰러짐 · 근접 판정 · 주울 것 · 무리의 일', () => {
    const d = { id: 3, slot: 1, kill, crowCut: true };
    expect(trip(DEATH, d)).toEqual(d);
    const quiet = { id: 4, slot: -1, kill: null, crowCut: false };
    expect(trip(DEATH, quiet)).toEqual(quiet);
    const eggKill = { id: 5, slot: 2, kill: { ...kill, egg: true }, crowCut: false };
    expect(trip(DEATH, eggKill)).toEqual(eggKill);

    const st = { x: 1, y: 2, r: 30, damage: 10, status: null, attackerId: 7, attacker: 'goose' };
    expect(trip(STRIKE, st)).toEqual(st);
    expect(trip(STRIKE, { ...st, touchOff: true })).toEqual({ ...st, touchOff: true });

    const pk = { id: 11, kind: 'xp' as const, x: 3, y: 4, value: 5 };
    expect(trip(PICKUP, pk)).toEqual(pk);

    const flock: NetFlockEvent[] = [
      { type: 'leaderDown', flockId: 2, usurp: 1, x: 3, y: 4 },
      { type: 'promote', flockId: 2, enemyId: 9, maxHp: 120, scale: 1.5, affixes: ['armored', 'swift'] },
      { type: 'crowCut', slot: 3, x: 1, y: 1 },
      { type: 'dawn' },
    ];
    for (const ev of flock) expect(trip(FLOCK, ev)).toEqual(ev);
  });

  it('연출 (빠진 필드는 빠진 채로)', () => {
    const bare = { kind: 'hit', x: 1, y: 2 };
    expect(trip(FX, bare)).toEqual(bare);
    const full = { kind: 'text', x: 1, y: 2, a: 0.5, s: 2, n: 17, c: '#ffcc00', str: '부축', id: 99 };
    expect(trip(FX, full)).toEqual(full);
  });

  it('밤손님 · 타격 · 아군', () => {
    const p = { slot: 2, x: 1, y: 2, vx: 3, vy: -4, aim: 0.5, hp: 70, maxHp: 100, shield: 5, alive: true, downed: false, revive: 0.25, dashT: 0, iframes: 0.5 };
    expect(trip(PLAYER, p)).toEqual(p);
    const h = { enemyId: 77, damage: 33.5, element: 'phys' as const, crit: true, kx: 10, ky: -5, statuses: null, slot: 1, source: { kind: 'card' as const, id: 'spark' } };
    expect(trip(HIT, h)).toEqual(h);
    const hf = { ...h, from: { x: 1, y: 2, dir: 0.5 } };
    expect(trip(HIT, hf)).toEqual(hf);
    const as = { id: 5, defId: 'dog', ownerId: 2, x: 1, y: 2, life: 10, hp: 40 };
    expect(trip(ALLY_SPAWN, as)).toEqual(as);
    for (const facing of [1, -1] as const) {
      const st = { id: 5, x: 1, y: 2, facing, anim: 'walk' as const, hp: 30 };
      expect(trip(ALLY_STATE, st)).toEqual(st);
    }
  });

  it('싸움 · 무리 기운', () => {
    const c = { objective: 'purge' as const, progress: 0.5, count: 10, goal: 20, time: 33.5, cleared: false, dawn: 0.25, bossId: -1, flocks: 3 };
    expect(trip(COMBAT, c)).toEqual(c);
    expect(trip(TEAM, { xp: 12.5, level: 4 })).toEqual({ xp: 12.5, level: 4 });
  });

  it('스냅숏: 자리는 ½ 단위, 체력 · 울음은 바이트, 덧붙임(기절 틈 · 머리 숫자 · 우두머리)', () => {
    const list: WireEnemy[] = [
      { id: 1, x: 10.5, y: -3, hp: 255, anim: 'walk', facing: -1, leader: true, air: false, flee: false, status: 5, crow: 0 },
      { id: 70000, x: 1000, y: 999.5, hp: 1, anim: 'windup', facing: 1, leader: false, air: true, flee: true, status: 0, crow: 128, lock: 0.5, head: 3 },
      {
        id: 3,
        x: 0,
        y: 0,
        hp: 200,
        anim: 'attack',
        facing: 1,
        leader: false,
        air: false,
        flee: false,
        status: 0,
        crow: 255,
        boss: { hp: 1234.567, phase: 2, invuln: true, introT: 0.5, barkT: 1, bark: { ko: '꼬끼오' } },
      },
    ];
    expect(trip(SNAP, list)).toEqual(list);
    // 반올림: ½ 단위
    const [e] = trip(SNAP, [{ ...list[0], x: 10.3, y: 7.8 }]);
    expect(e.x).toBe(10.5);
    expect(e.y).toBe(8);
    // 모르는 움직임은 idle
    expect(trip(SNAP, [{ ...list[0], anim: 'nope' as WireEnemy['anim'] }])[0].anim).toBe('idle');
    // 닭 하나가 10바이트 남짓
    const w = new Writer();
    SNAP.w(w, Array.from({ length: 100 }, (_, i) => ({ ...list[0], id: 1000 + i })));
    expect(w.finish().byteLength).toBeLessThan(100 * 10 + 4);
  });

  it('체력 · 울음 바이트', () => {
    expect(hpByte(0, 100)).toBe(0);
    expect(hpByte(-5, 100)).toBe(0);
    expect(hpByte(0.01, 100)).toBe(1);
    expect(hpByte(100, 100)).toBe(255);
    expect(hpByte(500, 100)).toBe(255);
    expect(hpByte(5, 0)).toBe(255);
    expect(crowByte(0.5)).toBe(128);
    expect(crowByte(2)).toBe(255);
    expect(crowByte(-1)).toBe(0);
  });
});

describe('protocol: 편지 한 통', () => {
  it('토막 스물넷을 모두 실어 되돌린다 (장판의 outlive 표시까지)', () => {
    const body: Required<FrameBody> = {
      snap: [{ id: 1, x: 1, y: 2, hp: 3, anim: 'idle', facing: 1, leader: false, air: false, flee: false, status: 0, crow: 0 }],
      spawns: [{ id: 1, defId: 'hen', boss: false, x: 1, y: 2, maxHp: 50, flockId: -1, rank: 0, leader: false, elite: false, affixes: [], scale: 1, spawnT: 0.5 }],
      deaths: [{ id: 2, slot: 0, kill, crowCut: false }],
      enemyShots: [{ ...shot, ownerId: 33 }],
      shots: [shot],
      enemyZones: [zone({ kind: 'circle', r: 10 }, 20), { ...zone({ kind: 'circle', r: 30 }), id: 21, outlive: true }],
      zones: [{ ...zone({ kind: 'cone', r: 10, arc: 1 }), team: 0, damage: 0 }],
      strikes: [{ x: 1, y: 2, r: 0, damage: 0, status: null, attackerId: 1, attacker: null, touchOff: true }],
      pickupSpawns: [{ id: 4, kind: 'heal', x: 1, y: 2, value: 1 }],
      pickupGone: [{ id: 4, slot: 1 }],
      flock: [{ type: 'dawn' }],
      props: [7, 8],
      fx: [{ kind: 'kill', x: 1, y: 2, id: 2 }],
      eaten: [70001, 3],
      players: [{ slot: 1, x: 1, y: 2, vx: 0, vy: 0, aim: 0, hp: 10, maxHp: 10, shield: 0, alive: true, downed: false, revive: 0, dashT: 0, iframes: 0 }],
      hits: [{ enemyId: 1, damage: 2, element: 'phys', crit: false, kx: 0, ky: 0, statuses: null, slot: 1, source: { kind: 'weapon', id: 'w' } }],
      takes: [4],
      allySpawns: [{ id: 9, defId: 'dog', ownerId: 1, x: 0, y: 0, life: 5, hp: 10 }],
      allyStates: [{ id: 9, x: 1, y: 1, facing: -1, anim: 'attack', hp: 9 }],
      allyGone: [9],
      combat: { objective: 'survive', progress: 1, count: 0, goal: 60, time: 60, cleared: true, dawn: 0, bossId: 12, flocks: 0 },
      team: { xp: 3, level: 2 },
      allyData: [{ id: 9, data: { short: 1, c: 70001 } }],
      zoneEnds: [20, 1_000_005],
    };
    const f: Frame = { kind: KIND_HOST, tick: 4_000_000_000, fight: 0xdeadbeef, ...body };
    const buf = encodeFrame(f);
    expect(binaryKind(buf)).toBe(KIND_HOST);
    expect(decodeFrame(buf)).toEqual(f);
    expect(frameIsEmpty(body)).toBe(false);
  });

  it('빈 토막은 싣지 않는다', () => {
    const f: Frame = { kind: KIND_GUEST, tick: 1, fight: 2, hits: [], players: [], eaten: [] };
    expect(frameIsEmpty(f)).toBe(true);
    const buf = encodeFrame(f);
    expect(buf.byteLength).toBeLessThanOrEqual(12);
    expect(decodeFrame(buf)).toEqual({ kind: KIND_GUEST, tick: 1, fight: 2 });
  });

  it('잘린 편지 · 판이 다른 편지는 NetDecodeError', () => {
    const buf = encodeFrame({ kind: KIND_HOST, tick: 1, fight: 2, shots: [shot] });
    expect(() => decodeFrame(buf.slice(0, buf.byteLength - 3))).toThrow(NetDecodeError);
    const other = new Uint8Array(buf.slice(0));
    other[0] = 99;
    expect(binaryKind(other.buffer)).toBe(-1);
    expect(() => decodeFrame(other.buffer)).toThrow(NetDecodeError);
    expect(binaryKind(new ArrayBuffer(1))).toBe(-1);
  });

  it('모르는 토막이 나오면 그 앞까지만 읽는다 (뒤의 판과 섞여도 깨지지 않는다)', () => {
    const buf = new Uint8Array(encodeFrame({ kind: KIND_HOST, tick: 1, fight: 2, props: [5] }));
    const longer = new Uint8Array(buf.byteLength + 3);
    longer.set(buf);
    longer.set([200, 1, 2], buf.byteLength);
    expect(decodeFrame(longer.buffer).props).toEqual([5]);
  });
});

describe('protocol: 핑 · 글 편지', () => {
  it('핑 · 퐁', () => {
    const ping = { kind: KIND_PING, id: 7, sent: 1234.5 } as const;
    expect(decodePing(encodePing(ping))).toEqual(ping);
    const pong = { kind: KIND_PONG, id: 7, sent: 1234.5, tick: 999 } as const;
    expect(decodePing(encodePing(pong))).toEqual(pong);
    expect(binaryKind(encodePing(pong))).toBe(KIND_PONG);
    expect(() => decodePing(encodeFrame({ kind: KIND_HOST, tick: 0, fight: 0 }))).toThrow(NetDecodeError);
  });

  it('글 편지 열한 가지를 되돌린다', () => {
    const config = {
      seed: 'abc',
      mode: 'story' as const,
      depth: 2,
      whims: ['fog'],
      players: [
        { slot: 0, name: '방장', charId: 'a', local: false },
        { slot: 1, name: '손님', charId: 'b', local: false, weaponId: 'w' },
      ],
      metaMods: [[], []],
      perks: [[], ['p']],
      unlocked: ['x'],
    };
    const all: Control[] = [
      { t: 'hello', name: '손님', charId: 'b', weaponId: null },
      { t: 'pick', charId: 'c', weaponId: 'w' },
      { t: 'ready', ready: true },
      { t: 'lobby', seats: [{ slot: 0, peer: 'p0', name: '방장', charId: 'a', weaponId: null, ready: true }], settings: { mode: 'endless', depth: 3, whims: [] } },
      { t: 'start', settings: { mode: 'story', depth: 0, whims: ['fog'] } },
      { t: 'kit', kit: { metaMods: [], perks: ['p'], weaponId: null } },
      { t: 'begin', config, peers: ['p0', 'p1'] },
      { t: 'flow', f: { t: 'wait', n: 3, slots: [1, 2] } },
      { t: 'force', n: 3 },
      { t: 'wish', slot: 2, id: 14 },
      { t: 'bye' },
    ];
    for (const c of all) expect(decodeControl(encodeControl(c))).toEqual(c);
  });

  it('깨진 글 · 판이 다른 글 · 모르는 글은 null', () => {
    expect(decodeControl('not json')).toBeNull();
    expect(decodeControl('42')).toBeNull();
    expect(decodeControl(JSON.stringify({ v: 99, t: 'bye' }))).toBeNull();
    expect(decodeControl(JSON.stringify({ v: 1, t: 'explode' }))).toBeNull();
    expect(decodeControl(JSON.stringify({ v: 1 }))).toBeNull();
  });
});
