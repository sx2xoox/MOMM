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
import { gaugeRows, MAX_GAUGE_ROWS } from '@/render/hud/marks';
import { darknessOf, NIGHT_DEPTH, NIGHT_DEPTH_RANGE } from '@/render/light';
import { P as PAL } from '@/render/palette';
import { Biomes } from '@/sim/registry';
import '@/content';
import type { FxApi } from '@/render/fx/registry';
import { CORE_FX } from '@/sim/types';
import type { FxEvent, PlayerGauge } from '@/sim/types';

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

describe('화면의 눈금 줄', () => {
  it('연장의 눈금이 먼저, 그다음 밤손님, 나머지는 이름 순으로 셋까지: 패 · 족보 눈금이 연장 눈금을 밀어내지 않는다', () => {
    const keys: string[] = [];
    const rows: PlayerGauge[] = [];
    const g = (v: number): PlayerGauge => ({ value: v, max: 5, style: 'pips' });
    const gauges = {
      'set:gium1#a': g(1),
      'card:dongjitdal#b': g(2),
      'skill:seokjeon#c': g(3),
      'weapon:hwal#d': g(4),
      'char:sak#e': g(5),
    };
    expect(gaugeRows(gauges, keys, rows)).toBe(MAX_GAUGE_ROWS);
    expect(keys).toEqual(['weapon:hwal#d', 'char:sak#e', 'card:dongjitdal#b']);
    expect(rows.map((r) => r.value)).toEqual([4, 5, 2]);
    // 생긴 차례가 달라도 줄은 같다
    const flipped = Object.fromEntries(Object.entries(gauges).reverse());
    gaugeRows(flipped, keys, rows);
    expect(keys).toEqual(['weapon:hwal#d', 'char:sak#e', 'card:dongjitdal#b']);
    // 연장 눈금이 둘이면 둘 다 위에 선다
    gaugeRows({ ...gauges, 'weapon:hwal#a': g(0) }, keys, rows);
    expect(keys).toEqual(['weapon:hwal#a', 'weapon:hwal#d', 'char:sak#e']);
  });
});

describe('경마다 어둠의 깊이', () => {
  const max = (c: string): number => Math.max(parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16));

  it('depth 를 적지 않은 경은 예전 그대로이고, 삼경이 가장 어둡다', () => {
    expect(darknessOf(PAL.night, undefined)).toBe(darknessOf(PAL.night));
    expect(max(darknessOf(PAL.night, NIGHT_DEPTH))).toBe(max(darknessOf(PAL.night)));
    // 초경은 깊이를 적지 않는다(모습이 그대로다)
    expect(Biomes.get('chogyeong').ambient.depth).toBeUndefined();
    const acts = ['chogyeong', 'igyeong', 'samgyeong', 'sagyeong', 'ogyeong'].map((id) => {
      const a = Biomes.get(id).ambient;
      return { id, level: max(darknessOf(a.night, a.depth)) };
    });
    const darkest = acts.reduce((a, b) => (b.level < a.level ? b : a));
    expect(darkest.id).toBe('samgyeong');
    for (const a of acts) if (a.id !== 'samgyeong') expect(a.level).toBeGreaterThan(darkest.level + 10);
  });

  it('깊이는 받는 범위로 잘린다', () => {
    expect(darknessOf(PAL.night, 5)).toBe(darknessOf(PAL.night, NIGHT_DEPTH_RANGE[1]));
    expect(darknessOf(PAL.night, -1)).toBe(darknessOf(PAL.night, NIGHT_DEPTH_RANGE[0]));
    expect(darknessOf(PAL.night, Number.NaN)).toBe(darknessOf(PAL.night));
    expect(max(darknessOf(PAL.night, 0.5))).toBeLessThan(max(darknessOf(PAL.night)));
  });
});
