/**
 * 장판 그림 3차: 긴 띠 · 끈적한 자국 · 이어 까는 전조 · 화면 밖 전조의 가장자리 표시.
 *  - 긴 띠는 꼴과 수명으로만 고르고(보스를 가리지 않는다), 넓은 면을 짙게 칠하지 않으며, 시간에 따라 흐른다
 *  - 긴 띠의 전조는 짧은 쪽으로 차오른다(차는 때는 그대로)
 *  - 같은 자리에 이어 까는 전조는 그리지도 빛내지도 않는다
 *  - 끈적한 자국은 여섯 쓰임새 어디서나 숫자를 잃지 않고, 닭의 것은 찬 색을, 밤손님의 것은 닭의 색을 쓰지 않는다
 *  - 가장자리 표시는 화면 밖에서 시작해 화면에 들어오는 전조에만 뜬다
 */
import { describe, expect, it } from 'vitest';
import { Camera } from '@/render/camera';
import { P } from '@/render/palette';
import { createZoneCueLayer, zoneCueFor, type Box, type CueSpot } from '@/render/layers/zoneCues';
import { longRect, traceZone } from '@/render/layers/zoneShapes';
import { drawZone, drawZones, isBandZone, isRelayTell, zoneGlow } from '@/render/layers/zones';
import type { WorldView, Zone, ZoneShape } from '@/sim/types';
import type { ZoneVisual } from '@/render/look';

// ── 가짜 캔버스: 칠할 때의 알파와 쓴 색을 적는다 ─────────────────────────────

interface Fake {
  g: CanvasRenderingContext2D;
  log: string[];
  colors: Set<string>;
  /** fill 마다 그때의 globalAlpha */
  fills: number[];
  depth(): number;
  alpha(): number;
}

function fake(): Fake {
  const log: string[] = [];
  const colors = new Set<string>();
  const fills: number[] = [];
  const state: Record<string, unknown> = { globalAlpha: 1, lineWidth: 1, fillStyle: '#000000', strokeStyle: '#000000', lineDashOffset: 0 };
  const stack: number[] = [];
  const g = new Proxy(
    {},
    {
      get(_t, key) {
        if (typeof key !== 'string') return undefined;
        if (key in state) return state[key];
        if (key === 'canvas' || key === 'getTransform') return undefined;
        if (key === 'save') return () => stack.push(state.globalAlpha as number);
        if (key === 'restore')
          return () => {
            if (!stack.length) throw new Error('restore 가 save 보다 많다');
            state.globalAlpha = stack.pop();
          };
        return (...args: unknown[]) => {
          for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${key}(${args.map(String).join(', ')})`);
          if (key === 'fill') fills.push(state.globalAlpha as number);
          log.push(`${key}:${args.map((a) => (typeof a === 'number' ? a.toFixed(2) : '')).join(',')}`);
          return undefined;
        };
      },
      set(_t, key, value) {
        if (typeof key !== 'string') return true;
        if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`${key} = ${value}`);
        state[key] = value;
        if ((key === 'fillStyle' || key === 'strokeStyle') && typeof value === 'string') colors.add(value);
        log.push(`${key}=${String(value)}`);
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  return { g, log, colors, fills, depth: () => stack.length, alpha: () => state.globalAlpha as number };
}

function drawn(label: string, draw: (g: CanvasRenderingContext2D) => void): Fake {
  const f = fake();
  try {
    draw(f.g);
  } catch (e) {
    throw new Error(`${label}: ${(e as Error).message}`);
  }
  expect(f.depth(), `${label}: save/restore 짝`).toBe(0);
  expect(f.alpha(), `${label}: 알파를 남겼다`).toBe(1);
  expect(f.log.length, `${label}: 그린 것이 너무 적다`).toBeGreaterThan(5);
  return f;
}

function hsl(c: string): { h: number; s: number; v: number } | null {
  const m = /^#([0-9a-f]{6})$/i.exec(c);
  if (!m) return null;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1]!.slice(i, i + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: max > 0 ? d / max : 0, v: max };
}
/** 찬 색(밤손님의 색)으로 읽히는가 */
const cool = (c: string): boolean => {
  const x = hsl(c);
  return x !== null && x.s > 0.25 && x.v > 0.3 && x.h > 140 && x.h < 290;
};
/** 닭의 색으로 읽힐 만큼 붉고 진한가 */
const warm = (c: string): boolean => {
  const x = hsl(c);
  return x !== null && x.v >= 0.35 && x.s >= 0.5 && (x.h < 42 || x.h > 340);
};

let nextId = 1;
function zone(o: Partial<Zone> & { shape: ZoneShape; visual: ZoneVisual }): Zone {
  return { id: nextId++, team: 1, ownerId: 0, auth: true, x: 0, y: 0, angle: 0, color: null, age: 2, delay: 1.5, duration: 9, pulse: 0, dead: false, ...o };
}

// 실제 쓰임새들
const HUINDAK = (o: Partial<Zone> = {}): Zone => zone({ shape: { kind: 'rect', w: 3400, h: 200 }, visual: 'wind', color: P.white, angle: 0.45, ...o });
const SQUEEZE_TOP = (o: Partial<Zone> = {}): Zone => zone({ shape: { kind: 'rect', w: 2400, h: 180 }, visual: 'shadow', y: -560, delay: 0.45, duration: 1, ...o });
const SQUEEZE_SIDE = (o: Partial<Zone> = {}): Zone => zone({ shape: { kind: 'rect', w: 330, h: 740 }, visual: 'shadow', x: -1035, delay: 0.45, duration: 1, ...o });

describe('긴 띠', () => {
  it('꼴과 수명으로만 고른다', () => {
    expect(isBandZone(HUINDAK())).toBe(true);
    expect(isBandZone(SQUEEZE_TOP())).toBe(true);
    // 조인 땅이 가장 두꺼워져 옆 띠가 짧고 굵어져도 띠다
    expect(isBandZone(SQUEEZE_SIDE())).toBe(true);
    // 첫닭의 띠 받기 (흰 깃보라, 1초씩 이어 깐다)
    expect(isBandZone(zone({ shape: { kind: 'rect', w: 2600, h: 220 }, visual: 'wind', color: P.white, duration: 1 }))).toBe(true);
    // 거짓 새벽은 밝아지는 것이 곧 위험이다
    expect(isBandZone(zone({ shape: { kind: 'rect', w: 400, h: 1440 }, visual: 'dawn', color: P.dawnHot }))).toBe(false);
    // 불새 돌진의 불길(가늘다) · 한 번 터지고 마는 것 · 작은 네모 · 밤손님의 것
    expect(isBandZone(zone({ shape: { kind: 'line', len: 900, width: 60 }, visual: 'fire', duration: 3 }))).toBe(false);
    expect(isBandZone(zone({ shape: { kind: 'rect', w: 3400, h: 200 }, visual: 'slam', duration: 0 }))).toBe(false);
    expect(isBandZone(zone({ shape: { kind: 'rect', w: 640, h: 300 }, visual: 'slam' }))).toBe(false);
    expect(isBandZone(HUINDAK({ team: 0 }))).toBe(false);
  });

  it('어느 때에도 숫자를 잃지 않고, 넓은 면을 짙게 칠하지 않으며, 찬 색을 쓰지 않는다', () => {
    for (const make of [HUINDAK, SQUEEZE_TOP, SQUEEZE_SIDE]) {
      for (const age of [0.1, 0.4, 1.0, 1.6, 2.4, 10.4]) {
        const z = make({ age, delay: Math.min(1.5, make().delay) });
        const f = drawn(`${z.visual} ${age}`, (g) => drawZone(g, z, 30 + age, false));
        expect([...f.colors].filter(cool), `${z.visual} ${age}`).toEqual([]);
        if (age >= z.delay && age < z.delay + z.duration - 0.3) {
          expect(Math.max(...f.fills), `${z.visual} ${age}: 면이 짙다`).toBeLessThanOrEqual(0.3);
          // 테두리는 더운 색이다
          expect([...f.colors].some(warm), `${z.visual} ${age}`).toBe(true);
        }
      }
    }
  });

  it('미는 쪽으로 흐른다 (때가 다르면 그림이 다르다)', () => {
    for (const make of [HUINDAK, SQUEEZE_TOP]) {
      const a = drawn('a', (g) => drawZone(g, make(), 10, false)).log.join('|');
      const b = drawn('b', (g) => drawZone(g, make(), 10.4, false)).log.join('|');
      expect(a).not.toBe(b);
    }
  });

  it('빛은 조금만 낸다 (화면이 통째로 밝아지지 않게)', () => {
    const band = zoneGlow(HUINDAK());
    expect(band).not.toBeNull();
    expect(band!.strength).toBeLessThan(0.2);
    const small = zoneGlow(zone({ shape: { kind: 'circle', r: 90 }, visual: 'wind' }));
    expect(small!.strength).toBeGreaterThan(0.3);
  });

  it('전조는 짧은 쪽으로 차오른다: 화면을 가로지르는 자리에서 차는 것이 보인다', () => {
    const calls: number[][] = [];
    const g = { rect: (...a: number[]) => void calls.push(a), moveTo() {}, lineTo() {}, arc() {}, closePath() {}, ellipse() {}, quadraticCurveTo() {} };
    traceZone(g, { kind: 'rect', w: 3400, h: 200 }, 0.5);
    traceZone(g, { kind: 'rect', w: 330, h: 740 }, 0.5);
    traceZone(g, { kind: 'rect', w: 200, h: 120 }, 0.5);
    expect(calls[0]).toEqual([-1700, -50, 3400, 100]);
    expect(calls[1]).toEqual([-82.5, -370, 165, 740]);
    expect(calls[2]).toEqual([-50, -30, 100, 60]);
    expect(longRect({ kind: 'rect', w: 3400, h: 200 })).toBe(true);
    expect(longRect({ kind: 'rect', w: 200, h: 120 })).toBe(false);
  });
});

describe('이어 까는 전조', () => {
  const cam = { sees: () => true };

  it('같은 자리 같은 꼴의 앞 장이 켜져 있으면 새 장의 전조는 그리지도 빛내지도 않는다', () => {
    const on = SQUEEZE_TOP({ age: 0.9 });
    const next = SQUEEZE_TOP({ age: 0.2 });
    const thicker = SQUEEZE_TOP({ age: 0.2, shape: { kind: 'rect', w: 2400, h: 300 } });
    const f = drawn('relay', (g) => drawZones(g, [on, next, thicker], cam, 5, false));
    expect(isRelayTell(next)).toBe(true);
    expect(isRelayTell(thicker)).toBe(false);
    expect(isRelayTell(on)).toBe(false);
    expect(zoneGlow(next)).toBeNull();
    expect(zoneGlow(thicker)).not.toBeNull();
    // 전조의 점선은 두꺼워진 띠의 것 하나뿐이다
    expect(f.log.filter((l) => l.startsWith('setLineDash:')).length).toBe(2);
  });

  it('앞 장이 먼저 꺼지면(틈이 생기면) 새 장의 전조를 그린다', () => {
    const dying = SQUEEZE_TOP({ age: 1.4 });
    const next = SQUEEZE_TOP({ age: 0.1 });
    drawn('gap', (g) => drawZones(g, [dying, next], cam, 5, false));
    expect(isRelayTell(next)).toBe(false);
    // 한 번 터지고 남은 자국은 앞 장이 아니다
    const burst = zone({ shape: { kind: 'circle', r: 90 }, visual: 'slam', duration: 0, delay: 0.5, age: 0.6, pulse: 0.5 });
    const again = zone({ shape: { kind: 'circle', r: 90 }, visual: 'slam', duration: 2, delay: 0.5, age: 0.1 });
    drawn('burst', (g) => drawZones(g, [burst, again], cam, 5, false));
    expect(isRelayTell(again)).toBe(false);
  });
});

describe('끈적한 자국', () => {
  const USERS: [string, Zone][] = [
    ['반반 붓질', zone({ shape: { kind: 'cone', r: 180, arc: 2 }, visual: 'web', color: P.glaze, delay: 0.45, duration: 3 })],
    ['양념 덩이', zone({ shape: { kind: 'circle', r: 64 }, visual: 'web', color: P.glaze, delay: 0.45, duration: 5 })],
    ['후라이드', zone({ shape: { kind: 'circle', r: 96 }, visual: 'web', color: P.glaze, delay: 0.6, duration: 3 })],
    ['전기구이', zone({ shape: { kind: 'circle', r: 100 }, visual: 'web', color: P.glaze, delay: 0.8, duration: 5 })],
    ['날달걀 노른자', zone({ shape: { kind: 'circle', r: 36 }, visual: 'web', color: P.dawn, delay: 0.45, duration: 2.5 })],
    ['무정란 흰자', zone({ shape: { kind: 'cone', r: 400, arc: 0.7 }, visual: 'web', color: P.paperLit, delay: 0.7, duration: 5, angle: 1.2 })],
  ];

  it('여섯 쓰임새가 어느 때에도 숫자를 잃지 않고, 닭의 것은 찬 색을 쓰지 않는다', () => {
    for (const [name, z0] of USERS) {
      for (const age of [0.2, z0.delay + 0.01, z0.delay + 1, z0.delay + z0.duration - 0.1]) {
        const z = { ...z0, age, pulse: age < z0.delay + 0.05 ? 0.8 : 0 };
        const f = drawn(`${name} ${age}`, (g) => drawZone(g, z, 7 + age, false));
        expect([...f.colors].filter(cool), name).toEqual([]);
      }
    }
  });

  it('덩이와 윤기, 맺힌 방울이 있다', () => {
    const f = drawn('sauce', (g) => drawZone(g, USERS[3]![1], 3, false));
    expect(f.log.filter((l) => l.startsWith('ellipse:')).length).toBeGreaterThanOrEqual(2);
    expect(f.log.filter((l) => l.startsWith('arc:')).length).toBeGreaterThanOrEqual(4);
    // 쓸고 간 결: 부채꼴에는 꼭짓점을 둘러 도는 줄이 있다
    const brush = drawn('brush', (g) => drawZone(g, USERS[0]![1], 3, false));
    expect(brush.log.filter((l) => l.startsWith('arc:0.00,0.00')).length).toBeGreaterThanOrEqual(3);
  });

  it('밤손님의 떡은 닭의 색을 쓰지 않는다', () => {
    const z = zone({ team: 0, shape: { kind: 'circle', r: 70 }, visual: 'web', color: P.white, delay: 0, duration: 2.5, age: 1 });
    const f = drawn('tteok', (g) => drawZone(g, z, 3, false));
    expect([...f.colors].filter(warm)).toEqual([]);
  });
});

describe('화면 밖 전조의 가장자리 표시', () => {
  const box: Box = { x0: -600, y0: -280, x1: 600, y1: 280 };
  const spot: CueSpot = { x: 0, y: 0, p: 0 };

  it('화면 밖에서 시작해 화면 안으로 들어오는 전조에 뜬다', () => {
    // 꼬리 채찍: 화면 밖의 꼬리에서 밤손님 쪽으로
    const whip = zone({ shape: { kind: 'line', len: 650, width: 56 }, visual: 'slam', x: -900, y: -250, angle: Math.atan2(250, 900), delay: 0.8, duration: 0, age: 0.2 });
    expect(zoneCueFor(whip, box, spot)).toBe(true);
    expect(spot.x).toBeCloseTo(-900);
    expect(spot.y).toBeCloseTo(-250);
    expect(spot.p).toBeCloseTo(0.25);
    // 화면 밖에 중심이 있고 반지름이 화면에 닿는 원
    expect(zoneCueFor(zone({ shape: { kind: 'circle', r: 420 }, visual: 'fire', x: 820, y: 520, duration: 0, age: 0.5 }), box, spot)).toBe(true);
  });

  it('화면에 들어오지 않을 장판, 화면 안에서 시작하는 전조, 켜진 장판, 밤손님의 것에는 뜨지 않는다', () => {
    expect(zoneCueFor(zone({ shape: { kind: 'circle', r: 200 }, visual: 'fire', x: 1500, y: 0, duration: 0, age: 0.5 }), box, spot)).toBe(false);
    expect(zoneCueFor(zone({ shape: { kind: 'line', len: 300, width: 56 }, visual: 'slam', x: -1200, y: 600, angle: 3.6, duration: 0, age: 0.4 }), box, spot)).toBe(false);
    // 화면 밖을 향해 뻗는 선 (시작점은 밖, 꼴은 더 멀어진다)
    expect(zoneCueFor(zone({ shape: { kind: 'line', len: 650, width: 56 }, visual: 'slam', x: -700, y: 0, angle: Math.PI, duration: 0, age: 0.2 }), box, spot)).toBe(false);
    expect(zoneCueFor(zone({ shape: { kind: 'circle', r: 90 }, visual: 'fire', x: 100, y: 50, duration: 0, age: 0.5 }), box, spot)).toBe(false);
    expect(zoneCueFor(zone({ shape: { kind: 'circle', r: 420 }, visual: 'fire', x: 820, y: 520, age: 3 }), box, spot)).toBe(false);
    expect(zoneCueFor(zone({ team: 0, shape: { kind: 'circle', r: 420 }, visual: 'fire', x: 820, y: 520, age: 0.5 }), box, spot)).toBe(false);
  });

  it('긴 띠는 가운데 줄이 화면을 지나면 화면 안에서 차오르므로 뜨지 않고, 가장자리만 걸치면 뜬다', () => {
    // 가운데(원점)는 화면 밖이지만 3400 길이의 가운데 줄이 화면을 가로지른다
    expect(zoneCueFor(HUINDAK({ x: 1300, y: -100, angle: 0.2, age: 0.5 }), box, spot)).toBe(false);
    // 가운데 줄은 화면 위쪽 밖, 아래 가장자리만 화면에 걸친다
    expect(zoneCueFor(HUINDAK({ x: 0, y: -360, angle: 0, age: 0.5, shape: { kind: 'rect', w: 3400, h: 220 } }), box, spot)).toBe(true);
    expect(spot.y).toBeCloseTo(-360);
    expect(spot.x).toBeCloseTo(0);
    // 다 화면 밖
    expect(zoneCueFor(HUINDAK({ x: 0, y: -620, angle: 0, age: 0.5 }), box, spot)).toBe(false);
  });

  it('층은 해당하는 전조가 있을 때만 그린다', () => {
    const cam = new Camera();
    cam.setViewport(1280, 720, 1);
    cam.snapTo(0, 0);
    const layer = createZoneCueLayer({ reduceFlash: () => false });
    const world = (zones: Zone[]): WorldView => ({ zones, combat: { objective: 'boss' } }) as unknown as WorldView;
    const none = fake();
    layer.draw(none.g, world([zone({ shape: { kind: 'circle', r: 90 }, visual: 'fire', duration: 0, age: 0.3 })]), cam, 0, 0.016);
    expect(none.log.filter((l) => l.startsWith('fill:')).length).toBe(0);
    const some = fake();
    const whip = zone({ shape: { kind: 'line', len: 650, width: 56 }, visual: 'slam', x: -900, y: -250, angle: Math.atan2(250, 900), delay: 0.8, duration: 0, age: 0.5 });
    layer.draw(some.g, world([whip]), cam, 0, 0.016);
    expect(some.log.filter((l) => l.startsWith('fill:')).length).toBeGreaterThanOrEqual(4);
    expect(some.colors.has(P.vermilion)).toBe(true);
    expect(some.alpha()).toBe(1);
  });
});
