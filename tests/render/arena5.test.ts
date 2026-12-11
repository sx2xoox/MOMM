/**
 * 오경 우두머리 넷의 싸움터(ground/arena5 · dress · GroundCache):
 *  - 차림마다 바닥을 그 우두머리의 것으로 바꿔 굽고(ArenaDress.ground), 넷이 서로 다르고 기본 바닥과도 다르다.
 *  - 벽에 얹은 것(밑동 · 벽 차림)은 모두 싸움터 경계 밖이다: 서 있는 것처럼 보이는 것이 시뮬레이션의 벽과 어긋나지 않는다.
 *  - 색의 뜻을 지킨다: 찬 색(밤손님)과 치자(주울 것)를 쓰지 않는다.
 *  - 금의 빛이 싸움을 따른다: 어미는 바닥에 빛이 없고, 첫닭은 동쪽만 밝고, 계룡은 붉다.
 *  - 바닥은 처음 그릴 때 한 번 굽는다: 싸움 첫 장면에 차림이 와도 두 번 굽지 않는다.
 * 캔버스 없이, 받아 적는 가짜 컨텍스트로 따진다.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ARENA5, DAWN_EAST, DAWN_MID, DAWN_WEST, dawnBand, GYERYONG_CRACK, roundRectPts } from '@/render/ground/arena5';
import { StampList, type GroundPainter, type GroundPlan } from '@/render/ground/common';
import { ArenaDress, dressOf } from '@/render/ground/dress';
import { GroundCache, GROUND_AMBIENT, GROUNDS, registerGround } from '@/render/ground/index';
import { paintSunroot, sunrootWith, type SunrootKit, type SunrootStyle } from '@/render/ground/sunroot';
import { P } from '@/render/palette';
import type { Arena } from '@/sim/types';

const BOSSES = ['gyeryong', 'gajjabonghwang', 'cheotdak', 'eomi'] as const;
const AMB = GROUND_AMBIENT.sunroot!;
const arenaOf = (seed: number, w = 2240, h = 1480): Arena => ({ biomeId: 'ogyeong', w, h, seed, ground: 'sunroot' });
const ALL = { x0: -5000, y0: -5000, x1: 5000, y1: 5000 };

interface Op {
  name: string;
  args: number[];
  fill: string;
  stroke: string;
}

/** 칠과 길의 점을 받아 적는다. translate · rotate · save · restore 를 따라 점을 월드 자리로 옮긴다 */
function recorder(): { g: CanvasRenderingContext2D; ops: Op[]; points: Array<[number, number]>; colors: Set<string> } {
  const ops: Op[] = [];
  const points: Array<[number, number]> = [];
  const colors = new Set<string>();
  let m = [1, 0, 0, 1, 0, 0];
  const stack: Array<{ m: number[]; fill: string; stroke: string }> = [];
  const st = { fill: '#000000', stroke: '#000000' };
  const put = (x: number, y: number): void => {
    points.push([m[0]! * x + m[2]! * y + m[4]!, m[1]! * x + m[3]! * y + m[5]!]);
  };
  const handlers: Record<string, (...a: number[]) => void> = {
    moveTo: (x, y) => put(x!, y!),
    lineTo: (x, y) => put(x!, y!),
    quadraticCurveTo: (cx, cy, x, y) => {
      put(cx!, cy!);
      put(x!, y!);
    },
    bezierCurveTo: (a, b, c, d, x, y) => {
      put(a!, b!);
      put(c!, d!);
      put(x!, y!);
    },
    arc: (x, y, r) => {
      for (let i = 0; i < 8; i++) put(x! + Math.cos((i * Math.PI) / 4) * r!, y! + Math.sin((i * Math.PI) / 4) * r!);
    },
    ellipse: (x, y, rx, ry) => {
      const r = Math.max(rx!, ry!);
      for (let i = 0; i < 8; i++) put(x! + Math.cos((i * Math.PI) / 4) * r, y! + Math.sin((i * Math.PI) / 4) * r);
    },
    rect: (x, y, w, h) => {
      put(x!, y!);
      put(x! + w!, y! + h!);
    },
    fillRect: (x, y, w, h) => {
      put(x!, y!);
      put(x! + w!, y! + h!);
      colors.add(st.fill);
    },
    translate: (x, y) => {
      m = [m[0]!, m[1]!, m[2]!, m[3]!, m[4]! + m[0]! * x! + m[2]! * y!, m[5]! + m[1]! * x! + m[3]! * y!];
    },
    rotate: (a) => {
      const c = Math.cos(a!);
      const s = Math.sin(a!);
      m = [m[0]! * c + m[2]! * s, m[1]! * c + m[3]! * s, m[2]! * c - m[0]! * s, m[3]! * c - m[1]! * s, m[4]!, m[5]!];
    },
    save: () => {
      stack.push({ m: [...m], fill: st.fill, stroke: st.stroke });
    },
    restore: () => {
      const s = stack.pop();
      if (s) {
        m = s.m;
        st.fill = s.fill;
        st.stroke = s.stroke;
      }
    },
    fill: () => {
      colors.add(st.fill);
    },
    stroke: () => {
      colors.add(st.stroke);
    },
  };
  const g = new Proxy({} as Record<string, unknown>, {
    get(t, k) {
      if (typeof k !== 'string') return undefined;
      if (k in handlers) {
        return (...a: number[]) => {
          ops.push({ name: k, args: a, fill: st.fill, stroke: st.stroke });
          handlers[k]!(...a);
        };
      }
      if (k in t) return t[k];
      return () => undefined;
    },
    set(t, k, v) {
      if (k === 'fillStyle') st.fill = String(v).toLowerCase();
      else if (k === 'strokeStyle') st.stroke = String(v).toLowerCase();
      else t[k as string] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { g, ops, points, colors };
}

const planOf = (id: string, arena: Arena): GroundPlan => dressOf(id)!(arena).ground(arena, AMB);

function sig(plan: GroundPlan): string {
  const r = recorder();
  plan.paint(r.g, ALL);
  return `${r.ops.length}|${[...r.colors].sort().join(',')}|${plan.lights.length}`;
}

/**
 * 차림이 벽 쪽에 더한 것만 따로 받아 적는다: 밑동(crown)과 벽 차림(wall)이 kit.wall 에 쌓는 조각을 가로챈다
 */
function wallAdditions(style: SunrootStyle, arena: Arena): ReturnType<typeof recorder> {
  const extra = new StampList();
  const spy = (k: SunrootKit): SunrootKit => ({ ...k, wall: extra });
  const wrapped: SunrootStyle = {
    ...style,
    crown: style.crown ? (k, cx) => style.crown!(spy(k), cx) : undefined,
    wall: style.wall ? (k) => style.wall!({ ...spy(k), cx: k.cx }) : undefined,
  };
  sunrootWith(wrapped)(arena, AMB);
  const r = recorder();
  extra.paint(r.g, ALL);
  return r;
}

const rgb = (c: string): [number, number, number] => {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** 0..360 색상각과 채도 */
function hueSat(c: string): { h: number; s: number } {
  const [r, g, b] = rgb(c).map((v) => v / 255) as [number, number, number];
  const hi = Math.max(r, g, b);
  const lo = Math.min(r, g, b);
  const d = hi - lo;
  if (d === 0) return { h: 0, s: 0 };
  let h = hi === r ? ((g - b) / d) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s: d / hi };
}

describe('오경 우두머리 넷의 싸움터', () => {
  it('차림마다 sunroot 를 그 우두머리의 바닥으로 바꿔 굽는다. 넷이 서로 다르고 기본 바닥과도 다르다', () => {
    expect(Object.keys(ARENA5).sort()).toEqual([...BOSSES].sort());
    const arena = arenaOf(424242);
    const sigs = new Set<string>([sig(paintSunroot(arena, AMB))]);
    for (const id of BOSSES) {
      const d = dressOf(id)!(arena);
      expect(d, id).toBeInstanceOf(ArenaDress);
      expect(d.base, id).toBe('sunroot');
      sigs.add(sig(d.ground(arena, AMB)));
    }
    expect(sigs.size).toBe(BOSSES.length + 1);
    // 화가는 한 번 만들어 둔 것을 쓴다(싸움마다 새로 만들지 않는다)
    for (const id of BOSSES) expect(dressOf(id)!(arena).ground).toBe(dressOf(id)!(arenaOf(7)).ground);
  });

  it('차림이 없는 바닥은 기본 그림 그대로다(sunrootWith({}) = paintSunroot)', () => {
    for (const seed of [3, 424242]) {
      const a = recorder();
      const b = recorder();
      const pa = paintSunroot(arenaOf(seed), AMB);
      const pb = sunrootWith({})(arenaOf(seed), AMB);
      pa.paint(a.g, ALL);
      pb.paint(b.g, ALL);
      expect(b.ops).toEqual(a.ops);
      expect(pb.lights).toEqual(pa.lights);
    }
  });

  it('같은 씨앗이면 같은 그림, 다른 씨앗이면 다른 그림', () => {
    for (const id of BOSSES) {
      expect(sig(planOf(id, arenaOf(11)))).toBe(sig(planOf(id, arenaOf(11))));
      expect(sig(planOf(id, arenaOf(12)))).not.toBe(sig(planOf(id, arenaOf(11))));
    }
  });

  it('벽에 얹은 것은 모두 싸움터 경계 밖이다(크기가 달라도)', () => {
    for (const [w, h] of [
      [2000, 1300],
      [2400, 1600],
    ] as const) {
      for (const id of BOSSES) {
        for (const seed of [1, 99, 424242]) {
          const arena = arenaOf(seed, w, h);
          const r = wallAdditions(ARENA5[id]!, arena);
          expect(r.points.length, id).toBeGreaterThan(50);
          const inside = r.points.filter(([x, y]) => Math.abs(x) < w / 2 - 1 && Math.abs(y) < h / 2 - 1);
          expect(inside, `${id} ${w}x${h} seed ${seed}`).toEqual([]);
        }
      }
    }
  });

  it('색의 뜻: 찬 색(밤손님)과 치자(주울 것)를 쓰지 않는다', () => {
    const pickup = [P.gardenia, P.gardeniaLit].map((c) => c.toLowerCase());
    for (const id of BOSSES) {
      const r = recorder();
      const plan = planOf(id, arenaOf(5));
      plan.paint(r.g, ALL);
      dressOf(id)!(arenaOf(5)).paint(r.g, ALL);
      const used = [...r.colors, ...plan.lights.map((l) => l.color.toLowerCase())].filter((c) => /^#[0-9a-f]{6}$/.test(c));
      expect(used.length, id).toBeGreaterThan(8);
      for (const c of used) {
        expect(pickup.includes(c), `${id} ${c}`).toBe(false);
        const { h, s } = hueSat(c);
        // 옥 · 청자 · 도깨비불 · 쪽 · 보라 쪽의 또렷한 색이 없다
        expect(h > 140 && h < 290 && s > 0.25, `${id} ${c} 찬 색`).toBe(false);
      }
    }
  });

  it('금의 빛이 싸움을 따른다', () => {
    const arena = arenaOf(424242);
    const hw = arena.w / 2;
    const hh = arena.h / 2;
    const onFloor = (l: { x: number; y: number }): boolean => Math.abs(l.x) < hw && Math.abs(l.y) < hh;
    const plain = paintSunroot(arena, AMB).lights.filter(onFloor);
    expect(plain.length).toBeGreaterThan(5);

    // 어미: 품고 있는 동안은 밤이다. 바닥에 빛이 하나도 없다
    expect(planOf('eomi', arena).lights.filter(onFloor)).toEqual([]);

    // 첫닭: 서쪽 금에는 빛이 없고, 동쪽일수록 밝다(칸마다 한 번에 바뀐다)
    const ch = planOf('cheotdak', arena).lights;
    expect(ch.filter((l) => onFloor(l) && l.x < -hw / 3)).toEqual([]);
    const mean = (ls: typeof ch): number => ls.reduce((a, l) => a + l.strength, 0) / Math.max(1, ls.length);
    const east = ch.filter((l) => l.x > hw / 3);
    const mid = ch.filter((l) => l.x >= -hw / 3 && l.x <= hw / 3);
    expect(east.length).toBeGreaterThan(mid.length);
    expect(mean(east)).toBeGreaterThan(mean(mid));
    expect(dawnBand(-hw, hw)).toBe(DAWN_WEST);
    expect(dawnBand(0, hw)).toBe(DAWN_MID);
    expect(dawnBand(hw, hw)).toBe(DAWN_EAST);
    expect(DAWN_WEST.glow).toBeNull();

    // 계룡: 바닥의 빛은 붉고(누런 새벽빛이 아니다), 기본보다 여리다
    const gy = planOf('gyeryong', arena).lights.filter(onFloor);
    expect(gy.length).toBeGreaterThan(5);
    for (const l of gy) {
      expect(l.color).toBe(GYERYONG_CRACK.light);
      expect(l.strength).toBeLessThanOrEqual(Math.min(...plain.map((p) => p.strength)));
    }

    // 가짜 봉황: 불은 꺼졌다. 바닥의 빛이 기본보다 적고 여리다
    const gj = planOf('gajjabonghwang', arena).lights.filter(onFloor);
    expect(gj.length).toBeLessThan(plain.length);
    for (const l of gj) expect(l.strength).toBeLessThan(0.2);
  });

  it('계룡의 금은 몸이 도는 둘레 길(둥근 네모)을 따른다', () => {
    const pts = roundRectPts(1100, 700, 160, 200, 34);
    for (let i = 0; i < pts.length; i += 2) {
      const x = Math.abs(pts[i]!);
      const y = Math.abs(pts[i + 1]!);
      // 네모 안쪽 경계 위, 모서리는 반지름 200 으로 깎였다
      expect(x <= 940 + 1e-6 && y <= 540 + 1e-6, `${x},${y}`).toBe(true);
      expect(Math.abs(x - 940) < 1e-6 || Math.abs(y - 540) < 1e-6 || Math.hypot(x - 740, y - 340) - 200 < 1e-6).toBe(true);
    }
  });
});

// ── 굽기: 처음 그릴 때 한 번 ──────────────────────────────────────────────────

describe('GroundCache: 차림이 바닥을 바꾸면 한 번만 굽는다', () => {
  const saved = (globalThis as { document?: unknown }).document;
  beforeEach(() => {
    (globalThis as { document?: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => recorder().g }),
    };
  });
  afterEach(() => {
    (globalThis as { document?: unknown }).document = saved;
  });

  function counted(): { painter: GroundPainter; n: () => number } {
    let n = 0;
    const inner = GROUNDS.yard!;
    return {
      painter: (a, amb) => {
        n++;
        return inner(a, amb);
      },
      n: () => n,
    };
  }
  const cam = { scale: 0.5, tx: 0, ty: 0 } as unknown as Parameters<GroundCache['draw']>[1];
  const screen = recorder().g;

  it('굽기는 그릴 때 하고, 첫 그리기 전에 온 차림의 화가로 한 번만 굽는다', () => {
    const base = counted();
    const boss = counted();
    registerGround('spy-arena5', base.painter);
    const arena = { ...arenaOf(9, 800, 600), ground: 'spy-arena5' };
    const cache = new GroundCache();
    cache.build('spy-arena5', arena, AMB, 1);
    expect(base.n() + boss.n()).toBe(0);
    cache.dress(new ArenaDress('spy-arena5', boss.painter));
    cache.draw(screen, cam, 1280, 720);
    expect([base.n(), boss.n()]).toEqual([0, 1]);
    // 다시 그려도 다시 굽지 않는다
    cache.draw(screen, cam, 1280, 720);
    expect(cache.plan).not.toBeNull();
    expect([base.n(), boss.n()]).toEqual([0, 1]);
    // 화면 배율이 바뀌어 다시 구우면 차림의 화가 그대로
    cache.build('spy-arena5', arena, AMB, 2);
    cache.draw(screen, cam, 1280, 720);
    expect([base.n(), boss.n()]).toEqual([0, 2]);
    // 차림을 걷으면 기본 바닥으로
    cache.dress(null);
    cache.draw(screen, cam, 1280, 720);
    expect([base.n(), boss.n()]).toEqual([1, 2]);
    delete GROUNDS['spy-arena5'];
  });

  it('바닥 이름이 차림의 base 와 다르면 화가는 그대로, 자국만 찍는다', () => {
    const base = counted();
    const boss = counted();
    registerGround('spy-other', base.painter);
    const arena = { ...arenaOf(9, 800, 600), ground: 'spy-other' };
    const cache = new GroundCache();
    cache.build('spy-other', arena, AMB, 1);
    cache.draw(screen, cam, 1280, 720);
    const marks = new ArenaDress('sunroot', boss.painter);
    let stamped = 0;
    marks.add(-10, -10, 10, 10, () => stamped++);
    cache.dress(marks);
    cache.draw(screen, cam, 1280, 720);
    expect([base.n(), boss.n()]).toEqual([1, 0]);
    expect(stamped).toBeGreaterThan(0);
    delete GROUNDS['spy-other'];
  });
});
