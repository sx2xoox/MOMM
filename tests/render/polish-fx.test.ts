/**
 * 엔진 다듬기에서 고친 연출: 방향 있는 불티, 글 크기, 버팀 표시와 알껍데기.
 * 그리는 장치 대신 부른 것을 적어 두는 가짜 FxApi 로 본다.
 */
import { describe, expect, it } from 'vitest';
import { FX_SOUND, FxMemory, fxToPlay } from '@/audio/fx';
import { findSound } from '@/audio/registry';
import '@/audio/sounds';
import type { FloatTextOpts } from '@/render/numbers';
import type { BurstSpec } from '@/render/particles';
import { findFx, hasFx } from '@/render/fx/index';
import type { FxApi } from '@/render/fx/registry';
import { CORE_FX } from '@/sim/types';
import type { FxEvent } from '@/sim/types';

interface Calls {
  bursts: Array<{ kind: string; n: number; angle: number | undefined; spread: number | undefined }>;
  texts: Array<{ str: string; opts: FloatTextOpts | undefined }>;
  rings: number;
  shards: number;
  decals: string[];
}

function fakeFx(): { fx: FxApi; calls: Calls } {
  const calls: Calls = { bursts: [], texts: [], rings: 0, shards: 0, decals: [] };
  let seed = 1;
  const next = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const fx = {
    time: 0,
    rng: {
      next,
      range: (a: number, b: number) => a + (b - a) * next(),
      int: (a: number, b: number) => a + Math.floor((b - a + 1) * next()),
      sign: () => (next() < 0.5 ? -1 : 1),
      angle: () => next() * Math.PI * 2,
      chance: (p: number) => next() < p,
      pick: <T>(arr: readonly T[]) => arr[0]!,
    },
    burst: (kind: string, _x: number, _y: number, n: number, spec: BurstSpec) => {
      calls.bursts.push({ kind, n, angle: spec.angle, spread: spec.spread });
    },
    count: (n: number) => n,
    ring: () => void calls.rings++,
    shard: () => void calls.shards++,
    flare: () => {},
    light: () => {},
    decal: (_x: number, _y: number, kind: string) => {
      calls.decals.push(kind);
      return true;
    },
    // 넘겨준 주문서를 다시 쓰는 연출이 있으므로 그때의 값을 떠 둔다
    text: (_x: number, _y: number, str: string, opts?: FloatTextOpts) => void calls.texts.push({ str, opts: opts && { ...opts } }),
  } as unknown as FxApi;
  return { fx, calls };
}

const run = (ev: FxEvent): Calls => {
  const { fx, calls } = fakeFx();
  findFx(ev.kind)!.handler(ev, fx, 1);
  return calls;
};

describe('방향 있는 불티 (ember 의 a)', () => {
  it('a 를 주면 그쪽으로 좁게 날리고, 주지 않으면 예전처럼 사방이다', () => {
    const all = run({ kind: 'ember', x: 0, y: 0, n: 6 });
    expect(all.bursts[0]!.kind).toBe('ember');
    expect(all.bursts[0]!.angle).toBeUndefined();
    const dir = run({ kind: 'ember', x: 0, y: 0, n: 6, a: 1.25 });
    expect(dir.bursts[0]!.angle).toBe(1.25);
    expect(dir.bursts[0]!.spread).toBeLessThan(Math.PI);
    // 방향을 준 뒤에도 사방 불티는 사방이다(주문서를 섞어 쓰지 않는다)
    expect(run({ kind: 'ember', x: 0, y: 0 }).bursts[0]!.angle).toBeUndefined();
  });
});

describe("'text' 의 크기와 색", () => {
  it('s 는 글 크기 배율(15px 기준, 0.6~2.2), c 는 색, id 는 따라다닐 자리. 주지 않으면 예전 그대로', () => {
    expect(run({ kind: 'text', x: 0, y: 0, str: '팔땡' }).texts[0]!.opts).toEqual({ size: undefined, color: undefined, follow: undefined });
    const big = run({ kind: 'text', x: 0, y: 0, str: '팔땡', s: 1.6, c: '#ffffff', id: 0 }).texts[0]!.opts!;
    expect(big.size).toBeCloseTo(24, 6);
    expect(big.color).toBe('#ffffff');
    expect(big.follow).toBe(0);
    expect(run({ kind: 'text', x: 0, y: 0, str: '가', s: 9 }).texts[0]!.opts!.size).toBeCloseTo(33, 6);
    expect(run({ kind: 'text', x: 0, y: 0, str: '가', s: 0.1 }).texts[0]!.opts!.size).toBeCloseTo(9, 6);
  });
});

describe("'resist'(버팀)와 'shell'(알껍데기)", () => {
  it('둘 다 CORE_FX 에 있고, 그림과 소리가 이어져 있다', () => {
    for (const k of ['resist', 'shell'] as const) {
      expect(CORE_FX).toContain(k);
      expect(hasFx(k), k).toBe(true);
      const name = FX_SOUND[k];
      expect(name, k).not.toBeNull();
      expect(findSound(name!), `${k} → ${name}`).toBeDefined();
      expect(fxToPlay({ kind: k, x: 0, y: 0 }, (n) => findSound(n) !== undefined, new FxMemory(), 0)!.name).toBe(name);
    }
  });

  it('버팀: 오므라드는 고리 하나가 세 조각으로 깨진다. 글은 띄우지 않는다', () => {
    const c = run({ kind: 'resist', x: 0, y: 0, s: 2, id: 7 });
    expect(c.rings).toBe(1);
    expect(c.shards).toBe(3);
    expect(c.texts.length).toBe(0);
  });

  it('알껍데기: 조각이 튀고 바닥에 껍데기 자국이 남는다', () => {
    const c = run({ kind: 'shell', x: 0, y: 0 });
    expect(c.bursts[0]!.kind).toBe('shell');
    expect(c.decals).toEqual(['shell']);
  });
});

describe('어두운 몸의 닭 (henBlack)', () => {
  it('선은 먹으로 긋는다: 제 크기에서 선이 몸보다 밝으면 잿빛 유령이 된다. 무늬의 재는 줄인다. 밝은 몸은 그대로', async () => {
    const { resolveColours } = await import('@/render/rigs/chicken/rc');
    const { kit } = await import('@/render/rigs/kit');
    const { P } = await import('@/render/palette');
    const dark = resolveColours({ body: 'tall', size: 40, palette: { body: P.henBlack, wing: P.henRust } }, 0);
    expect(dark.dark).toBe(true);
    expect(kit.lum(dark.outline)).toBeLessThanOrEqual(kit.lum(P.henBlack));
    expect(kit.lum(dark.mark)).toBeLessThan(kit.lum(kit.mix(P.henBlack, P.ash, 0.4)));
    // 달빛 받는 면은 남는다(실루엣은 먹선 안쪽의 밝은 띠로 읽힌다)
    expect(kit.lum(dark.shade)).toBeGreaterThan(kit.lum(P.henBlack));
    // 콘텐츠가 선 색을 주면 그것을 쓴다
    expect(resolveColours({ body: 'tall', size: 40, palette: { body: P.henBlack, outline: P.ashDark } }, 0).outline).toBe(P.ashDark);
    const light = resolveColours({ body: 'hen', size: 40, palette: { body: P.henWhite } }, 0);
    expect(light.dark).toBe(false);
    expect(light.outline).toBe(P.ink);
  });
});
