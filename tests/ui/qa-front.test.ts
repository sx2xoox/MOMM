/**
 * 최종 점검에서 고친 앞단의 약속들: 좁은 화면의 우두머리 체력바가 멈춤 단추를 비켜 선다, 더 보기 쪽지의 자리,
 * 단계 올림의 석 장에 붙는 갈래 꼬리표, 옅거나 짙은 닭 장판의 테두리, 이름 쪽지의 먹.
 */
import { describe, expect, it } from 'vitest';
import '@/content';
import { t } from '@/i18n/ko';
import { INK_GAP, NAME_GAP, inkAgainst, lumOf } from '@/render/hud/bossbar/material';
import { layoutHud, NARROW_PAUSE_ROOM } from '@/render/hud/layout';
import { isFaintTone } from '@/render/layers/zones';
import { P } from '@/render/palette';
import { Cards, Skills, Weapons } from '@/sim/registry';
import { viewOption } from '@/ui/screens/run/overlays/table/options';
import { notePlace } from '@/ui/screens/run/overlays/table/parts';

describe('좁은 화면의 우두머리 체력바', () => {
  it('오른쪽 끝이 멈춤 단추 자리를 비운다', () => {
    for (const [w, h] of [
      [390, 844],
      [360, 780],
      [430, 932],
    ] as const) {
      const lay = layoutHud(w, h);
      expect(lay.mode).toBe('narrow');
      const right = lay.bossBar.x + lay.bossBar.w;
      expect(right).toBeLessThanOrEqual(w - lay.margin - NARROW_PAUSE_ROOM + 0.5);
      expect(lay.bossBar.w).toBeGreaterThan(w * 0.5);
    }
  });

  it('넓은 화면은 그대로 가운데에 선다', () => {
    const lay = layoutHud(1280, 720);
    expect(lay.mode).toBe('wide');
    expect(Math.abs(lay.bossBar.x + lay.bossBar.w / 2 - 640)).toBeLessThanOrEqual(1);
  });
});

describe('더 보기 쪽지의 자리 (notePlace)', () => {
  const vw = 1280;
  const vh = 720;
  it('큰 패: 위에 자리가 있으면 패 위에, 가운데를 맞춘다', () => {
    const at = notePlace('lg', { left: 500, right: 700, top: 300, bottom: 600 }, 640, 260, 120, vw, vh);
    expect(at.y).toBe(300 - 6 - 120);
    expect(at.x + at.w / 2).toBeCloseTo(600, 5);
  });
  it('큰 패: 위가 모자라면 종이 아래로, 화면 밖으로 나가지 않는다', () => {
    const at = notePlace('lg', { left: 1150, right: 1270, top: 60, bottom: 500 }, 560, 260, 120, vw, vh);
    expect(at.y).toBe(566);
    expect(at.x + at.w).toBeLessThanOrEqual(vw - 16);
  });
  it('줄 패(좁은 화면): 종이 아래 온 너비로', () => {
    const at = notePlace('row', { left: 20, right: 370, top: 200, bottom: 300 }, 640, 300, 120, 390, 844);
    expect(at).toEqual({ x: 16, y: 646, w: 390 - 32 });
  });
  it('어디에도 자리가 없으면 패 바로 아래', () => {
    const at = notePlace('row', { left: 20, right: 370, top: 200, bottom: 300 }, 800, 300, 120, 390, 844);
    expect(at.y).toBe(306);
  });
});

describe('단계 올림의 갈래 꼬리표', () => {
  it('패 · 재주 · 연장이 제 이름을 단다', () => {
    const card = Cards.all()[0]!;
    const skill = Skills.all()[0]!;
    const weapon = Weapons.all()[0]!;
    expect(viewOption({ kind: 'card', id: card.id, level: 1 }).sort).toBe(t('table.sort.card'));
    expect(viewOption({ kind: 'skill', id: skill.id, level: 1 }).sort).toBe(t('table.sort.skill'));
    expect(viewOption({ kind: 'skillUp', id: skill.id, level: 2 }).sort).toBe(t('table.sort.skill'));
    expect(viewOption({ kind: 'weaponUp', id: weapon.id, level: 2 }).sort).toBe(t('table.sort.weapon'));
  });
  it('꼬리표 글은 용어 표의 말이다', () => {
    expect([t('table.sort.card'), t('table.sort.skill'), t('table.sort.weapon')]).toEqual(['패', '재주', '연장']);
  });
});

describe('닭 장판의 테두리 (isFaintTone)', () => {
  it('흰 · 소색 · 뼈 · 새벽빛 · 묽은 먹은 테두리로 서지 못한다', () => {
    for (const c of [P.white, P.bone, P.paperLit, P.dawnHot, P.inkSoft, P.ink]) expect(isFaintTone(c)).toBe(true);
  });
  it('닭의 더운 색과 잿빛은 그대로 선다', () => {
    for (const c of [P.vermilion, P.cinnabar, P.persimmon, P.dawn, P.henRust, P.ashDark, P.glaze]) expect(isFaintTone(c)).toBe(false);
  });
  it('#rrggbb 가 아닌 색은 건드리지 않는다', () => {
    expect(isFaintTone('rgba(0,0,0,0.5)')).toBe(false);
  });
});

describe('우두머리 이름 쪽지의 먹', () => {
  it('이름 먹은 종이와 NAME_GAP 이상 떨어진다 (획의 INK_GAP 보다 넓게)', () => {
    expect(NAME_GAP).toBeGreaterThan(INK_GAP);
    const pairs: Array<[string, string]> = [
      [P.batter, '#742619'],
      ['#fcdc9c', P.henRust],
      [P.paperAged, P.cinnabar],
    ];
    for (const [paper, ink] of pairs) {
      const out = inkAgainst(ink, paper, NAME_GAP);
      expect(Math.abs(lumOf(out) - lumOf(paper))).toBeGreaterThanOrEqual(NAME_GAP - 1e-9);
    }
  });
  it('기본 간격은 그대로 INK_GAP', () => {
    const out = inkAgainst(P.henRust, '#fcdc9c');
    expect(Math.abs(lumOf(out) - lumOf('#fcdc9c'))).toBeGreaterThanOrEqual(INK_GAP - 1e-9);
  });
});
