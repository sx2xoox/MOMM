/**
 * 우두머리 덧그림 ②(흰닭 · 오골 · 계룡 · 가짜 봉황 · 첫닭 · 어미)를 캔버스 없이 따진다:
 *  - 등록부에 여섯이 다 있는가
 *  - 모든 단계(와 범위 밖 단계), 모든 동작, 끝값 게이지·번쩍임에서 던지지 않고, 좌표가 숫자를 잃지 않는가
 *  - save/restore 짝이 맞고 알파를 남기지 않는가
 *  - 그린 것이 약속한 자리(그 동작의 chickenBounds + 파일이 내보낸 reach) 밖으로 나가지 않는가
 *  - 닭 쪽 그림에 밤손님의 찬 색이나 주울 것의 치자색이 섞이지 않았는가
 *  - 첫닭은 울음 게이지 0 에서 아무것도 더하지 않는다(헛첫닭과 리그로 가르지 않는다)
 */
import { beforeAll, describe, expect, it } from 'vitest';
import type { Anim, ChickenLook, ChickenPose } from '@/render/look';
import { P } from '@/render/palette';
import type { BossOverlayRig, G } from '@/render/rigs/api';
import { ANIMS, chickenBounds } from '@/render/rigs/chicken';
import { bossOverlays } from '@/render/rigs/index';
import { kit } from '@/render/rigs/kit';
import { BOSS_LOOKS } from '../../tools/gallery/sections/boss-art-b';

const LAST_PHASE: Record<keyof typeof BOSS_LOOKS, number> = {
  huindak: 2,
  ogol: 2,
  gyeryong: 2,
  gajjabonghwang: 3,
  cheotdak: 3,
  eomi: 3,
};
const IDS = Object.keys(LAST_PHASE) as (keyof typeof BOSS_LOOKS)[];

type Reach = readonly [number, number, number, number];
const reachModules = import.meta.glob<{ reach?: Reach }>('/src/render/rigs/bosses/*.ts', { eager: true });
function reachOf(id: string): Reach {
  for (const [path, mod] of Object.entries(reachModules)) if (path.endsWith(`/${id}.ts`) && mod.reach) return mod.reach;
  return [0, 0, 0, 0];
}

// ── 자리를 재는 가짜 캔버스 ──────────────────────────────────────────────────

function check(name: string, args: readonly unknown[]): void {
  for (const a of args) {
    if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${name}(${args.map(String).join(', ')})`);
  }
}

/** 경로가 지나는 점(둥근 것은 둘레를 감싸는 네 점) */
class FakePath {
  readonly pts: number[] = [];
  addPath(p: FakePath): void {
    this.pts.push(...p.pts);
  }
  private put(name: string, args: readonly unknown[], ...xy: number[]): void {
    check(`Path2D.${name}`, args);
    this.pts.push(...xy);
  }
  moveTo(x: number, y: number): void {
    this.put('moveTo', [x, y], x, y);
  }
  lineTo(x: number, y: number): void {
    this.put('lineTo', [x, y], x, y);
  }
  bezierCurveTo(a: number, b: number, c: number, d: number, x: number, y: number): void {
    this.put('bezierCurveTo', [a, b, c, d, x, y], a, b, c, d, x, y);
  }
  quadraticCurveTo(a: number, b: number, x: number, y: number): void {
    this.put('quadraticCurveTo', [a, b, x, y], a, b, x, y);
  }
  arc(x: number, y: number, r: number, ...rest: unknown[]): void {
    this.put('arc', [x, y, r, ...rest], x - r, y - r, x + r, y + r);
  }
  arcTo(a: number, b: number, x: number, y: number, r: number): void {
    this.put('arcTo', [a, b, x, y, r], a, b, x, y);
  }
  ellipse(x: number, y: number, rx: number, ry: number, ...rest: unknown[]): void {
    const r = Math.max(rx, ry);
    this.put('ellipse', [x, y, rx, ry, ...rest], x - r, y - r, x + r, y + r);
  }
  rect(x: number, y: number, w: number, h: number): void {
    this.put('rect', [x, y, w, h], x, y, x + w, y + h);
  }
  roundRect(x: number, y: number, w: number, h: number): void {
    this.put('roundRect', [x, y, w, h], x, y, x + w, y + h);
  }
  closePath(): void {}
}

type M = [number, number, number, number, number, number];
interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
const EMPTY: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };

interface Fake {
  g: G;
  /** 실제로 칠하거나 그은 자리(자른 자리 안만) */
  ink: Box;
  colors: Set<string>;
  ops: number;
  depth(): number;
  alpha(): number;
}

function fake(): Fake {
  let m: M = [1, 0, 0, 1, 0, 0];
  let clip: Box = { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };
  const state: Record<string, unknown> = { globalAlpha: 1, lineWidth: 1, fillStyle: '#000000', strokeStyle: '#000000' };
  const stack: { m: M; clip: Box; alpha: number; lineWidth: number }[] = [];
  let current = new FakePath();
  const ink: Box = { ...EMPTY };
  const colors = new Set<string>();
  let ops = 0;

  const boxOf = (p: FakePath, grow: number): Box => {
    const b = { ...EMPTY };
    for (let i = 0; i < p.pts.length; i += 2) {
      const x = p.pts[i]!;
      const y = p.pts[i + 1]!;
      const X = m[0] * x + m[2] * y + m[4];
      const Y = m[1] * x + m[3] * y + m[5];
      b.x0 = Math.min(b.x0, X - grow);
      b.x1 = Math.max(b.x1, X + grow);
      b.y0 = Math.min(b.y0, Y - grow);
      b.y1 = Math.max(b.y1, Y + grow);
    }
    return b;
  };
  const scaleOf = (): number => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
  const paint = (p: FakePath, stroke: boolean): void => {
    ops++;
    const b = boxOf(p, stroke ? ((state.lineWidth as number) * scaleOf()) / 2 : 0);
    const x0 = Math.max(b.x0, clip.x0);
    const x1 = Math.min(b.x1, clip.x1);
    const y0 = Math.max(b.y0, clip.y0);
    const y1 = Math.min(b.y1, clip.y1);
    if (x0 > x1 || y0 > y1) return;
    ink.x0 = Math.min(ink.x0, x0);
    ink.x1 = Math.max(ink.x1, x1);
    ink.y0 = Math.min(ink.y0, y0);
    ink.y1 = Math.max(ink.y1, y1);
  };
  const mul = (n: M): void => {
    const [a, b, c, d, e, f] = m;
    m = [a * n[0] + c * n[1], b * n[0] + d * n[1], a * n[2] + c * n[3], b * n[2] + d * n[3], a * n[4] + c * n[5] + e, b * n[4] + d * n[5] + f];
  };
  const pathArg = (args: readonly unknown[]): FakePath | null => (args[0] instanceof FakePath ? args[0] : null);

  const api: Record<string, (...a: never[]) => unknown> = {
    save: () => {
      stack.push({ m: [...m], clip: { ...clip }, alpha: state.globalAlpha as number, lineWidth: state.lineWidth as number });
    },
    restore: () => {
      const top = stack.pop();
      if (!top) throw new Error('restore 가 save 보다 많다');
      m = top.m;
      clip = top.clip;
      state.globalAlpha = top.alpha;
      state.lineWidth = top.lineWidth;
    },
    translate: (x: number, y: number) => mul([1, 0, 0, 1, x, y]),
    scale: (x: number, y: number) => mul([x, 0, 0, y, 0, 0]),
    rotate: (r: number) => mul([Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]),
    transform: (a: number, b: number, c: number, d: number, e: number, f: number) => mul([a, b, c, d, e, f]),
    setTransform: (a: number, b: number, c: number, d: number, e: number, f: number) => {
      m = [a, b, c, d, e, f];
    },
    beginPath: () => {
      current = new FakePath();
    },
    fill: (...args: unknown[]) => paint(pathArg(args) ?? current, false),
    fillRect: (x: number, y: number, w: number, h: number) => {
      const p = new FakePath();
      p.rect(x, y, w, h);
      paint(p, false);
    },
    stroke: (...args: unknown[]) => paint(pathArg(args) ?? current, true),
    clip: (...args: unknown[]) => {
      // 짝홀 자르기(무엇의 "바깥")는 자리를 줄이지 않는 것으로 친다
      if (args.includes('evenodd')) return;
      const b = boxOf(pathArg(args) ?? current, 0);
      clip = { x0: Math.max(clip.x0, b.x0), y0: Math.max(clip.y0, b.y0), x1: Math.min(clip.x1, b.x1), y1: Math.min(clip.y1, b.y1) };
    },
  };
  const target = {};
  const g = new Proxy(target, {
    get(_t, key) {
      if (typeof key !== 'string') return undefined;
      if (key in state) return state[key];
      const own = api[key];
      if (own)
        return (...args: never[]) => {
          check(key, args);
          return own(...args);
        };
      const onPath = (current as unknown as Record<string, unknown>)[key];
      if (typeof onPath === 'function') return (...args: unknown[]) => (onPath as (...a: unknown[]) => void).apply(current, args);
      return (...args: unknown[]) => {
        check(key, args);
        ops++;
      };
    },
    set(_t, key, value) {
      if (typeof key !== 'string') return true;
      if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`${key} = ${value}`);
      state[key] = value;
      if ((key === 'fillStyle' || key === 'strokeStyle') && typeof value === 'string') colors.add(value);
      return true;
    },
  }) as unknown as G;
  return { g, ink, colors, get ops() { return ops; }, depth: () => stack.length, alpha: () => state.globalAlpha as number };
}

beforeAll(() => {
  (globalThis as unknown as { Path2D: unknown }).Path2D = FakePath;
});

// ── 자세 ─────────────────────────────────────────────────────────────────────

const TIMES = [0, 0.05, 0.12, 0.37, 0.8, 1.5, 2.49, 2.6, 3.5, 12.345, 3600.5];
const PHASES = (last: number): number[] => [...Array.from({ length: last + 1 }, (_v, i) => i), -1, last + 1, 99, 0.5, Number.NaN];

function poses(): ChickenPose[] {
  const out: ChickenPose[] = [];
  for (const anim of ANIMS as readonly Anim[]) {
    for (const t of TIMES) {
      out.push({ anim, t, facing: 1 });
      out.push({ anim, t, facing: -1, flash: 1 });
      if (anim === 'crow') for (const charge of [0.01, 0.3, 0.5, 0.79, 0.81, 1, 1.5]) out.push({ anim, t, facing: 1, charge });
    }
  }
  // 이상한 값: 음수 시간, 숫자가 아닌 게이지
  out.push({ anim: 'idle', t: -1, facing: 1, charge: Number.NaN, flash: Number.NaN });
  out.push({ anim: 'crow', t: 0.5, facing: 1, charge: -0.5, flash: 2 });
  return out;
}

function draw(rig: BossOverlayRig, look: ChickenLook, pose: ChickenPose, phase: number): Fake {
  const f = fake();
  rig.under?.(f.g, look, pose, kit, phase);
  rig.over?.(f.g, look, pose, kit, phase);
  return f;
}

// ── 색 ───────────────────────────────────────────────────────────────────────

/** 닭 그림에 쓰지 않는 색: 밤손님의 찬 색과 주울 것의 색 */
const FORBIDDEN = [P.jade, P.celadon, P.wisp, P.ice, P.moon, P.violet, P.venom, P.shade, P.indigo, P.indigoLit, P.gardenia, P.gardeniaLit, P.ochre].map((c) => c.toLowerCase());

// ── 따지기 ───────────────────────────────────────────────────────────────────

describe('우두머리 덧그림 ②', () => {
  it('재는 캔버스는 변환과 자르기를 따라 넘친 그림을 잡는다', () => {
    const f = fake();
    f.g.save();
    f.g.translate(100, 0);
    f.g.scale(-2, 2);
    f.g.beginPath();
    f.g.arc(10, 0, 5, 0, Math.PI * 2);
    f.g.fill();
    f.g.restore();
    expect(f.ink.x0).toBeCloseTo(70);
    expect(f.ink.x1).toBeCloseTo(90);
    const c = fake();
    c.g.save();
    c.g.beginPath();
    c.g.rect(0, 0, 10, 10);
    c.g.clip();
    c.g.beginPath();
    c.g.arc(50, 50, 100, 0, 1);
    c.g.fill();
    c.g.restore();
    expect(c.ink.x1).toBeLessThanOrEqual(10);
  });

  it('여섯이 다 등록부에 있다', () => {
    for (const id of IDS) {
      const rig = bossOverlays[id];
      expect(rig, id).toBeDefined();
      expect(typeof rig!.under === 'function' || typeof rig!.over === 'function', id).toBe(true);
    }
  });

  it('생김새가 docs/plan/bosses.md 의 몸 · 크기 · 볏 · 꼬리를 따른다', () => {
    const expected: Record<string, [string, number, string, string]> = {
      huindak: ['rooster', 150, 'crown', 'long'],
      ogol: ['tall', 128, 'rose', 'sickle'],
      gyeryong: ['serpent', 150, 'crown', 'none'],
      gajjabonghwang: ['rooster', 160, 'flame', 'flame'],
      cheotdak: ['rooster', 112, 'single', 'sickle'],
      eomi: ['hen', 220, 'droop', 'fan'],
    };
    for (const id of IDS) {
      const l = BOSS_LOOKS[id];
      expect([l.body, l.size, l.comb, l.tail], id).toEqual(expected[id]);
    }
  });

  for (const id of IDS) {
    it(`${id}: 어느 단계·동작에서도 던지지 않고, 짝이 맞고, 약속한 자리 안에 그린다`, () => {
      const rig = bossOverlays[id]!;
      const look = BOSS_LOOKS[id];
      const [l, r, u, d] = reachOf(id);
      const s = look.size;
      const slack = 0.04 * s;
      const allowOf = (anim: Anim): Box => {
        const b = chickenBounds(look, anim);
        return { x0: b.x0 - l * s - slack, x1: b.x1 + r * s + slack, y0: b.y0 - u * s - slack, y1: b.y1 + d * s + slack };
      };
      let drewSomething = 0;
      for (const phase of PHASES(LAST_PHASE[id])) {
        for (const pose of poses()) {
          const label = `${id} 단계 ${phase} ${pose.anim} t=${pose.t} facing=${pose.facing} charge=${pose.charge ?? '-'} flash=${pose.flash ?? '-'}`;
          let f: Fake;
          try {
            f = draw(rig, look, pose, phase);
          } catch (e) {
            throw new Error(`${label}: ${(e as Error).message}`);
          }
          expect(f.depth(), `${label}: save/restore 짝`).toBe(0);
          expect(f.alpha(), `${label}: 알파를 남겼다`).toBe(1);
          if (f.ink.x0 === Infinity) continue;
          drewSomething++;
          const allow = allowOf(pose.anim);
          expect(f.ink.x0, `${label}: 왼쪽으로 넘쳤다`).toBeGreaterThanOrEqual(allow.x0);
          expect(f.ink.x1, `${label}: 오른쪽으로 넘쳤다`).toBeLessThanOrEqual(allow.x1);
          expect(f.ink.y0, `${label}: 위로 넘쳤다`).toBeGreaterThanOrEqual(allow.y0);
          expect(f.ink.y1, `${label}: 아래로 넘쳤다`).toBeLessThanOrEqual(allow.y1);
          for (const c of f.colors) expect(FORBIDDEN, `${label}: 닭에 쓰지 않는 색 ${c}`).not.toContain(c.toLowerCase());
        }
      }
      expect(drewSomething, `${id}: 아무것도 그리지 않았다`).toBeGreaterThan(0);
    });
  }

  it('첫닭: 단계 0 에서 가만히 · 걷기 · 게이지 0 의 울음은 아무것도 더하지 않는다(헛첫닭과 같다)', () => {
    const rig = bossOverlays.cheotdak!;
    for (const anim of ['idle', 'walk', 'crow', 'hurt', 'attack'] as const) {
      for (const t of TIMES) {
        const f = draw(rig, BOSS_LOOKS.cheotdak, { anim, t, facing: 1, charge: 0 }, 0);
        expect(f.ink.x0, `${anim} t=${t}`).toBe(Infinity);
      }
    }
  });

  it('첫닭: 울음 게이지가 찰수록 해와 빛줄이 커진다', () => {
    const rig = bossOverlays.cheotdak!;
    const area = (charge: number): number => {
      const f = draw(rig, BOSS_LOOKS.cheotdak, { anim: 'crow', t: 1, facing: 1, charge }, 0);
      return f.ink.x0 === Infinity ? 0 : (f.ink.x1 - f.ink.x0) * (f.ink.y1 - f.ink.y0);
    };
    expect(area(0.3)).toBeGreaterThan(0);
    expect(area(0.6)).toBeGreaterThan(area(0.3));
    expect(area(1)).toBeGreaterThanOrEqual(area(0.6));
  });

  it('어미: 단계 0 에서 앉아 있을 때만 둥지를 그린다(땅금 둘레로 넓게)', () => {
    const rig = bossOverlays.eomi!;
    const look = BOSS_LOOKS.eomi;
    const sat = draw(rig, look, { anim: 'idle', t: 1, facing: 1 }, 0);
    const stood = draw(rig, look, { anim: 'idle', t: 1, facing: 1 }, 1);
    expect(sat.ink.x1 - sat.ink.x0).toBeGreaterThan(look.size);
    expect(stood.ink.x0).toBe(Infinity);
  });
});
