import { describe, expect, it } from 'vitest';
import { BOSS_BAR_WIDTH, hudInsets, layoutHud, rectsOverlap, SAFE_MARGIN, type HudLayout, type Rect } from '@/render/hud/layout';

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
