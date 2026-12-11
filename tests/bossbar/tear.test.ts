/**
 * 체력바가 720p 에서도 읽히게 한 셈들: 맞은 크기만큼 넓어지는 탄 자리(tear),
 * 몰린 단계 인장을 비켜 세우는 자리 셈(spreadTicks), 단계를 건너뛰었을 때 인장마다 갈라지는지.
 */
import { describe, expect, it } from 'vitest';
import type { BossBarState } from '@/render/hud/bossSlot';
import { underRect } from '@/render/hud/bossSlot';
import { spreadTicks } from '@/render/hud/bossbar/geo';
import { BarModel, EV_PHASE, TEAR_FADE, TEAR_FULL, TEAR_HOLD, tearOf, TIMING } from '@/render/hud/bossbar/model';

const DT = 1 / 120;

function state(over: Partial<BossBarState> = {}): BossBarState {
  return {
    id: 'test_boss',
    uid: 1,
    name: '시험',
    title: '',
    skin: { paper: '#e8dcc0', ink: '#b8322a', seal: '曉', edge: 'ember' },
    hpRatio: 1,
    thresholds: [0.66, 0.33],
    phase: 0,
    invuln: false,
    crow: null,
    bark: null,
    introT: 0,
    dead: false,
    ...over,
  };
}

function run(m: BarModel, s: BossBarState, seconds: number): number[] {
  const ev: number[] = [];
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    m.update(s, DT);
    for (let e = 0; e < m.evN; e++) ev.push(m.evK[e]!);
    m.evN = 0;
  }
  return ev;
}

function settled(over: Partial<BossBarState> = {}): { m: BarModel; s: BossBarState } {
  const m = new BarModel();
  const s = state(over);
  run(m, s, TIMING.INTRO_END + 0.6);
  return { m, s };
}

describe('bossbar: 맞은 크기만큼 뜯기는 탄 자리', () => {
  it('tearOf 는 0..1, 커질수록 넓고 TEAR_FULL 에서 가득 찬다', () => {
    expect(tearOf(0)).toBe(0);
    expect(tearOf(-0.1)).toBe(0);
    expect(tearOf(TEAR_FULL)).toBe(1);
    expect(tearOf(0.5)).toBe(1);
    let last = 0;
    for (let a = 0.002; a < TEAR_FULL; a += 0.004) {
      const k = tearOf(a);
      expect(k).toBeGreaterThan(last);
      last = k;
    }
    // 작은 한 대는 큰 한 대의 몇 분의 일
    expect(tearOf(0.004)).toBeLessThan(0.12);
    expect(tearOf(0.04)).toBeGreaterThan(0.3);
  });

  it('크게 맞으면 두세 프레임 안에 넓어지고, 잠시 머물다 천천히 좁아진다', () => {
    const { m, s } = settled();
    expect(m.tear).toBe(0);
    run(m, { ...s, hpRatio: 0.84 }, 3 / 60);
    expect(m.tear).toBeGreaterThan(0.85);
    const s2 = { ...s, hpRatio: 0.84 };
    run(m, s2, TEAR_HOLD - 0.1);
    expect(m.tear).toBeGreaterThan(0.85);
    run(m, s2, TEAR_FADE * 0.5);
    expect(m.tear).toBeLessThan(0.7);
    expect(m.tear).toBeGreaterThan(0.2);
    run(m, s2, TEAR_FADE);
    expect(m.tear).toBe(0);
  });

  it('잇단 작은 타격은 좁고 고른 탄 자리로 남는다 (프레임마다 들쭉날쭉하지 않다)', () => {
    const { m, s } = settled();
    let hp = 1;
    const seen: number[] = [];
    // 12번/초 · 한 대에 0.4%
    for (let i = 0; i < 36; i++) {
      hp -= 0.004;
      for (let f = 0; f < 10; f++) {
        m.update({ ...s, hpRatio: hp }, DT);
        m.evN = 0;
        if (i >= 6) seen.push(m.tear);
      }
    }
    const lo = Math.min(...seen);
    const hi = Math.max(...seen);
    expect(hi).toBeLessThan(0.12);
    expect(lo).toBeGreaterThan(0.04);
    let jump = 0;
    for (let i = 1; i < seen.length; i++) jump = Math.max(jump, Math.abs(seen[i]! - seen[i - 1]!));
    expect(jump).toBeLessThan(0.02);
  });

  it('큰 상처 뒤의 작은 타격은 넓이를 새로 잡지 않고, 더 큰 타격만 다시 넓힌다', () => {
    const { m, s } = settled();
    run(m, { ...s, hpRatio: 0.9 }, 0.05);
    const big = m.tear;
    run(m, { ...s, hpRatio: 0.9 }, TEAR_HOLD + 0.3);
    const fading = m.tear;
    expect(fading).toBeLessThan(big);
    run(m, { ...s, hpRatio: 0.897 }, 0.05);
    expect(m.tear).toBeLessThanOrEqual(fading);
    run(m, { ...s, hpRatio: 0.72 }, 0.05);
    expect(m.tear).toBeGreaterThan(0.9);
  });
});

describe('bossbar: 몰린 단계 인장 비켜 세우기', () => {
  const out = new Float64Array(8);

  it('떨어진 인장은 제자리에 둔다', () => {
    spreadTicks([400, 200], 2, 20, 0, 600, out);
    expect(out[0]).toBe(400);
    expect(out[1]).toBe(200);
  });

  it('가짜 봉황의 0.08 · 0.06 · 0.05 는 겹치지 않고 차례대로 갈라선다', () => {
    const lo = 40;
    const hi = 560;
    const w = 500;
    const xs = [0.08, 0.06, 0.05].map((t) => 30 + w * t);
    const gap = 19.8;
    spreadTicks(xs, 3, gap, lo, hi, out);
    expect(out[2]!).toBeLessThan(out[1]!);
    expect(out[1]!).toBeLessThan(out[0]!);
    expect(out[1]! - out[2]!).toBeGreaterThanOrEqual(gap - 1e-9);
    expect(out[0]! - out[1]!).toBeGreaterThanOrEqual(gap - 1e-9);
    expect(out[2]!).toBeGreaterThanOrEqual(lo);
    // 무리의 가운데는 경계들의 가운데에 (왼쪽 끝으로 밀리지 않았으면)
    const mid = (xs[0]! + xs[1]! + xs[2]!) / 3;
    if (mid - gap > lo) expect((out[0]! + out[1]! + out[2]!) / 3).toBeCloseTo(mid, 6);
  });

  it('끝으로 밀린 무리도 이웃과 겹치지 않고 lo..hi 를 벗어나지 않는다', () => {
    const gap = 20;
    const cases: number[][] = [
      [5, 8, 12, 40],
      [590, 595, 560],
      [100, 101, 102, 103, 104],
      [0.5, 300, 299, 301],
    ];
    for (const xs of cases) {
      spreadTicks(xs, xs.length, gap, 10, 600, out);
      const order = xs.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
      for (let k = 0; k < order.length; k++) {
        const p = out[order[k]![1]]!;
        expect(p).toBeGreaterThanOrEqual(10 - 1e-9);
        expect(p).toBeLessThanOrEqual(600 + 1e-9);
        if (k > 0) expect(p - out[order[k - 1]![1]]!).toBeGreaterThanOrEqual(gap - 1e-9);
      }
    }
  });
});

describe('bossbar: 단계 인장 갈라짐', () => {
  it('한 번에 두 단계를 넘기면 넘긴 인장마다 갈라지고 알린다', () => {
    const { m, s } = settled({ thresholds: [0.08, 0.06, 0.05], hpRatio: 0.09 });
    const ev = run(m, { ...s, hpRatio: 0.055, phase: 2 }, DT);
    expect(ev.filter((k) => k === EV_PHASE)).toHaveLength(2);
    expect(m.crack[0]).toBeGreaterThanOrEqual(0);
    expect(m.crack[0]).toBeLessThan(50);
    expect(m.crack[1]).toBeGreaterThanOrEqual(0);
    expect(m.crack[2]).toBe(-1);
  });

  it('체력이 다시 차올라도 이미 갈라진 인장은 그대로다 (가짜 봉황의 되살아남)', () => {
    const { m, s } = settled({ thresholds: [0.08, 0.06, 0.05], hpRatio: 0.09 });
    run(m, { ...s, hpRatio: 0.079, phase: 1, invuln: true }, 0.5);
    run(m, { ...s, hpRatio: 0.75, phase: 1, invuln: false }, 1.5);
    expect(m.crack[0]).toBeGreaterThan(1);
    expect(m.crack[1]).toBe(-1);
  });

  it('등장 중에 넘어온 단계는 갈라진 채로 두고 알리지 않는다', () => {
    const m = new BarModel();
    const ev = run(m, state({ phase: 2, hpRatio: 0.2, introT: 0.5 }), 0.2);
    expect(ev).not.toContain(EV_PHASE);
    expect(m.crack[0]).toBe(99);
    expect(m.crack[1]).toBe(99);
  });
});

describe('bossbar: 칸 밑에 든 우두머리', () => {
  const rect = { x: 345, y: 8, w: 589, h: 72 };
  // 1280×720, 배율 1, 카메라가 (0, 0) 을 화면 가운데에 둔다
  const cam = { scale: 1, tx: 640, ty: 360 };

  it('싸움터 가운데의 우두머리는 칸 밑에 들지 않는다', () => {
    expect(underRect({ x: 0, y: 0, radius: 40 }, rect, cam, 1)).toBe(0);
  });

  it('위로 올라가 볏까지 칸에 들어가면 그 몫만큼 든다', () => {
    const half = underRect({ x: 0, y: -360 + 80 + 40, radius: 40 }, rect, cam, 1);
    expect(half).toBeGreaterThan(0.15);
    expect(half).toBeLessThan(1);
    expect(underRect({ x: 0, y: -360 + 60, radius: 15 }, rect, cam, 1)).toBeCloseTo(1, 6);
  });

  it('칸 옆으로 비켜 서면 들지 않는다 (기기 배율 2 에서도 같은 셈)', () => {
    const cam2 = { scale: 2, tx: 1280, ty: 720 };
    expect(underRect({ x: -600, y: -330, radius: 30 }, rect, cam2, 2)).toBe(0);
    expect(underRect({ x: 0, y: -300, radius: 30 }, rect, cam2, 2)).toBeCloseTo(underRect({ x: 0, y: -300, radius: 30 }, rect, cam, 1), 9);
  });
});
