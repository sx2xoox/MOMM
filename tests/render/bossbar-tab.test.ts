/**
 * 우두머리 체력바의 이름 쪽지: 이름 글자(받침까지)가 쪽지 안에 다 들고, 받침이 종이띠의 테 · 획 머리에 닿지 않는다.
 * 우두머리 열둘의 이름을 1280×720 · 1920×1080 · 1366×768 · 390×844(좁은 화면)에서, UI 크기 셋으로 잰다.
 * 글자 상자는 GLYPH(시연장에서 measureText 로 잰 몫)로, 글자 폭은 한글 한 자 = 글자 크기로 셈한다.
 */
import { describe, expect, it } from 'vitest';
import '@/content';
import { GLYPH, NAME_CLEAR, emptyGeo, layoutGeo, nameTab, type Box } from '@/render/hud/bossbar/geo';
import { layoutHud } from '@/render/hud/layout';
import { Bosses } from '@/sim/registry';

const SCREENS: ReadonlyArray<readonly [number, number]> = [
  [1280, 720],
  [1920, 1080],
  [1366, 768],
  [390, 844],
];

describe('우두머리 이름 쪽지', () => {
  it('우두머리 열둘', () => {
    expect(Bosses.all().length).toBe(12);
  });

  it('어느 화면 · UI 크기에서든 쪽지가 이름 글자 상자를 다 품고, 받침 아래로 종이띠까지 틈이 있다', () => {
    const tab: Box = { x0: 0, y0: 0, x1: 0, y1: 0 };
    const glyph: Box = { x0: 0, y0: 0, x1: 0, y1: 0 };
    for (const [w, h] of SCREENS) {
      for (const uiScale of [0.8, 1, 1.3]) {
        const lay = layoutHud(w, h, { boss: true, uiScale });
        const r = lay.bossBar;
        const G = emptyGeo();
        layoutGeo(G, r);
        for (const def of Bosses.all()) {
          const name = def.name.ko;
          const title = def.title.ko;
          const textW = [...name].length * G.nameSize;
          const extra = G.titleInline ? 0.6 * G.titleSize + [...title].length * G.titleSize * 0.95 : 0;
          nameTab(G, textW, extra, tab, glyph);
          const at = `${w}x${h} ui ${uiScale} ${name}`;
          // 쪽지가 글자 상자를 품는다
          expect(tab.x0, at).toBeLessThanOrEqual(glyph.x0);
          expect(tab.x1, at).toBeGreaterThanOrEqual(glyph.x1);
          expect(tab.y0, at).toBeLessThan(glyph.y0);
          expect(tab.y1, at).toBeGreaterThan(glyph.y1);
          // 받침 아래로 종이띠 윗변(G.py = 쪽지 아래 끝)까지 띄운다
          expect(G.py - glyph.y1, at).toBeGreaterThanOrEqual(NAME_CLEAR * G.u * 0.99);
          // 이름의 윗머리가 화면 밖으로 나가지 않는다
          expect(glyph.y0, at).toBeGreaterThanOrEqual(0);
          // 위에 따로 쓰는 호칭도 화면 안
          if (!G.titleInline) expect(G.titleY - GLYPH.readUp * G.titleSize - G.titleOut, at).toBeGreaterThanOrEqual(-1e-6);
        }
      }
    }
  });
});
