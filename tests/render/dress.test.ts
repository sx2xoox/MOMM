/**
 * 우두머리 싸움터의 바닥 차림(ground/dress): 오경의 우두머리 넷만 차림이 있고, 차림은 한 겹 아래로(DRESS_MAX_ALPHA 아래)
 * 위험(닭의 더운 빛) · 주울 것(치자)의 색을 쓰지 않으며, 같은 싸움터는 늘 같은 그림이다.
 */
import { describe, expect, it } from 'vitest';
import { BOSS_DRESS, DRESS_MAX_ALPHA, dressOf } from '@/render/ground/dress';
import { P } from '@/render/palette';
import type { Arena } from '@/sim/types';

const DRESSED = ['gyeryong', 'gajjabonghwang', 'cheotdak', 'eomi'];

interface Mark {
  op: 'fill' | 'stroke';
  color: string;
  alpha: number;
}

/** 캔버스 없이: 칠할 때의 색과 진하기만 적는다 */
function fakeG(): { g: CanvasRenderingContext2D; marks: Mark[]; depth: () => number } {
  const marks: Mark[] = [];
  const state: Record<string | symbol, unknown> = { globalAlpha: 1, fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1 };
  const stack: Array<Record<string | symbol, unknown>> = [];
  const g = new Proxy(state, {
    get(t, k) {
      if (k === 'fill') return () => marks.push({ op: 'fill', color: String(t.fillStyle), alpha: Number(t.globalAlpha) });
      if (k === 'stroke') return () => marks.push({ op: 'stroke', color: String(t.strokeStyle), alpha: Number(t.globalAlpha) });
      if (k === 'save') return () => stack.push({ ...t });
      if (k === 'restore') return () => Object.assign(t, stack.pop() ?? {});
      if (k in t) return t[k];
      return () => undefined;
    },
    set(t, k, v) {
      t[k] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { g, marks, depth: () => stack.length };
}

const arenaOf = (seed: number): Arena => ({ biomeId: 'b5', w: 2400, h: 1600, seed, ground: 'sunroot' });
const ALL = { x0: -5000, y0: -5000, x1: 5000, y1: 5000 };

function paint(id: string, seed: number): Mark[] {
  const f = fakeG();
  dressOf(id)!(arenaOf(seed)).paint(f.g, ALL);
  expect(f.depth(), id).toBe(0);
  return f.marks;
}

const rgb = (c: string): [number, number, number] => {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

describe('우두머리 싸움터의 바닥 차림', () => {
  it('오경의 우두머리 넷만 차림이 있다', () => {
    expect(Object.keys(BOSS_DRESS).sort()).toEqual([...DRESSED].sort());
    for (const id of DRESSED) expect(dressOf(id), id).not.toBeNull();
    for (const id of ['mujeongran', 'huindak', 'banban', 'gamasot', 'toString', 'constructor']) expect(dressOf(id), id).toBeNull();
  });

  it('한 겹 아래: 칠마다 DRESS_MAX_ALPHA 아래, 바닥을 덮을 만큼 많지도 적지도 않다', () => {
    // 읽히되 몸 · 탄 · 장판(진하기 1)보다 한 겹 아래
    expect(DRESS_MAX_ALPHA).toBeLessThanOrEqual(0.7);
    for (const id of DRESSED) {
      const ms = paint(id, 1234);
      expect(ms.length, id).toBeGreaterThan(40);
      expect(ms.length, id).toBeLessThan(6000);
      for (const m of ms) {
        expect(m.alpha, id).toBeGreaterThan(0);
        expect(m.alpha, id).toBeLessThanOrEqual(DRESS_MAX_ALPHA + 1e-9);
      }
    }
  });

  it('위험 · 주울 것의 색이 아니다: 닭의 더운 빛 · 치자를 쓰지 않고, 밝은 색도 쓰지 않는다', () => {
    const banned = [P.vermilion, P.cinnabar, P.persimmon, P.dawn, P.dawnHot, P.comb, P.gardenia, P.gardeniaLit, P.white, P.paperLit].map((c) => c.toLowerCase());
    for (const id of DRESSED) {
      for (const m of paint(id, 99)) {
        const c = m.color.toLowerCase();
        expect(/^#[0-9a-f]{6}$/.test(c), `${id} ${c}`).toBe(true);
        expect(banned.includes(c), `${id} ${c}`).toBe(false);
        const [r, g, b] = rgb(c);
        const hi = Math.max(r, g, b);
        const lo = Math.min(r, g, b);
        // 진한 색(채도 높은 빛)도, 종이처럼 밝은 색도 아니다
        expect((hi - lo) / Math.max(1, hi), `${id} ${c} 채도`).toBeLessThan(0.5);
        expect(0.299 * r + 0.587 * g + 0.114 * b, `${id} ${c} 밝기`).toBeLessThan(190);
      }
    }
  });

  it('같은 싸움터 씨앗이면 같은 그림, 다른 씨앗이면 다른 그림. 우두머리마다 다르다', () => {
    for (const id of DRESSED) {
      const a = paint(id, 7);
      expect(paint(id, 7)).toEqual(a);
      expect(paint(id, 8)).not.toEqual(a);
    }
    const sig = DRESSED.map((id) => [...new Set(paint(id, 7).map((m) => m.color))].sort().join(','));
    expect(new Set(sig).size).toBe(DRESSED.length);
  });

  it('보이는 조각만 그린다: 싸움터 밖 칸에는 아무것도 칠하지 않는다', () => {
    for (const id of DRESSED) {
      const f = fakeG();
      dressOf(id)!(arenaOf(5)).paint(f.g, { x0: 3000, y0: 3000, x1: 3400, y1: 3400 });
      expect(f.marks.length, id).toBe(0);
    }
  });
});
