/**
 * 우두머리 체력바의 그림 없는 셈 (BarModel): 잇단 타격이 한 불길로 이어지는지, 탄 자리가 남는 박자,
 * 단계를 넘을 때의 차례, 아주 긴 프레임과 깨진 값에도 흐트러지지 않는지.
 * 그리는 쪽(bossbar.ts)은 캔버스가 있어야 해서 시연장(tools/bossbar-demo)에서 본다.
 */
import { describe, expect, it } from 'vitest';
import type { BossBarState } from '@/render/hud/bossSlot';
import { dryness, GHOST_STAGES } from '@/render/hud/bossbar/bake';
import {
  BarModel,
  DEEP_STEP,
  DT_MAX,
  END_BURNT,
  EV_HIT,
  EV_PHASE,
  HEAL_DEADBAND,
  MODE_BURN,
  MODE_IDLE,
  MODE_PAINT,
  TIMING,
  type Ghost,
} from '@/render/hud/bossbar/model';

const DT = 1 / 240;

function state(over: Partial<BossBarState> = {}): BossBarState {
  return {
    id: 'test_boss',
    uid: 7,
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

/** seconds 만큼 돌리고 그동안 나온 사건을 [종류, a] 로 모은다 */
function run(m: BarModel, s: BossBarState, seconds: number, dt = DT): Array<[number, number]> {
  const ev: Array<[number, number]> = [];
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) {
    m.update(s, dt);
    for (let e = 0; e < m.evN; e++) ev.push([m.evK[e]!, m.evA[e]!]);
    m.evN = 0;
  }
  return ev;
}

/** 등장이 끝나 가만히 있는 모델 */
function settled(over: Partial<BossBarState> = {}): { m: BarModel; s: BossBarState } {
  const m = new BarModel();
  const s = state(over);
  run(m, s, TIMING.INTRO_END + 1);
  expect(m.mode).toBe(MODE_IDLE);
  return { m, s };
}

const live = (m: BarModel): Ghost[] => m.ghosts.filter((g) => g.on);

describe('불길 잇기', () => {
  it('MERGE 안에 잇달아 맞으면 한 불길, 한 탄 자리로 이어진다', () => {
    const { m, s } = settled();
    const hits: number[] = [];
    for (let k = 1; k <= 5; k++) {
      s.hpRatio = 1 - 0.02 * k;
      hits.push(...run(m, s, 0.06).filter((e) => e[0] === EV_HIT).map((e) => e[1]));
      expect(live(m)).toHaveLength(1);
    }
    expect(hits).toHaveLength(5);
    const g = live(m)[0]!;
    expect(g.x1).toBeCloseTo(1, 5);
    run(m, s, 0.3);
    expect(m.mode).toBe(MODE_IDLE);
    expect(m.vis).toBeCloseTo(0.9, 5);
    expect(m.end).toBe(END_BURNT);
    // 탄 자리는 새 끝까지 따라 내려왔다
    expect(live(m)[0]!.x0).toBeCloseTo(0.9, 4);
  });

  it('MERGE 가 지나 맞으면 새 탄 자리가 생긴다', () => {
    const { m, s } = settled();
    s.hpRatio = 0.95;
    run(m, s, TIMING.MERGE + 0.05);
    s.hpRatio = 0.9;
    run(m, s, 0.02);
    expect(live(m)).toHaveLength(2);
  });

  it('잇단 타격의 불길은 매번 120~220ms 를 넘지 않게 끝까지 먹는다', () => {
    const { m, s } = settled();
    s.hpRatio = 0.97;
    run(m, s, 0.05);
    s.hpRatio = 0.6;
    let t = 0;
    while (m.mode === MODE_BURN && t < 1) {
      m.update(s, DT);
      m.evN = 0;
      t += DT;
    }
    expect(m.vis).toBeCloseTo(0.6, 5);
    expect(t).toBeLessThanOrEqual(TIMING.BURN_MAX + 0.01);
  });
});

describe('탄 자리의 박자', () => {
  it('마지막 타격 뒤 hold 동안 검게 남고, CRUMBLE 에 걸쳐 부서져 사라진다', () => {
    const { m, s } = settled();
    s.hpRatio = 0.8;
    run(m, s, m.hold - 0.03);
    const g = live(m)[0]!;
    expect(g.crumble).toBe(-1);
    run(m, s, 0.06);
    expect(g.crumble).toBeGreaterThanOrEqual(0);
    // 한 프레임에 떨어진 몫을 그리는 쪽이 알 수 있다
    expect(g.crumble0).toBeLessThanOrEqual(g.crumble);
    run(m, s, m.crumbleDur * 0.5);
    expect(g.on).toBe(true);
    expect(g.crumble).toBeGreaterThan(0.3);
    run(m, s, m.crumbleDur * 0.6);
    expect(g.on).toBe(false);
  });

  it('쉬지 않고 맞아도 HOLD_MAX 가 지나면 부서지기 시작한다', () => {
    const { m, s } = settled();
    let first: Ghost | null = null;
    for (let k = 1; k <= 12; k++) {
      s.hpRatio = 1 - 0.015 * k;
      run(m, s, 0.15);
      if (!first) first = live(m)[0]!;
      if (first.age >= TIMING.HOLD_MAX + 0.01) break;
    }
    expect(first!.age).toBeGreaterThan(TIMING.HOLD_MAX);
    expect(first!.crumble === -1 && first!.on).toBe(false);
  });

  it('다 부서진 그림은 GHOST_STAGES 장으로 나뉘어 있다', () => {
    expect(GHOST_STAGES).toBeGreaterThanOrEqual(6);
  });
});

describe('단계 넘기', () => {
  it('넘긴 단계마다 인장이 갈라지고, 튀어 오르는 것(CRACK_POP)을 보인 뒤에 접힌다', () => {
    const { m, s } = settled();
    s.hpRatio = 0.6;
    s.phase = 1;
    s.invuln = true;
    const ev = run(m, s, DT);
    expect(ev.filter((e) => e[0] === EV_PHASE)).toEqual([[EV_PHASE, 0]]);
    expect(m.crack[0]).toBeGreaterThanOrEqual(0);
    expect(m.crack[1]).toBe(-1);
    expect(m.phaseT).toBeGreaterThanOrEqual(0);
    expect(m.reinkT).toBeGreaterThanOrEqual(0);
    expect(m.fold).toBe(0);
    run(m, s, TIMING.CRACK_POP - 0.02);
    expect(m.fold).toBe(0);
    run(m, s, 0.05 + TIMING.FOLD_IN);
    expect(m.fold).toBe(1);
    run(m, s, TIMING.REINK);
    expect(m.deep).toBeCloseTo(DEEP_STEP, 6);
  });

  it('두 단계를 한꺼번에 넘으면 두 인장이 함께 갈라진다', () => {
    const { m, s } = settled();
    s.hpRatio = 0.2;
    s.phase = 2;
    const ev = run(m, s, 0.1);
    expect(ev.filter((e) => e[0] === EV_PHASE).map((e) => e[1])).toEqual([0, 1]);
    run(m, s, TIMING.REINK);
    expect(m.deep).toBeCloseTo(2 * DEEP_STEP, 6);
  });
});

describe('긴 프레임과 깨진 값', () => {
  it('한 프레임이 아무리 길어도 DT_MAX 만큼만 흐른다', () => {
    const a = settled();
    const b = settled();
    a.s.hpRatio = b.s.hpRatio = 0.3;
    run(a.m, a.s, DT);
    run(b.m, b.s, DT);
    const c0 = a.m.clock;
    a.m.update(a.s, 30);
    b.m.update(b.s, DT_MAX);
    expect(a.m.clock - c0).toBeCloseTo(DT_MAX, 9);
    expect(a.m.vis).toBeCloseTo(b.m.vis, 9);
    // 불길은 한 프레임에 다 먹지 않는다 (탄 자리가 보일 틈이 있다)
    expect(live(a.m)).toHaveLength(1);
  });

  it('0, 음수, NaN 프레임은 시간을 흘리지 않는다', () => {
    const { m, s } = settled();
    const c0 = m.clock;
    m.update(s, 0);
    m.update(s, -1);
    m.update(s, Number.NaN);
    expect(m.clock).toBe(c0);
  });

  it('체력이 NaN 이면 지난 값을 그대로 둔다', () => {
    const { m, s } = settled({ hpRatio: 0.7 });
    s.hpRatio = Number.NaN;
    run(m, s, 0.5);
    expect(m.vis).toBeCloseTo(0.7, 6);
    expect(m.target).toBeCloseTo(0.7, 6);
    expect(Number.isFinite(m.vis)).toBe(true);
    s.hpRatio = 0.5;
    run(m, s, 0.4);
    expect(m.vis).toBeCloseTo(0.5, 6);
  });
});

describe('회복과 붓', () => {
  it('막 탄 뒤 아주 조금 돌아오면 붓을 들지 않고 모았다가 MERGE 뒤에 긋는다', () => {
    const { m, s } = settled();
    s.hpRatio = 0.8;
    run(m, s, 0.05);
    s.hpRatio = 0.8 + HEAL_DEADBAND * 0.5;
    run(m, s, 0.25);
    expect(m.mode).not.toBe(MODE_PAINT);
    run(m, s, TIMING.MERGE);
    expect(m.target).toBeCloseTo(s.hpRatio, 6);
  });

  it('맞고 낫기를 매 프레임 번갈아도 획 끝이 떨지 않는다', () => {
    const { m, s } = settled({ hpRatio: 0.6 });
    let prev = m.vis;
    let flips = 0;
    let lastDir = 0;
    for (let i = 0; i < 240; i++) {
      s.hpRatio = i % 2 === 0 ? 0.6 - 0.002 : 0.6;
      m.update(s, DT);
      m.evN = 0;
      const d = Math.sign(m.vis - prev);
      if (d !== 0 && lastDir !== 0 && d !== lastDir) flips++;
      if (d !== 0) lastDir = d;
      prev = m.vis;
    }
    expect(flips).toBeLessThan(6);
  });

  it('긋는 중에 맞아도 붓끝은 뒤로 튀지 않는다', () => {
    const { m, s } = settled({ hpRatio: 0.3 });
    s.hpRatio = 0.9;
    run(m, s, 0.1);
    expect(m.mode).toBe(MODE_PAINT);
    let prev = m.vis;
    s.hpRatio = 0.75;
    for (let i = 0; i < 120; i++) {
      m.update(s, DT);
      m.evN = 0;
      expect(m.vis).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = m.vis;
    }
    run(m, s, 0.9);
    expect(m.mode).toBe(MODE_IDLE);
    expect(m.vis).toBeCloseTo(0.75, 6);
  });

  it('마른 붓은 획의 앞쪽에서 0, 끝으로 갈수록 1 에 가깝다', () => {
    expect(dryness(0.2)).toBe(0);
    expect(dryness(0.7)).toBeGreaterThan(0);
    expect(dryness(1)).toBeCloseTo(1, 6);
    for (let u = 0; u < 1; u += 0.05) expect(dryness(u + 0.05)).toBeGreaterThanOrEqual(dryness(u));
  });
});

describe('누구의 부적인가', () => {
  it('등장 번호가 같아도 정의가 바뀌면 등장을 처음부터 한다', () => {
    const { m, s } = settled();
    expect(m.clock).toBeGreaterThan(TIMING.INTRO_END);
    s.id = 'other_boss';
    run(m, s, DT);
    expect(m.clock).toBeLessThan(0.05);
    expect(m.vis).toBe(0);
  });

  it('같은 우두머리가 그대로면 등장을 다시 하지 않는다', () => {
    const { m, s } = settled();
    const c0 = m.clock;
    run(m, { ...s }, 0.1);
    expect(m.clock).toBeGreaterThan(c0);
  });
});
