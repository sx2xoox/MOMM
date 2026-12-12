/**
 * 접힌 동안(무적) 돌아온 체력: 접힌 아래에서 긋지 않고 모아 두었다가, 다 펴지고 한 박자 뒤에
 * 접히기 전의 끝에서 새 끝까지 붓이 긋는다 (첫닭의 25→33%, 가짜 봉황의 8→75%).
 * 몇 % 만 돌아와도 붓질이 보일 만큼 긋는다.
 */
import { describe, expect, it } from 'vitest';
import type { BossBarState } from '@/render/hud/bossSlot';
import { BarModel, EV_HIT, EV_REFILL, MODE_BURN, MODE_IDLE, MODE_PAINT, TIMING } from '@/render/hud/bossbar/model';

const DT = 1 / 240;

function state(over: Partial<BossBarState> = {}): BossBarState {
  return {
    id: 'test_boss',
    uid: 1,
    name: '시험',
    title: '',
    skin: { paper: '#f2ead8', ink: '#1c1714', seal: '첫', edge: 'ember' },
    hpRatio: 0.3,
    thresholds: [0.74, 0.5, 0.25],
    phase: 2,
    invuln: false,
    crow: null,
    bark: null,
    introT: 0,
    dead: false,
    ...over,
  };
}

interface Ev {
  k: number;
  a: number;
  b: number;
  t: number;
}

function run(m: BarModel, s: BossBarState, seconds: number, ev: Ev[] = []): Ev[] {
  const n = Math.max(1, Math.round(seconds / DT));
  for (let i = 0; i < n; i++) {
    m.update(s, DT);
    for (let e = 0; e < m.evN; e++) ev.push({ k: m.evK[e]!, a: m.evA[e]!, b: m.evB[e]!, t: m.clock });
    m.evN = 0;
  }
  return ev;
}

/** 등장을 마치고, 단계를 넘겨 접힌 채로 from 에 머문 모델 */
function foldedAt(from: number): { m: BarModel; s: BossBarState } {
  const m = new BarModel();
  const s = state({ hpRatio: from + 0.02 });
  run(m, s, TIMING.INTRO_END + 0.5);
  const crossed = { ...s, hpRatio: from, phase: 3, invuln: true };
  run(m, crossed, 0.3 + TIMING.CRACK_POP + TIMING.FOLD_IN);
  expect(m.fold).toBe(1);
  expect(m.vis).toBeCloseTo(from, 4);
  return { m, s: crossed };
}

/** 접힌 채 from → to 로 돌아온 뒤 펴서, 붓이 다 긋기까지 vis 를 기록한다 */
function refill(from: number, to: number): { m: BarModel; ev: Ev[]; trace: { t: number; vis: number; fold: number; mode: number }[] } {
  const { m, s } = foldedAt(from);
  const healed = { ...s, hpRatio: to };
  const ev = run(m, healed, 1.2);
  // 접힌 아래에서는 긋지 않는다: 접히기 전의 끝 그대로
  expect(m.vis).toBeCloseTo(from, 4);
  expect(m.mode).not.toBe(MODE_PAINT);
  expect(m.healHeld).toBe(true);
  expect(ev.some((e) => e.k === EV_REFILL)).toBe(false);
  const open = { ...healed, invuln: false };
  const trace: { t: number; vis: number; fold: number; mode: number }[] = [];
  for (let i = 0; i < Math.round(2.5 / DT); i++) {
    run(m, open, DT, ev);
    trace.push({ t: m.clock, vis: m.vis, fold: m.fold, mode: m.mode });
  }
  return { m, ev, trace };
}

describe('bossbar model: 접힌 동안 돌아온 체력', () => {
  it('펴진 뒤 한 박자 있다가 접히기 전의 끝에서 새 끝까지 긋는다 (첫닭 25→33%)', () => {
    const { m, ev, trace } = refill(0.25, 0.33);
    const opened = trace.find((f) => f.fold === 0)!;
    const start = trace.find((f) => f.mode === MODE_PAINT)!;
    expect(opened).toBeDefined();
    expect(start).toBeDefined();
    // 다 펴질 때까지는 옛 끝 그대로, 펴진 뒤 HELD_BEAT 만큼 쉬었다가 긋는다
    for (const f of trace) if (f.t < start.t) expect(f.vis).toBeCloseTo(0.25, 4);
    expect(start.t - opened.t).toBeGreaterThanOrEqual(TIMING.HELD_BEAT - 0.01);
    expect(start.t - opened.t).toBeLessThanOrEqual(TIMING.HELD_BEAT + 0.02);
    // 알린다: 붓이 내려앉는 자리(옛 끝)와 새 끝
    const r = ev.filter((e) => e.k === EV_REFILL);
    expect(r).toHaveLength(1);
    expect(r[0]!.a).toBeCloseTo(0.25, 4);
    expect(r[0]!.b).toBeCloseTo(0.33, 4);
    // 오른쪽으로만 나아가고, 새 끝에서 멈춘다
    let last = 0.25;
    for (const f of trace) {
      expect(f.vis).toBeGreaterThanOrEqual(last - 1e-9);
      last = f.vis;
    }
    expect(m.vis).toBeCloseTo(0.33, 5);
    expect(m.mode).toBe(MODE_IDLE);
    expect(m.healHeld).toBe(false);
    // 맞은 것이 아니다
    expect(ev.some((e) => e.k === EV_HIT)).toBe(false);
  });

  it('몇 % 만 돌아와도 HELD_MIN 넘게 긋는다 (곧바로 긋는 회복의 가장 짧은 0.3초보다 길게)', () => {
    const { m, trace } = refill(0.25, 0.28);
    const paint = trace.filter((f) => f.mode === MODE_PAINT);
    const dur = paint[paint.length - 1]!.t - paint[0]!.t + DT;
    expect(dur).toBeGreaterThanOrEqual(TIMING.HELD_MIN - 0.01);
    expect(dur).toBeLessThanOrEqual(TIMING.HELD_MAX + 0.01);
    expect(m.vis).toBeCloseTo(0.28, 5);
  });

  it('다 그은 직후 새로 그은 자리는 젖어 있고 옛 자리는 말라 있다', () => {
    const { m, s } = foldedAt(0.25);
    run(m, { ...s, hpRatio: 0.29 }, 0.8);
    const open = { ...s, hpRatio: 0.29, invuln: false };
    let painting = false;
    for (let i = 0; i < Math.round(2 / DT) && !(painting && m.mode !== MODE_PAINT); i++) {
      run(m, open, DT);
      if (m.mode === MODE_PAINT) painting = true;
    }
    expect(painting).toBe(true);
    expect(m.vis).toBeCloseTo(0.29, 5);
    expect(m.wetness(0.285)).toBeGreaterThan(0.3);
    expect(m.wetness(0.2)).toBe(0);
  });

  it('많이 돌아와도(가짜 봉황 8→75%) 펴진 뒤 8% 에서부터 긋고, 등장 붓질보다 오래 걸리지 않는다', () => {
    const { m, ev, trace } = refill(0.08, 0.75);
    const r = ev.find((e) => e.k === EV_REFILL)!;
    expect(r.a).toBeCloseTo(0.08, 4);
    const paint = trace.filter((f) => f.mode === MODE_PAINT);
    expect(paint[0]!.vis).toBeLessThan(0.2);
    const dur = paint[paint.length - 1]!.t - paint[0]!.t + DT;
    expect(dur).toBeLessThanOrEqual(TIMING.PAINT_DUR + 0.01);
    expect(m.vis).toBeCloseTo(0.75, 5);
  });

  it('펴지는 사이에 맞아 옛 끝보다 덜 남으면 모아 둔 회복은 없던 일, 그대로 탄다', () => {
    const { m, s } = foldedAt(0.25);
    run(m, { ...s, hpRatio: 0.33 }, 0.5);
    expect(m.healHeld).toBe(true);
    const ev = run(m, { ...s, hpRatio: 0.2, invuln: false }, DT);
    expect(m.healHeld).toBe(false);
    expect(m.mode).toBe(MODE_BURN);
    // 얼마나 맞았는지는 보이는 끝(25%)에서 잰다
    const hit = ev.find((e) => e.k === EV_HIT)!;
    expect(hit.a).toBeCloseTo(0.05, 4);
    const after = run(m, { ...s, hpRatio: 0.2, invuln: false }, 1.5);
    expect(after.some((e) => e.k === EV_REFILL)).toBe(false);
    expect(m.vis).toBeCloseTo(0.2, 4);
  });

  it('펴지는 사이에 조금 맞아도 옛 끝보다 많이 남았으면 남은 만큼만 긋는다', () => {
    const { m, s } = foldedAt(0.25);
    run(m, { ...s, hpRatio: 0.33 }, 0.5);
    const ev = run(m, { ...s, hpRatio: 0.31, invuln: false }, 1.6);
    expect(ev.some((e) => e.k === EV_HIT)).toBe(false);
    expect(ev.filter((e) => e.k === EV_REFILL)).toHaveLength(1);
    expect(m.vis).toBeCloseTo(0.31, 5);
  });

  it('접히지 않은 때의 회복은 전과 같이 곧바로 긋는다', () => {
    const m = new BarModel();
    const s = state({ hpRatio: 0.5, phase: 0 });
    run(m, s, TIMING.INTRO_END + 0.5);
    const ev = run(m, { ...s, hpRatio: 0.6 }, DT);
    expect(m.mode).toBe(MODE_PAINT);
    expect(m.healHeld).toBe(false);
    expect(ev.some((e) => e.k === EV_REFILL)).toBe(false);
  });

  it('접힌 채로 쓰러지면 모아 둔 회복을 긋지 않는다', () => {
    const { m, s } = foldedAt(0.25);
    run(m, { ...s, hpRatio: 0.33 }, 0.5);
    const ev = run(m, { ...s, hpRatio: 0, dead: true, invuln: false }, 1);
    expect(ev.some((e) => e.k === EV_REFILL)).toBe(false);
    expect(m.mode).not.toBe(MODE_PAINT);
  });
  it('펴진 뒤 쉬는 한 박자 사이에 또 차도 붓은 한 번만 든다', () => {
    const { m, s } = foldedAt(0.25);
    run(m, { ...s, hpRatio: 0.3 }, 1.0);
    const open = { ...s, hpRatio: 0.3, invuln: false };
    const ev: Ev[] = [];
    // 다 펴질 때까지
    for (let i = 0; i < 2400 && m.fold > 0; i++) run(m, open, DT, ev);
    expect(m.fold).toBe(0);
    // 박자 안에 조금 더 찬다
    run(m, open, TIMING.HELD_BEAT / 2, ev);
    expect(m.mode).not.toBe(MODE_PAINT);
    expect(m.healHeld).toBe(true);
    run(m, { ...open, hpRatio: 0.34 }, 2.0, ev);
    const refills = ev.filter((e) => e.k === EV_REFILL);
    expect(refills.length).toBe(1);
    expect(refills[0]!.a).toBeCloseTo(0.25, 3);
    expect(refills[0]!.b).toBeCloseTo(0.34, 3);
    expect(m.vis).toBeCloseTo(0.34, 3);
  });
});
