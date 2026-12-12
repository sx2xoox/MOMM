import { describe, expect, it } from 'vitest';
import { emptyGeo, layoutGeo } from '@/render/hud/bossbar/geo';
import {
  BOSS_BAR_WIDTH,
  bossClearBottom,
  hudInsets,
  layoutHud,
  LEVEL_EDGE,
  MAX_SKILL_TILES,
  rectsOverlap,
  SAFE_MARGIN,
  skillTileCount,
  type HudLayout,
  type Rect,
} from '@/render/hud/layout';

const SCREENS: Array<[string, number, number]> = [
  ['1280×720', 1280, 720],
  ['1920×1080', 1920, 1080],
  ['2560×1440', 2560, 1440],
  ['1024×768', 1024, 768],
  ['휴대폰 세로 390×844', 390, 844],
  ['휴대폰 세로 360×640', 360, 640],
  ['휴대폰 가로 844×390', 844, 390],
];

function blocks(l: HudLayout, boss: boolean): Array<[string, Rect]> {
  const out: Array<[string, Rect]> = [
    ['health', l.health],
    ['dash', l.dash],
    ['weapon', l.weapon],
    ['active', l.active],
    ['coins', l.coins],
    ['objective', l.objective],
    ['timer', l.timer],
    ['level', l.level],
  ];
  l.skills.forEach((r, i) => out.push([`skill${i}`, r]));
  l.coop.forEach((r, i) => out.push([`coop${i}`, r]));
  if (boss) out.push(['bossBar', l.bossBar]);
  return out;
}

describe('HUD 자리 배치', () => {
  for (const [name, w, h] of SCREENS) {
    for (const scale of [0.85, 1, 1.3]) {
      for (const boss of [false, true]) {
        it(`${name} · 배율 ${scale}${boss ? ' · 우두머리' : ''}: 칸끼리 겹치지 않고 화면 안에 있다`, () => {
          const l = layoutHud(w, h, { uiScale: scale, boss, tall: true, coop: 3 });
          const bs = blocks(l, boss);
          for (const [n, r] of bs) {
            expect(r.w, n).toBeGreaterThan(0);
            expect(r.h, n).toBeGreaterThan(0);
            expect(r.x, n).toBeGreaterThanOrEqual(SAFE_MARGIN - 0.5);
            expect(r.y, n).toBeGreaterThanOrEqual(SAFE_MARGIN - 0.5);
            expect(r.x + r.w, n).toBeLessThanOrEqual(w - SAFE_MARGIN + 0.5);
            expect(r.y + r.h, n).toBeLessThanOrEqual(h + 0.5);
          }
          for (let i = 0; i < bs.length; i++) {
            for (let j = i + 1; j < bs.length; j++) {
              expect(rectsOverlap(bs[i]![1], bs[j]![1]), `${bs[i]![0]} × ${bs[j]![0]}`).toBe(false);
            }
          }
        });

        it(`${name} · 배율 ${scale}${boss ? ' · 우두머리' : ''}: 한가운데를 가리지 않는다`, () => {
          const l = layoutHud(w, h, { uiScale: scale, boss, tall: true, coop: 3 });
          for (const [n, r] of blocks(l, boss)) expect(rectsOverlap(r, l.centre), n).toBe(false);
          expect(rectsOverlap(l.xp, l.centre)).toBe(false);
        });
      }
    }
  }

  it('우두머리 체력바 자리는 가운데 위, 화면 너비의 46% 다', () => {
    const l = layoutHud(1280, 720, { boss: true });
    expect(l.bossBar.w).toBe(Math.round(1280 * BOSS_BAR_WIDTH));
    expect(Math.abs(l.bossBar.x + l.bossBar.w / 2 - 640)).toBeLessThanOrEqual(1);
    expect(l.bossBar.y).toBe(SAFE_MARGIN);
    // 목표표는 그 아래로 내려간다
    expect(l.objective.y).toBeGreaterThanOrEqual(l.bossBar.y + l.bossBar.h);
  });

  it('낟알 줄은 맨 아래 가장자리에 화면 너비만큼 놓인다', () => {
    for (const [, w, h] of SCREENS) {
      const l = layoutHud(w, h);
      expect(l.xp.x).toBe(0);
      expect(l.xp.w).toBe(w);
      expect(l.xp.y + l.xp.h).toBe(h);
    }
  });

  it('좁은 화면에서는 전부 위 띠로 올라가고, 넓은 화면에서는 아래에 놓인다', () => {
    const phone = layoutHud(390, 844, { coop: 3 });
    expect(phone.mode).toBe('narrow');
    expect(phone.health.y + phone.health.h).toBeLessThan(844 * 0.3);
    expect(phone.active.y + phone.active.h).toBeLessThan(844 * 0.3);
    const wide = layoutHud(1280, 720);
    expect(wide.mode).toBe('wide');
    expect(wide.health.y).toBeGreaterThan(720 * 0.8);
  });

  it('덧판이 덮는 위·아래 띠(카메라가 그만큼 벽 쪽을 더 보인다)', () => {
    const wide = layoutHud(1280, 720);
    const [top, bottom] = hudInsets(wide, 720);
    expect(top).toBe(wide.timer.y + wide.timer.h);
    expect(bottom).toBe(720 - Math.min(wide.health.y, wide.dash.y, wide.weapon.y, wide.coins.y, ...wide.skills.map((r) => r.y)));
    expect(top).toBeLessThan(720 * 0.2);
    expect(bottom).toBeLessThan(720 * 0.25);
    const phone = layoutHud(390, 844, { coop: 3 });
    const [pt, pb] = hudInsets(phone, 844);
    expect(pt).toBeGreaterThanOrEqual(phone.active.y + phone.active.h);
    expect(pt).toBeLessThan(844 * 0.3);
    expect(pb).toBeLessThan(844 * 0.1);
  });

  it('배율이 크면 칸도 커진다', () => {
    const a = layoutHud(1280, 720, { uiScale: 0.85 });
    const b = layoutHud(1280, 720, { uiScale: 1.3 });
    expect(b.health.h).toBeGreaterThan(a.health.h);
    expect(b.weapon.w).toBeGreaterThan(a.weapon.w);
  });
});

describe('재주 칸 수는 밤손님의 칸 수를 따른다', () => {
  it('칸 수: skillSlots, 든 재주가 더 많으면 그 수, 0..MAX_SKILL_TILES', () => {
    expect(skillTileCount(1, 0)).toBe(1);
    expect(skillTileCount(1, 3)).toBe(3);
    expect(skillTileCount(5, 2)).toBe(5);
    expect(skillTileCount(4, 4)).toBe(4);
    expect(skillTileCount(-2, 0)).toBe(0);
    expect(skillTileCount(30, 0)).toBe(MAX_SKILL_TILES);
  });

  for (const n of [1, 4, 5, MAX_SKILL_TILES]) {
    for (const [name, w, h] of SCREENS) {
      for (const scale of [0.85, 1, 1.3]) {
        it(`${name} · 배율 ${scale} · 재주 ${n}칸: 그만큼만 놓이고, 겹치지 않고, 화면 안에 있다`, () => {
          const l = layoutHud(w, h, { uiScale: scale, boss: true, tall: true, coop: 3, skillSlots: n });
          expect(l.skills.length).toBe(n);
          const bs = blocks(l, true);
          for (const [k, r] of bs) {
            expect(r.x, k).toBeGreaterThanOrEqual(SAFE_MARGIN - 0.5);
            expect(r.x + r.w, k).toBeLessThanOrEqual(w - SAFE_MARGIN + 0.5);
            expect(r.y + r.h, k).toBeLessThanOrEqual(h + 0.5);
          }
          for (let i = 0; i < bs.length; i++) {
            for (let j = i + 1; j < bs.length; j++) {
              expect(rectsOverlap(bs[i]![1], bs[j]![1]), `${bs[i]![0]} × ${bs[j]![0]}`).toBe(false);
            }
          }
          for (const [k, r] of bs) expect(rectsOverlap(r, l.centre), k).toBe(false);
          // 연장 · 재주 · 고유 재주가 왼쪽에서 오른쪽으로 한 줄, 아랫선이 연장 칸과 같다
          const row = [l.weapon, ...l.skills, l.active];
          for (let i = 1; i < row.length; i++) {
            expect(row[i]!.x, `칸 ${i}`).toBeGreaterThan(row[i - 1]!.x + row[i - 1]!.w);
            expect(row[i]!.y + row[i]!.h, `칸 ${i}`).toBe(l.weapon.y + l.weapon.h);
          }
          for (const r of l.skills) expect(r.w).toBe(l.active.w);
        });
      }
    }
  }

  it('넓은 화면에서 칸 줄은 몇 칸이든 가운데에 놓인다', () => {
    for (const n of [1, 3, 4, 5]) {
      const l = layoutHud(1280, 720, { skillSlots: n });
      const left = l.weapon.x;
      const right = l.active.x + l.active.w;
      expect(Math.abs((left + right) / 2 - 640), `${n}칸`).toBeLessThanOrEqual(1);
    }
  });

  it('좁은 화면에서 칸이 많아 넘치면 칸을 줄여 한 줄에 넣는다', () => {
    const four = layoutHud(390, 844, { skillSlots: 4 });
    const many = layoutHud(390, 844, { skillSlots: MAX_SKILL_TILES });
    expect(many.skills.length).toBe(MAX_SKILL_TILES);
    expect(many.active.w).toBeLessThan(four.active.w);
    expect(many.active.x + many.active.w).toBeLessThanOrEqual(390 - SAFE_MARGIN);
    // 다섯이면 아직 줄이지 않아도 들어간다
    const five = layoutHud(390, 844, { skillSlots: 5 });
    expect(five.active.w).toBe(four.active.w);
    expect(five.active.x + five.active.w).toBeLessThanOrEqual(390 - SAFE_MARGIN);
    // 넷이면 전과 같은 크기 (여섯 칸 기준)
    expect(layoutHud(390, 844).active.w).toBe(four.active.w);
  });
});

describe('단계 숫자표', () => {
  for (const [name, w, h] of SCREENS) {
    for (const scale of [0.85, 1, 1.3]) {
      it(`${name} · 배율 ${scale}: 먹 테두리 네 변이 다 낟알 줄 위에 들고 다른 칸에 닿지 않는다`, () => {
        const l = layoutHud(w, h, { uiScale: scale, coop: 3 });
        const L = l.level;
        // 아래 테두리까지 낟알 줄 위에 (낟알이 비어도 쪽지 아래 끝이 보인다)
        expect(L.y + L.h + LEVEL_EDGE).toBeLessThanOrEqual(l.xp.y);
        expect(L.h).toBeGreaterThanOrEqual(8);
        const outer = { x: L.x - LEVEL_EDGE, y: L.y - LEVEL_EDGE, w: L.w + 2 * LEVEL_EDGE, h: L.h + 2 * LEVEL_EDGE };
        for (const [k, r] of blocks(l, false)) if (k !== 'level') expect(rectsOverlap(outer, r), k).toBe(false);
      });
    }
  }
});

describe('우두머리 체력바 아래 한 줄 대사 자리', () => {
  it('머리 위 표식이 비켜 갈 선은 대사 받침의 아래 끝보다 아래다', () => {
    for (const [, w, h] of SCREENS) {
      for (const scale of [0.85, 1, 1.3]) {
        const bar = layoutHud(w, h, { uiScale: scale, boss: true }).bossBar;
        const G = emptyGeo();
        layoutGeo(G, bar);
        // bossbar.ts 의 대사 받침: 높이 1.45 × 글자, barkY 위로 0.52 · 아래로 0.48
        const barkBottom = G.barkY + 1.45 * G.barkSize * 0.48;
        const clear = bossClearBottom(bar);
        expect(clear).toBeGreaterThanOrEqual(barkBottom);
        expect(clear).toBeGreaterThan(bar.y + bar.h);
        // 너무 멀리 비키지도 않는다 (칸 아래 30u 안)
        expect(clear - (bar.y + bar.h)).toBeLessThanOrEqual((30 * bar.h) / 72);
      }
    }
  });
});

