/**
 * 체력바 두 번째 다듬기의 약속들:
 *  - 울음을 다 채워 터뜨렸을 때만 새벽빛이 부적을 훑는다 (도중에 끊긴 울음, 쓰러짐에는 없다).
 *  - 쓰러지면 마지막 일격과 함께(150ms 안) 갈라지기 시작한다.
 *  - 막기가 누구에게서 온 것도 아닌 피해까지 다 막으면(무정란이 곁알 고리에 싸인 동안) 접는다. 방향을 보는 막기는 아니다.
 *  - 밝은 먹 뒤의 종이는 어두워지고 먹 빛깔은 그대로다 (가마솥의 감빛이 하얗게 바래지 않는다).
 *  - 검은 종이의 잃은 자리는 옅은 재빛, 밝은 종이의 탄 자국은 붉지 않은 그을음.
 *  - 열두 우두머리의 부적은 빛깔이 서로 갈리고, 모두 더운 색이다.
 */
import { describe, expect, it } from 'vitest';
import '@/content';
import { guardShut, type BossBarState } from '@/render/hud/bossSlot';
import { DRESS, dressOf } from '@/render/hud/bossbar/dress';
import { balance, INK_GAP, lumOf, materialOf } from '@/render/hud/bossbar/material';
import { BarModel, EV_FLARE, TIMING } from '@/render/hud/bossbar/model';
import { P } from '@/render/palette';
import { SHELL_R, SLOTS } from '@/content/enemies/gyeotal';
import { Bosses } from '@/sim/registry';
import type { Enemy, WorldView } from '@/sim/types';

const DT = 1 / 120;

function state(over: Partial<BossBarState> = {}): BossBarState {
  return {
    id: 'test_boss',
    uid: 1,
    name: '시험',
    title: '',
    skin: { paper: '#e8dcc0', ink: '#b8322a', seal: '새', edge: 'ember' },
    hpRatio: 0.8,
    thresholds: [0.5],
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
  const n = Math.max(1, Math.round(seconds / DT));
  for (let i = 0; i < n; i++) {
    m.update(s, DT);
    for (let e = 0; e < m.evN; e++) ev.push(m.evK[e]!);
    m.evN = 0;
  }
  return ev;
}

function settled(): { m: BarModel; s: BossBarState } {
  const m = new BarModel();
  const s = state();
  run(m, s, TIMING.INTRO_END + 0.5);
  return { m, s };
}

function rgb(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

describe('bossbar: 울음을 터뜨린 순간', () => {
  it('다 찬 울음이 꺼지면 한 번 새벽빛이 훑고, FLARE 뒤에 끝난다', () => {
    const { m, s } = settled();
    for (let c = 0.1; c <= 1.0001; c += 0.05) run(m, { ...s, crow: Math.min(1, c) }, 0.05);
    expect(m.flareT).toBe(-1);
    const ev = run(m, { ...s, crow: null }, DT);
    expect(ev).toContain(EV_FLARE);
    expect(m.flareT).toBeGreaterThanOrEqual(0);
    run(m, { ...s, crow: null }, TIMING.FLARE + 0.05);
    expect(m.flareT).toBe(-1);
  });

  it('도중에 끊긴 울음(다 차기 전에 꺼짐)은 터뜨린 것이 아니다', () => {
    const { m, s } = settled();
    for (let c = 0.1; c <= 0.9; c += 0.05) run(m, { ...s, crow: c }, 0.05);
    const ev = run(m, { ...s, crow: null }, 0.2);
    expect(ev).not.toContain(EV_FLARE);
    expect(m.flareT).toBe(-1);
  });

  it('쓰러지면서 꺼진 울음에는 없다', () => {
    const { m, s } = settled();
    run(m, { ...s, crow: 1 }, 0.3);
    const ev = run(m, { ...s, crow: null, dead: true, hpRatio: 0 }, 0.2);
    expect(ev).not.toContain(EV_FLARE);
  });
});

describe('bossbar: 쓰러짐', () => {
  it('마지막 일격과 함께 150ms 안에 갈라지기 시작한다', () => {
    expect(TIMING.DEATH_WAIT).toBeLessThan(0.15);
    const { m, s } = settled();
    run(m, { ...s, dead: true, hpRatio: 0 }, 0.15);
    expect(m.deathT).toBeGreaterThan(TIMING.DEATH_WAIT);
  });
});

describe('bossbar: 막기로 닿지 않는 동안 접기', () => {
  const e = { x: 0, y: 0 } as unknown as Enemy;
  const world = { enemies: [] } as unknown as WorldView;

  it('아무에게서 온 것도 아닌 피해까지 다 막으면 접는다', () => {
    expect(guardShut({ guard: () => 0 }, e, world)).toBe(true);
  });

  it('쏜 쪽을 보고 막는 것, 막기가 없는 것, 막기가 깨진 것은 접지 않는다', () => {
    expect(guardShut({ guard: (_b, d, by) => (by === null ? d : 0) }, e, world)).toBe(false);
    expect(guardShut({}, e, world)).toBe(false);
    expect(guardShut(undefined, e, world)).toBe(false);
    expect(
      guardShut(
        {
          guard: () => {
            throw new Error('x');
          },
        },
        e,
        world,
      ),
    ).toBe(false);
  });

  it('무정란의 막기는 곁알이 고리를 다 채웠을 때만 다 막는다', () => {
    const def = Bosses.get('mujeongran');
    const b = { x: 0, y: 0, radius: 40 } as unknown as Enemy;
    expect(guardShut(def, b, { enemies: [] } as unknown as WorldView)).toBe(false);
    const egg = (i: number): object => ({ defId: 'gyeotal', dead: false, spawnT: 0, x: Math.cos(i) * SHELL_R, y: Math.sin(i) * SHELL_R });
    const full = Array.from({ length: SLOTS }, (_, i) => egg(i));
    expect(guardShut(def, b, { enemies: full } as unknown as WorldView)).toBe(true);
    expect(guardShut(def, b, { enemies: full.slice(1) } as unknown as WorldView)).toBe(false);
  });
});

describe('bossbar material: 빛깔', () => {
  it('밝은 먹 뒤의 종이를 어둡게 하고, 먹 빛깔(감빛)은 바래지 않는다', () => {
    const [paper, ink] = balance(P.ash, P.persimmon);
    expect(ink).toBe(P.persimmon);
    expect(lumOf(paper)).toBeLessThan(lumOf(P.ash));
    expect(Math.abs(lumOf(ink) - lumOf(paper))).toBeGreaterThanOrEqual(INK_GAP);
  });

  it('짙은 먹 뒤의 종이는 35% 까지만 밝히고, 그래도 모자라면 먹을 민다', () => {
    const [paper, ink] = balance(P.henCream, P.henBrown);
    expect(Math.abs(lumOf(ink) - lumOf(paper))).toBeGreaterThanOrEqual(INK_GAP);
    expect(lumOf(paper)).toBeGreaterThanOrEqual(lumOf(P.henCream));
  });

  it('검은 종이의 잃은 자리는 종이보다 한참 밝은 재빛이다 (크게 맞은 것이 검은 종이에 묻히지 않는다)', () => {
    const M = materialOf({ paper: P.ink, ink: P.bone, seal: '검', edge: 'shadow' });
    expect(lumOf(M.ghost) - lumOf(M.paper)).toBeGreaterThan(0.3);
    expect(lumOf(M.colors[0]!) - lumOf(M.paper)).toBeGreaterThan(0.3);
  });

  it('밝은 종이의 탄 자국은 붉은 기 없는 옅은 그을음이다 (남은 체력 한 토막으로 읽히지 않게)', () => {
    const M = materialOf({ paper: P.paperLit, ink: P.ink, seal: '첫', edge: 'ember' });
    const [r, g, b] = rgb(M.stain);
    const [pr, pg, pb] = rgb(M.paper);
    // 종이보다 어둡되, 붉은 쪽으로 쏠림(빨강-초록)이 종이보다 15 넘게 커지지 않는다
    expect(r + g + b).toBeLessThan(pr + pg + pb);
    expect(r - g - (pr - pg)).toBeLessThan(15);
    void pb;
  });

  it('쓰러질 때의 앞은 가장자리마다 다르고, 그림자·먹·서리·깃은 불빛이 없다', () => {
    for (const edge of ['frost', 'ink', 'feather', 'shadow'] as const) {
      const M = materialOf({ paper: P.paper, ink: P.ink, seal: '새', edge });
      expect(M.deathGlow, edge).toBe(false);
      expect(M.deathCore, edge).not.toBe(P.persimmon);
    }
    expect(materialOf({ paper: P.paper, ink: P.cinnabar, seal: '새', edge: 'ember' }).deathGlow).toBe(true);
  });
});

describe('bossbar dress: 열두 부적', () => {
  const ids = Bosses.all().map((b) => b.id);

  it('있는 우두머리마다 차림이 있고, 차림은 있는 우두머리에게만 있다', () => {
    expect(ids.length).toBeGreaterThanOrEqual(12);
    for (const id of ids) expect(DRESS[id], id).toBeDefined();
    for (const id of Object.keys(DRESS)) expect(ids, id).toContain(id);
    expect(dressOf('없는_우두머리').motif).toBe('plain');
  });

  it('종이·먹 빛깔이 서로 갈린다 (둘 중 하나는 RGB 로 40 넘게 다르다)', () => {
    const mats = Bosses.all().map((b) => ({ id: b.id, M: materialOf(b.bar, dressOf(b.id)) }));
    const d = (a: string, b: string): number => {
      const x = rgb(a);
      const y = rgb(b);
      return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
    };
    for (let i = 0; i < mats.length; i++) {
      for (let j = i + 1; j < mats.length; j++) {
        const a = mats[i]!;
        const b = mats[j]!;
        const far = Math.max(d(a.M.paper, b.M.paper), d(a.M.ink, b.M.ink));
        expect(far, `${a.id} · ${b.id}`).toBeGreaterThan(40);
      }
    }
  });

  it('종이·먹·인장은 더운 색이다 (파랑이 빨강보다 세지 않다: 찬 색은 밤손님의 것)', () => {
    for (const b of Bosses.all()) {
      const M = materialOf(b.bar, dressOf(b.id));
      for (const c of [M.paper, M.ink, M.seal]) {
        const [r, , bl] = rgb(c);
        expect(bl, `${b.id} ${c}`).toBeLessThanOrEqual(r + 2);
      }
      expect(Math.abs(lumOf(M.ink) - lumOf(M.paper)), b.id).toBeGreaterThanOrEqual(INK_GAP - 1e-9);
    }
  });
});
