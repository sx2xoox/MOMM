/**
 * 우두머리 체력바 다듬기의 약속들:
 * 붓이 튀긴 먹방울은 겨눈 자리에 떨어지고, 흐르는 먹은 종이 끝에 맺힌다(프레임 빠르기와 상관없이),
 * 칸이 옮겨지면 떨어질 자리도 같이 옮긴다, 서리와 금박의 빛깔 규칙, 단계 숫자 크기, 인장 글자 규칙.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { P } from '@/render/palette';
import { NUMERAL_W } from '@/render/hud/bossbar/bake';
import { emptyGeo, layoutGeo } from '@/render/hud/bossbar/geo';
import { C, materialOf } from '@/render/hud/bossbar/material';
import { K, Parts } from '@/render/hud/bossbar/parts';
import { SKINS } from '../../tools/bossbar-demo/boss';

function rgb(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function lum(c: string): number {
  const [r, g, b] = rgb(c);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}
function dist(a: string, b: string): number {
  const x = rgb(a);
  const y = rgb(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/** parts 를 seconds 만큼 dt 걸음으로 돌린다 */
function step(p: Parts, seconds: number, dt: number): void {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) p.update(dt);
}

describe('bossbar parts: 먹방울과 흐르는 먹', () => {
  it('흐르는 먹은 종이 끝(a)에 정확히 맺히고, 60Hz 든 144Hz 든 같은 자리에 선다', () => {
    const ys: number[] = [];
    for (const dt of [1 / 60, 1 / 144, 1 / 240]) {
      const p = new Parts(8);
      p.add(K.DRIP, 100, 40, 3, 30, 5, 1, C.P1, 0, 0, 57.5);
      step(p, 1.5, dt);
      expect(p.n).toBe(1);
      expect(p.y[0]).toBeCloseTo(57.5, 3);
      expect(p.vy[0]).toBe(0);
      ys.push(p.y[0]!);
      // 맺힌 뒤로는 더 내려가지 않는다
      step(p, 1, dt);
      expect(p.y[0]).toBeCloseTo(57.5, 3);
    }
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1e-3);
  });

  it('붓이 튀긴 방울은 겨눈 때(b)에 겨눈 자리(rot, a)로 떨어져 번진 점이 된다', () => {
    for (const dt of [1 / 60, 1 / 144]) {
      const p = new Parts(8);
      p.add(K.DROP, 10, 30, 400, -50, 0.2, 1.2, C.DROP, 52, 1.1, 44, 0.05);
      step(p, 0.04, dt);
      expect(p.kind[0]).toBe(K.DROP);
      step(p, 0.05, dt);
      expect(p.kind[0]).toBe(K.SPLAT);
      expect(p.x[0]).toBeCloseTo(52, 4);
      expect(p.y[0]).toBeCloseTo(44, 4);
      expect(p.max[0]).toBeCloseTo(1.1, 4);
      // 번진 점은 움직이지 않고 제 수명만큼 남는다
      step(p, 0.5, dt);
      expect(p.x[0]).toBeCloseTo(52, 4);
      expect(p.n).toBe(1);
      step(p, 0.7, dt);
      expect(p.n).toBe(0);
    }
  });

  it('칸이 옮겨지면 날던 방울이 떨어질 자리와 흐르는 먹이 멈출 끝도 같이 옮긴다', () => {
    const p = new Parts(8);
    p.add(K.DROP, 10, 30, 0, 0, 1, 1, C.DROP, 50, 1, 40, 0.5);
    p.add(K.DRIP, 20, 30, 0, 0, 1, 1, C.P1, 0, 0, 58);
    p.remap(0, 0, 100, 10, 2, 1.5);
    expect(p.rot[0]).toBeCloseTo(200, 4);
    expect(p.a[0]).toBeCloseTo(70, 4);
    expect(p.a[1]).toBeCloseTo(97, 4);
  });
});

describe('bossbar material: 서리와 금박의 빛깔', () => {
  it('서리의 얼어붙은 자리는 종이·재·흰 닭 빛에서만 고르고(파란 빛 없음), 남은 획과 또렷이 다르다', () => {
    const frost = SKINS.find((k) => k.key === 'frost')!.skin;
    const M = materialOf(frost);
    for (const c of [M.ghost, M.ghostHi, M.hot, M.hot2, M.colors[C.P1]!, M.colors[C.P2]!]) {
      const [r, , b] = rgb(c);
      // 찬 빛(파랑)이 섞이지 않는다
      expect(b - r).toBeLessThanOrEqual(4);
      expect(dist(c, P.ice)).toBeGreaterThan(40);
    }
    expect(Math.abs(lum(M.ghost) - lum(M.ink))).toBeGreaterThan(0.3);
  });

  it('금박은 황토·닭 녹·새벽빛의 쇠붙이 빛이고, 주울 것의 치자색이 아니다', () => {
    const M = materialOf({ paper: P.paperLit, ink: P.cinnabar, seal: '척', edge: 'gold' });
    for (const c of [M.ghost, M.ghostHi, M.ghostLo, M.colors[C.P1]!, M.colors[C.P2]!]) {
      const [r, g, b] = rgb(c);
      expect(r).toBeGreaterThanOrEqual(g);
      expect(g).toBeGreaterThanOrEqual(b);
      expect(dist(c, P.gardenia)).toBeGreaterThan(40);
      expect(dist(c, P.gardeniaLit)).toBeGreaterThan(40);
    }
  });
});

describe('bossbar geo: 단계 숫자', () => {
  it('1280 화면의 칸(60u)에서 숫자 획 묶음이 12px 넘게 넓다', () => {
    for (const [w, h] of [
      [589, 60],
      [860, 90],
    ] as const) {
      const G = emptyGeo();
      layoutGeo(G, { x: 0, y: 0, w, h });
      expect(G.tickSize).toBeGreaterThanOrEqual(17);
      expect(G.tickSize * NUMERAL_W).toBeGreaterThanOrEqual(12);
    }
  });
});

describe('bossbar 인장 글자', () => {
  const manifest = JSON.parse(readFileSync(path.resolve(__dirname, '../../public/fonts/manifest.json'), 'utf8')) as {
    chars: string;
    faces: { file: string; missing: string }[];
  };
  const display = manifest.faces.find((f) => f.file.startsWith('display'))!;

  it('시연장의 인장은 모두 표제 글꼴에 담긴 한글 한 음절이다', () => {
    for (const k of SKINS) {
      const cps = [...k.skin.seal];
      expect(cps).toHaveLength(1);
      const cp = cps[0]!.codePointAt(0)!;
      expect(cp).toBeGreaterThanOrEqual(0xac00);
      expect(cp).toBeLessThanOrEqual(0xd7a3);
      expect(manifest.chars).toContain(k.skin.seal);
      expect(display.missing).not.toContain(k.skin.seal);
    }
  });
});
