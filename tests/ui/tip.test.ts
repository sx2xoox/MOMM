import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TIP_DELAY_MS, TIP_MAX_DETAIL, TIP_LINE_EM, clampDetail, placeTip } from '@/ui/logic/tip';
import type { Rect } from '@/ui/logic/tip';

const VIEW = { w: 1280, h: 720 };
const overlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('placeTip: 풍선이 설 자리', () => {
  it('자리가 있으면 위에 선다', () => {
    const p = placeTip({ x: 300, y: 300, w: 40, h: 40 }, { w: 200, h: 60 }, VIEW);
    expect(p).toEqual({ side: 'top', x: 220, y: 232 });
  });

  it('위가 좁으면 아래로 간다', () => {
    const p = placeTip({ x: 300, y: 20, w: 40, h: 40 }, { w: 200, h: 60 }, VIEW);
    expect(p.side).toBe('bottom');
    expect(p.y).toBe(68);
  });

  it('위아래가 다 좁으면 옆으로 간다', () => {
    const tall = { w: 200, h: 400 };
    expect(placeTip({ x: 100, y: 300, w: 40, h: 40 }, tall, VIEW).side).toBe('right');
    expect(placeTip({ x: 1200, y: 300, w: 40, h: 40 }, tall, VIEW).side).toBe('left');
  });

  it('화면 가장자리에서 안쪽으로 당겨진다', () => {
    expect(placeTip({ x: 0, y: 300, w: 40, h: 40 }, { w: 200, h: 60 }, VIEW).x).toBe(8);
    expect(placeTip({ x: 1260, y: 300, w: 20, h: 40 }, { w: 200, h: 60 }, VIEW).x).toBe(1280 - 200 - 8);
  });

  it('가리키는 것을 덮지 않고 화면 밖으로 나가지 않는다', () => {
    const tips = [
      { w: 180, h: 56 },
      { w: 280, h: 130 },
    ];
    for (const view of [VIEW, { w: 1920, h: 1080 }, { w: 390, h: 844 }]) {
      for (const tip of tips) {
        for (let ax = 0; ax <= view.w - 48; ax += 57) {
          for (let ay = 0; ay <= view.h - 48; ay += 53) {
            const anchor = { x: ax, y: ay, w: 48, h: 48 };
            const p = placeTip(anchor, tip, view);
            const rect = { x: p.x, y: p.y, w: tip.w, h: tip.h };
            expect(overlap(rect, anchor), `${view.w}x${view.h} ${ax},${ay} ${p.side}`).toBe(false);
            expect(rect.x).toBeGreaterThanOrEqual(0);
            expect(rect.y).toBeGreaterThanOrEqual(0);
            expect(rect.x + rect.w).toBeLessThanOrEqual(view.w);
            expect(rect.y + rect.h).toBeLessThanOrEqual(view.h);
          }
        }
      }
    }
  });

  it('어디에도 다 들어가지 않으면 가장 넓은 쪽을 고른다', () => {
    const p = placeTip({ x: 100, y: 40, w: 100, h: 20 }, { w: 400, h: 300 }, { w: 320, h: 300 });
    expect(p.side).toBe('bottom');
  });
});

describe('풍선의 한도 (DESIGN 5장)', () => {
  it('자세한 줄은 세 줄까지, 빈 줄은 뺀다', () => {
    expect(TIP_MAX_DETAIL).toBe(3);
    expect(clampDetail(undefined)).toEqual([]);
    expect(clampDetail(['a', '', 'b'])).toEqual(['a', 'b']);
    expect(clampDetail(['1', '2', '3', '4', '5'])).toEqual(['1', '2', '3']);
  });

  it('폭과 뜨는 시간이 스타일에 적힌 값과 같다', () => {
    const css = readFileSync('src/styles/components.css', 'utf8');
    const tokens = readFileSync('src/styles/tokens.css', 'utf8');
    expect(css).toContain(`--tip-line: ${TIP_LINE_EM}em`);
    expect(tokens).toContain(`--tip-delay: ${TIP_DELAY_MS}ms`);
    expect(TIP_DELAY_MS).toBe(120);
  });

  it('34자 한 줄(띄어쓰기 넷)이 글 폭에 들어간다', () => {
    const HANGUL_EM = 0.892;
    const SPACE_EM = 0.236;
    expect(30 * HANGUL_EM + 4 * SPACE_EM).toBeLessThanOrEqual(TIP_LINE_EM);
  });
});
