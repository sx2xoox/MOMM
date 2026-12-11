/**
 * 우두머리 체력바 다듬기의 약속들:
 * 붓이 튀긴 먹방울은 겨눈 자리에 떨어지고, 흐르는 먹은 종이 끝에 맺힌다(프레임 빠르기와 상관없이),
 * 칸이 옮겨지면 떨어질 자리도 같이 옮긴다, 서리와 금박의 빛깔 규칙, 단계 숫자 크기, 인장 글자 규칙.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { P } from '@/render/palette';
import { isSealSyllable, numeralShape, strokeBox } from '@/render/hud/bossbar/bake';
import { emptyGeo, layoutGeo } from '@/render/hud/bossbar/geo';
import { C, GHOST_GAP, lumOf, materialOf } from '@/render/hud/bossbar/material';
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

/** 다각형들(짝홀 규칙)을 1px 칸에 4×4 로 찍어 칸마다 덮인 몫을 센다. 칸 (i, j) 의 가운데 = (x0 + i + 0.5, y0 + j + 0.5) */
function coverage(polys: number[][], x0: number, y0: number, W: number, H: number): Float32Array {
  const cov = new Float32Array(W * H);
  const inside = (x: number, y: number): boolean => {
    let c = false;
    for (const p of polys) {
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const xi = p[i]!;
        const yi = p[i + 1]!;
        const xj = p[j]!;
        const yj = p[j + 1]!;
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
      }
    }
    return c;
  };
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      let n = 0;
      for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) if (inside(x0 + i + (sx + 0.5) / 4, y0 + j + (sy + 0.5) / 4)) n++;
      cov[j * W + i] = n / 16;
    }
  }
  return cov;
}

describe('bossbar geo: 단계 숫자', () => {
  it('1280 화면(72u)에서 칠해 본 숫자 획(一 二 三)이 12px 넘게 넓고, 획끼리 붙지 않는다', () => {
    for (const [w, h] of [
      [589, 72],
      [860, 108],
    ] as const) {
      const G = emptyGeo();
      layoutGeo(G, { x: 0, y: 0, w, h });
      const T = G.tickSize;
      expect(T).toBeGreaterThanOrEqual(17);
      const polys: number[][] = [];
      for (let n = 1; n <= 3; n++) {
        numeralShape(n, T, 4000 + n, polys);
        expect(polys).toHaveLength(n);
        const R = Math.ceil(T / 2) + 1;
        const N = R * 2;
        const cov = coverage(polys, -R, -R, N, N);
        // 반 넘게 덮인 칸이 있는 열의 폭 (닳아 흐린 끝은 세지 않는다)
        let lo = N;
        let hi = -1;
        for (let i = 0; i < N; i++) {
          let m = 0;
          for (let j = 0; j < N; j++) m = Math.max(m, cov[j * N + i]!);
          if (m >= 0.5) {
            lo = Math.min(lo, i);
            hi = Math.max(hi, i);
          }
        }
        expect(hi - lo + 1).toBeGreaterThanOrEqual(12);
        // 획이 인장 안에 든다 (테 안쪽)
        expect(hi - lo + 1).toBeLessThanOrEqual(Math.ceil(T * 0.86));
        // 가운데 열을 위에서 아래로: 획이 n 개로 갈린다 (사이에 비어 있는 칸이 있다)
        let runs = 0;
        let on = false;
        const mid = Math.round(N / 2);
        for (let j = 0; j < N; j++) {
          const c = cov[j * N + mid]! >= 0.5;
          if (c && !on) runs++;
          on = c;
        }
        expect(runs).toBe(n);
      }
    }
  });
});

describe('bossbar material: 잃은 자리', () => {
  it('시연장의 여섯 가장자리 모두, 잃은 자리가 남은 획과 밝기로 또렷이 갈린다', () => {
    for (const k of SKINS) {
      const M = materialOf(k.skin);
      expect(Math.abs(lumOf(M.ghost) - lumOf(M.ink)), k.skin.edge).toBeGreaterThan(GHOST_GAP);
    }
  });
});

describe('bossbar bake: 획 그림의 자리', () => {
  it('획 그림의 왼쪽 위가 기기 픽셀에 맞고, 획 자리는 그림 안에 든다', () => {
    const G = emptyGeo();
    for (const [w, h] of [[589, 72], [860, 108], [480.5, 56.9]] as const) {
      layoutGeo(G, { x: 346.25, y: 16.5, w, h });
      for (const dpr of [1, 1.25, 1.5, 2]) {
        const sh = { padL: 0.7 * G.sh, padR: 1.35 * G.sh, padY: 0.55 * G.sh };
        const b = strokeBox(G, sh, dpr);
        for (const v of [b.x, b.y, b.W, b.Hc]) expect(Math.abs(v * dpr - Math.round(v * dpr))).toBeLessThan(1e-6);
        expect(b.x + b.ox).toBeCloseTo(G.sx0, 9);
        expect(b.y + b.oy).toBeCloseTo(G.sy, 9);
        expect(b.ox).toBeGreaterThanOrEqual(sh.padL - 1e-9);
        expect(b.W).toBeGreaterThanOrEqual(b.ox + G.L + sh.padR - 1e-9);
        expect(b.Hc).toBeGreaterThanOrEqual(b.oy + G.sh + sh.padY - 1e-9);
      }
    }
  });
});

describe('bossbar 인장 글자', () => {
  it('한글 한 음절만 새긴다 (한자·두 글자·빈 글은 어느 컴퓨터에서나 닭발)', () => {
    for (const ok of ['새', '닭', '가', '힣']) expect(isSealSyllable(ok)).toBe(true);
    for (const no of ['曉', '鷄', '令', 'ㄱ', '새벽', '', 'A']) expect(isSealSyllable(no)).toBe(false);
  });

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
