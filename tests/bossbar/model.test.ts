/**
 * 우두머리 체력바(부적)의 움직임 셈. 그림 없이 BarModel 만 돌려 박자와 약속을 따진다:
 * 타는 시간(120~220ms), 잇단 타격이 한 불길로 이어지는지, 탄 자리가 남았다 부서지는지,
 * 회복의 붓질, 단계 전환(인장 갈라짐 → 번쩍임 → 덧칠 → 접힘), 등장과 쓰러짐의 박자.
 */
import { describe, expect, it } from 'vitest';
import type { BossBarState } from '@/render/hud/bossSlot';
import { emptyGeo, GLYPH, layoutGeo, TITLE_ROOM } from '@/render/hud/bossbar/geo';
import { C, COLOR_SLOTS, materialOf } from '@/render/hud/bossbar/material';
import {
  BarModel,
  DEATH_END,
  DEEP_STEP,
  END_BRUSH,
  END_BURNT,
  EV_BIG,
  EV_HIT,
  EV_PHASE,
  EV_SEAL_FALL,
  EV_STAMP,
  EV_TICK,
  MODE_BURN,
  MODE_IDLE,
  MODE_PAINT,
  TIMING,
} from '@/render/hud/bossbar/model';

const DT = 1 / 240;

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

/** 모델을 seconds 만큼 돌리고 그동안 나온 사건(종류 목록)을 돌려준다 */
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

/** 등장을 끝낸 모델 */
function settled(over: Partial<BossBarState> = {}): { m: BarModel; s: BossBarState } {
  const m = new BarModel();
  const s = state(over);
  run(m, s, TIMING.INTRO_END + 0.6);
  return { m, s };
}

/** 지금 타는 불길이 다 먹기까지 걸린 시간 */
function burnTime(m: BarModel, s: BossBarState): number {
  let t = 0;
  while (m.mode === MODE_BURN && t < 2) {
    m.update(s, DT);
    m.evN = 0;
    t += DT;
  }
  return t;
}

const liveGhosts = (m: BarModel): number => m.ghosts.filter((g) => g.on).length;

describe('bossbar model: 등장', () => {
  it('종이가 펴지고 붓이 체력만큼 긋고, 인장은 한 번만 찍힌다', () => {
    const m = new BarModel();
    const s = state({ hpRatio: 0.8 });
    const ev = run(m, s, TIMING.PAINT_AT - 0.02);
    expect(m.shown).toBe(true);
    expect(m.vis).toBe(0);
    expect(ev.filter((k) => k === EV_STAMP)).toHaveLength(0);
    run(m, s, 0.05);
    expect(m.mode).toBe(MODE_PAINT);
    const all = run(m, s, TIMING.INTRO_END);
    expect(m.vis).toBeCloseTo(0.8, 5);
    expect(m.mode).toBe(MODE_IDLE);
    expect(all.filter((k) => k === EV_STAMP)).toHaveLength(1);
    expect(all.filter((k) => k === EV_TICK)).toHaveLength(2);
    expect(m.introDone).toBe(true);
    // 더 돌려도 다시 찍지 않는다
    expect(run(m, s, 2).filter((k) => k === EV_STAMP)).toHaveLength(0);
  });

  it('새 uid 가 오면 등장을 처음부터 한다', () => {
    const { m, s } = settled();
    run(m, { ...s, uid: 2 }, 0.1);
    expect(m.uid).toBe(2);
    expect(m.vis).toBe(0);
    expect(m.introDone).toBe(false);
  });

  it('쓰러진 채로 처음 보면 아무것도 그리지 않고 바쁘지도 않다', () => {
    const m = new BarModel();
    run(m, state({ dead: true, hpRatio: 0 }), 0.2);
    expect(m.shown).toBe(false);
    expect(m.done).toBe(true);
    expect(m.busy).toBe(false);
  });
});

describe('bossbar model: 타들어 감', () => {
  it('작게 맞든 크게 맞든 120~220ms 안에 다 탄다', () => {
    for (const amount of [0.01, 0.02, 0.15, 0.4]) {
      const { m, s } = settled();
      const hit = { ...s, hpRatio: 1 - amount };
      m.update(hit, DT);
      m.evN = 0;
      expect(m.mode).toBe(MODE_BURN);
      const t = burnTime(m, hit) + DT;
      expect(t).toBeGreaterThanOrEqual(TIMING.BURN_MIN - 0.01);
      expect(t).toBeLessThanOrEqual(TIMING.BURN_MAX + 0.01);
      expect(m.vis).toBeCloseTo(1 - amount, 5);
      expect(m.end).toBe(END_BURNT);
    }
  });

  it('잃은 자리는 0.5초쯤 검게 남았다가 부서져 사라진다', () => {
    const { m, s } = settled();
    const hit = { ...s, hpRatio: 0.85 };
    run(m, hit, 0.3);
    const g = m.ghosts.find((x) => x.on)!;
    expect(g).toBeDefined();
    expect(g.crumble).toBe(-1);
    expect(g.x0).toBeCloseTo(0.85, 4);
    expect(g.x1).toBeCloseTo(1, 4);
    run(m, hit, m.hold - 0.3 + 0.05);
    expect(g.crumble).toBeGreaterThanOrEqual(0);
    run(m, hit, m.crumbleDur + 0.05);
    expect(liveGhosts(m)).toBe(0);
  });

  it('잇단 작은 타격은 한 불길, 한 탄 자리로 이어진다', () => {
    const { m, s } = settled();
    let hp = 1;
    const kinds: number[] = [];
    for (let i = 0; i < 10; i++) {
      hp -= 0.012;
      kinds.push(...run(m, { ...s, hpRatio: hp }, 0.03));
    }
    expect(kinds.filter((k) => k === EV_HIT)).toHaveLength(10);
    expect(kinds.filter((k) => k === EV_BIG)).toHaveLength(0);
    expect(liveGhosts(m)).toBe(1);
    const g = m.ghosts.find((x) => x.on)!;
    expect(g.x1).toBeCloseTo(1, 4);
    burnTime(m, { ...s, hpRatio: hp });
    expect(g.x0).toBeCloseTo(hp, 3);
  });

  it('4% 넘게 맞으면 종이가 움찔하고 재가 더 난다', () => {
    const { m, s } = settled();
    const small = run(m, { ...s, hpRatio: 0.98 }, 0.05);
    expect(small).not.toContain(EV_BIG);
    const big = run(m, { ...s, hpRatio: 0.9 }, 0.02);
    expect(big).toContain(EV_BIG);
    expect(Math.abs(m.jx) + Math.abs(m.jy)).toBeGreaterThan(0);
  });
});

describe('bossbar model: 회복', () => {
  it('붓이 지금 끝에서 오른쪽으로 다시 긋고, 붓끝이 가장 젖어 있다', () => {
    const { m, s } = settled({ hpRatio: 0.5 });
    const healed = { ...s, hpRatio: 0.7 };
    m.update(healed, DT);
    expect(m.mode).toBe(MODE_PAINT);
    let last = m.vis;
    for (let i = 0; i < 40; i++) {
      m.update(healed, DT);
      expect(m.vis).toBeGreaterThanOrEqual(last - 1e-9);
      last = m.vis;
    }
    expect(m.wetness(m.vis - 0.005)).toBeGreaterThan(m.wetness(0.5));
    run(m, healed, 1);
    expect(m.vis).toBeCloseTo(0.7, 5);
    expect(m.end).toBe(END_BRUSH);
    // 다 마른다
    run(m, healed, TIMING.WET_LIFE + 0.2);
    expect(m.wetness(0.69)).toBe(0);
  });

  it('타는 중에 조금 돌아오면 불길이 덜 먹고 멈춘다', () => {
    const { m, s } = settled();
    run(m, { ...s, hpRatio: 0.7 }, 0.05);
    const mid = m.vis;
    run(m, { ...s, hpRatio: 0.75 }, 0.5);
    expect(m.vis).toBeCloseTo(0.75, 4);
    expect(m.vis).toBeLessThan(mid);
  });
});

describe('bossbar model: 단계와 무적', () => {
  it('단계를 넘기면 인장이 갈라져 튀어 오르는 것을 보인 뒤 곧 접히고, 덧칠은 접힌 아래에서 마저 한다', () => {
    const { m, s } = settled({ hpRatio: 0.7 });
    const next = { ...s, hpRatio: 0.6, phase: 1, invuln: true };
    const ev = run(m, next, DT);
    expect(ev).toContain(EV_PHASE);
    expect(m.crack[0]).toBeGreaterThanOrEqual(0);
    expect(m.crack[1]).toBe(-1);
    expect(m.phaseT).toBeGreaterThanOrEqual(0);
    expect(m.deepTo).toBeCloseTo(DEEP_STEP, 6);
    run(m, next, TIMING.CRACK_POP * 0.8);
    expect(m.fold).toBe(0);
    // 무적인데 펼쳐 둔 틈은 인장이 튀어 오르는 동안뿐 (0.2초 안)
    expect(TIMING.CRACK_POP).toBeLessThanOrEqual(0.2);
    run(m, next, TIMING.CRACK_POP * 0.2 + TIMING.FOLD_IN + 0.02);
    expect(m.fold).toBe(1);
    run(m, next, TIMING.REINK);
    expect(m.deep).toBeCloseTo(DEEP_STEP, 6);
    expect(m.fold).toBe(1);
    run(m, { ...next, invuln: false }, TIMING.FOLD_OUT + 0.05);
    expect(m.fold).toBe(0);
  });

  it('등장 연출 동안의 무적에는 접지 않는다', () => {
    const m = new BarModel();
    run(m, state({ invuln: true, introT: 1.5 }), 1);
    expect(m.fold).toBe(0);
  });

  it('처음부터 넘긴 단계는 갈라진 채로 보인다', () => {
    const m = new BarModel();
    run(m, state({ phase: 1, hpRatio: 0.5 }), 0.1);
    expect(m.crack[0]).toBe(99);
    expect(m.deep).toBeCloseTo(DEEP_STEP, 6);
  });
});

describe('bossbar model: 쓰러짐', () => {
  it('다 탈 때까지 바쁘고, 인장이 마지막에 떨어진 뒤 끝난다', () => {
    const { m, s } = settled({ hpRatio: 0.2 });
    const dead = { ...s, hpRatio: 0, dead: true };
    run(m, dead, DT);
    expect(m.busy).toBe(true);
    const ev = run(m, dead, DEATH_END - 0.05);
    expect(ev).toContain(EV_SEAL_FALL);
    run(m, dead, 0.2);
    expect(m.done).toBe(true);
    expect(m.busy).toBe(false);
    expect(DEATH_END).toBeLessThan(6);
  });
});

describe('bossbar geo · material', () => {
  it('가만히 있을 때의 그림이 칸 안에 들고, 대사는 칸 아래 18u 안에 든다', () => {
    for (const [w, h, u] of [
      [420, 72, 1],
      [589, 72, 1],
      [860, 72 * 1.3, 1.3],
      [860, 108, 1.5],
      [480, 72 * 0.8, 0.8],
      [358, 58 * 0.975, 0.975],
      [700, 58 * 0.9, 0.9],
      [560, 58 * 0.6, 0.6],
    ] as const) {
      const G = emptyGeo();
      const r = { x: 100, y: 10, w, h };
      expect(layoutGeo(G, r)).toBe(true);
      expect(layoutGeo(G, r)).toBe(false);
      expect(G.px).toBeGreaterThanOrEqual(r.x);
      expect(G.px + G.pw).toBeLessThanOrEqual(r.x + r.w + 1e-6);
      expect(G.py + G.ph).toBeLessThanOrEqual(r.y + r.h);
      // 단계 인장은 종이 아랫자락에 걸쳐 찍는다 (종이 위에 걸치고, 칸 아래로는 8u 안)
      expect(G.tickY - 0.5 * G.tickSize).toBeLessThan(G.py + G.ph);
      expect(G.tickY).toBeGreaterThanOrEqual(G.py + G.ph);
      expect(G.tickY + 0.5 * G.tickSize).toBeLessThanOrEqual(r.y + r.h + 8 * G.u + 1e-6);
      expect(G.sealX + G.sealSize * 0.5).toBeLessThanOrEqual(r.x + r.w);
      // 넓은 화면의 칸(72u)에서는 호칭이 이름 위에 있다 (호칭은 12px 아래로 줄지 않아서 아주 작은 배율에서는 옆으로 간다)
      if (Math.abs(h - 72 * u) < 1e-6 && u >= 0.95) expect(G.titleInline).toBe(false);
      // 획은 1280×720(u = 1)에서 27px: 싸우는 동안 곁눈으로도 읽힌다
      expect(G.sh).toBeCloseTo(27 * (h / 72), 6);
      expect(G.sy).toBeGreaterThanOrEqual(G.py);
      expect(G.sy + G.sh).toBeLessThanOrEqual(G.py + G.ph);
      expect(G.titleSize).toBeGreaterThanOrEqual(12);
      expect(G.tickSize).toBeGreaterThanOrEqual(13);
      // 1280×720 에서 24px (720p 에서도 一 二 三 이 읽힌다)
      if (u === 1 && h === 72) expect(G.tickSize).toBeCloseTo(24, 6);
      // 이름은 종이 윗자락에 걸쳐도 되지만 획을 덮지 않는다 (재어 둔 글자 아랫선이 획 윗선 위)
      expect(G.nameY + GLYPH.displayDown * G.nameSize).toBeLessThanOrEqual(G.sy + 1e-6);
      if (!G.titleInline) {
        // 호칭의 받침과 그 테두리가 이름 글자에 닿지 않는다 (이름 테두리의 바깥 8할까지만 걸친다)
        const titleBottom = G.titleY + GLYPH.readDown * G.titleSize + G.titleOut;
        expect(titleBottom).toBeLessThanOrEqual(G.nameY - GLYPH.displayUp * G.nameSize - 0.2 * G.nameOut + 1e-6);
        // 호칭 윗선(테두리까지)은 칸 위로 TITLE_ROOM 안, 화면 위 끝 아래
        const titleTop = G.titleY - GLYPH.readUp * G.titleSize - G.titleOut;
        expect(titleTop).toBeGreaterThanOrEqual(r.y - TITLE_ROOM * G.u - 1e-6);
        expect(titleTop).toBeGreaterThanOrEqual(-1e-6);
      }
      expect(G.barkY + G.barkSize * 0.6).toBeLessThanOrEqual(r.y + r.h + 18 * u);
      expect(G.sx1 - G.sx0).toBeGreaterThan(r.w * 0.7);
    }
  });

  it('여섯 가장자리마다 빛깔이 빠짐없이 정해진다', () => {
    for (const edge of ['ember', 'frost', 'ink', 'feather', 'gold', 'shadow'] as const) {
      for (const paper of ['#f0e6cc', '#1d1a18']) {
        const M = materialOf({ paper, ink: '#b8322a', seal: '曉', edge });
        expect(M.edge).toBe(edge);
        expect(M.colors).toHaveLength(COLOR_SLOTS);
        for (let i = 0; i < COLOR_SLOTS; i++) expect(M.colors[i]).toMatch(/^(#[0-9a-f]{6}|rgba?\(.+\))$/i);
        expect(M.colors[C.SEAL]).toBe(M.seal);
        expect(M.dark).toBe(paper === '#1d1a18');
      }
    }
  });
});
