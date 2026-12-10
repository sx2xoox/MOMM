/**
 * 바닥 그림: 이름으로 찾는 등록부, 씨앗이 같으면 같은 바닥, 타일마다 걸치는 것만 그리는지.
 * 캔버스 없이, 받아 적는 가짜 컨텍스트로 따진다.
 */
import { describe, expect, it } from 'vitest';
import { GROUNDS, GROUND_AMBIENT, groundNames, hasGround, registerGround } from '@/render/ground';
import type { GroundPlan } from '@/render/ground';
import { darknessOf, lightOf } from '@/render/light';
import type { Arena } from '@/sim/types';

const NAMES = ['yard', 'alley', 'hatchery', 'grove', 'sunroot'];

function arenaOf(ground: string, seed: number, w = 2400, h = 1800): Arena {
  return { biomeId: ground, w, h, seed, ground };
}

/** 호출과 속성 대입을 받아 적는 컨텍스트 */
function recorder(): { g: CanvasRenderingContext2D; log: string[] } {
  const log: string[] = [];
  const num = (v: unknown): string => (typeof v === 'number' ? v.toFixed(2) : typeof v === 'string' ? v : typeof v);
  const make = (): unknown =>
    new Proxy(
      {},
      {
        get(_t, prop) {
          if (typeof prop !== 'string') return undefined;
          return (...args: unknown[]) => {
            log.push(`${prop}(${args.map(num).join(',')})`);
            return make();
          };
        },
        set(_t, prop, value) {
          log.push(`${String(prop)}=${num(value)}`);
          return true;
        },
      },
    );
  return { g: make() as CanvasRenderingContext2D, log };
}

function paintLog(plan: GroundPlan, x0: number, y0: number, x1: number, y1: number): string[] {
  const { g, log } = recorder();
  plan.paint(g, { x0, y0, x1, y1 });
  return log;
}

describe('등록부', () => {
  it('다섯 바닥이 이름으로 있다', () => {
    for (const n of NAMES) {
      expect(hasGround(n)).toBe(true);
      expect(typeof GROUNDS[n]).toBe('function');
      expect(GROUND_AMBIENT[n]).toBeDefined();
    }
    expect(groundNames()).toEqual(expect.arrayContaining(NAMES));
    expect(hasGround('없는바닥')).toBe(false);
  });

  it('새 바닥을 이름으로 더할 수 있다', () => {
    const painter = GROUNDS.yard!;
    registerGround('test-ground', painter);
    expect(hasGround('test-ground')).toBe(true);
    expect(GROUNDS['test-ground']).toBe(painter);
    delete (GROUNDS as Record<string, unknown>)['test-ground'];
  });
});

describe('바닥 그림', () => {
  for (const name of NAMES) {
    const ambient = GROUND_AMBIENT[name]!;

    it(`${name}: 씨앗이 같으면 같은 바닥, 다르면 다른 바닥`, () => {
      const a = paintLog(GROUNDS[name]!(arenaOf(name, 4242), ambient), -512, -512, 512, 512);
      const b = paintLog(GROUNDS[name]!(arenaOf(name, 4242), ambient), -512, -512, 512, 512);
      const c = paintLog(GROUNDS[name]!(arenaOf(name, 4243), ambient), -512, -512, 512, 512);
      expect(a.length).toBeGreaterThan(200);
      expect(b).toEqual(a);
      expect(c.join('|')).not.toBe(a.join('|'));
    });

    it(`${name}: 타일에 걸치는 것만 그린다`, () => {
      const plan = GROUNDS[name]!(arenaOf(name, 9), ambient);
      const whole = paintLog(plan, -1500, -1200, 1500, 1200).length;
      const tile = paintLog(plan, 0, 0, 512, 512).length;
      const far = paintLog(plan, 9000, 9000, 9512, 9512).length;
      expect(tile).toBeLessThan(whole * 0.5);
      // 먼 타일에는 종이결만 남는다
      expect(far).toBeLessThan(tile);
      expect(far).toBeLessThan(whole * 0.2);
    });

    it(`${name}: 벽 둘레에도 그림이 있다 (벽은 바닥 그림이다)`, () => {
      const plan = GROUNDS[name]!(arenaOf(name, 31), ambient);
      // 위쪽 벽 바깥의 띠
      const top = paintLog(plan, -400, -900 - 190, 400, -900 - 10).length;
      const right = paintLog(plan, 1200 + 10, -300, 1200 + 190, 300).length;
      expect(top).toBeGreaterThan(60);
      expect(right).toBeGreaterThan(60);
    });

    it(`${name}: 붙박이 빛과 안개가 제 범위 안이다`, () => {
      const plan = GROUNDS[name]!(arenaOf(name, 5), ambient);
      expect(plan.outer).toMatch(/^#[0-9a-f]{6}$/i);
      expect(plan.mist).toBeGreaterThanOrEqual(0);
      expect(plan.mist).toBeLessThanOrEqual(1);
      expect(plan.lights.length).toBeLessThan(120);
      for (const l of plan.lights) {
        expect(l.r).toBeGreaterThan(8);
        expect(l.r).toBeLessThan(520);
        expect(l.strength).toBeGreaterThan(0);
        expect(l.strength).toBeLessThanOrEqual(1);
        expect(l.color).toMatch(/^#[0-9a-f]{6}$/i);
        expect(Math.abs(l.x)).toBeLessThan(1200 + 260);
        expect(Math.abs(l.y)).toBeLessThan(900 + 420);
      }
    });

    it(`${name}: 작은 싸움터와 큰 싸움터에서도 그려진다`, () => {
      for (const [w, h] of [
        [1100, 800],
        [3600, 2600],
      ] as const) {
        const plan = GROUNDS[name]!(arenaOf(name, 12, w, h), ambient);
        expect(paintLog(plan, -256, -256, 256, 256).length).toBeGreaterThan(40);
      }
    });
  }
});

describe('어둠의 색', () => {
  const max = (c: string): number => Math.max(parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16));
  const min = (c: string): number => Math.min(parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16));

  it('밤 색을 얼마나 어둡게 적었든 어둠의 깊이는 같다', () => {
    const a = darknessOf('#101a3a');
    const b = darknessOf('#203474');
    const c = darknessOf('#050912');
    expect(max(a)).toBe(max(b));
    expect(Math.abs(max(a) - max(c))).toBeLessThanOrEqual(1);
    // 화면이 55~65% 어두워진다 (가장 밝은 채널 기준 35~45% 가 남는다)
    expect(max(a) / 255).toBeGreaterThan(0.5);
    expect(max(a) / 255).toBeLessThan(0.62);
    expect(min(a) / 255).toBeGreaterThan(0.2);
  });

  it('빛깔은 밤 색을 따른다', () => {
    const blue = darknessOf('#101a3a');
    const plum = darknessOf('#27132b');
    const ch = (c: string, i: number): number => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
    expect(ch(blue, 2)).toBeGreaterThan(ch(blue, 0));
    expect(ch(plum, 0)).toBeGreaterThan(ch(plum, 1));
    // 검정을 넣어도 터지지 않는다
    expect(darknessOf('#000000')).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('둘레 빛은 짙은 색을 받아도 흰빛에 가깝다 (곱해져도 닭과 주울 것의 색이 물들지 않게)', () => {
    const warm = lightOf('#ffd27a');
    expect(max(warm)).toBe(255);
    expect(min(warm) / 255).toBeGreaterThan(0.7);
    const ch = (c: string, i: number): number => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
    expect(ch(warm, 0)).toBeGreaterThan(ch(warm, 2));
    // 어둡게 적어도 밝기는 같다
    expect(max(lightOf('#403420'))).toBe(255);
    expect(lightOf('#ffffff')).toBe('#ffffff');
  });

  it('다섯 바닥의 어둠은 서로 다른 빛깔이다', () => {
    const set = new Set(NAMES.map((n) => darknessOf(GROUND_AMBIENT[n]!.night)));
    expect(set.size).toBeGreaterThanOrEqual(4);
  });
});
