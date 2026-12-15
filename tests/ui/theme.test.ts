import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { P } from '@/render/palette';
import { UI, deckle, isNarrow, rootFontPx, themeVars } from '@/ui/theme';

/** WCAG 상대 휘도 */
function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`색을 읽지 못했다: ${hex}`);
  const n = parseInt(m[1]!, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe('글과 바탕의 대비 (AA)', () => {
  const AA = 4.5;
  const pairs: Array<[string, string, string]> = [
    ['종이 위 먹글씨', P.ink, P.paper],
    ['밝은 종이 위 먹글씨', P.ink, P.paperLit],
    ['누런 종이 위 먹글씨', P.ink, P.paperAged],
    ['책갈피(꺼진 것) 글씨', P.inkSoft, P.paperShade],
    ['종이 위 흐린 글', UI.textMuted, P.paper],
    ['밝은 종이 위 흐린 글', UI.textMuted, P.paperLit],
    ['밤 위 글씨', P.paper, P.night],
    ['밤 위 흐린 글', UI.nightMuted, P.night],
    ['깊은 밤 위 흐린 글', UI.nightMuted, P.nightDeep],
    ['인장 글자', UI.sealInk, UI.seal],
    ['먹 바탕 위 종이색 글(눌린 키)', P.paper, P.ink],
  ];
  for (const [name, fg, bg] of pairs) {
    it(`${name}: ${fg} / ${bg}`, () => {
      expect(contrast(fg, bg)).toBeGreaterThanOrEqual(AA);
    });
  }

  it('장식선 색은 글보다 흐리다 (글에는 쓰지 않는 색)', () => {
    expect(contrast(UI.textFaint, P.paper)).toBeLessThan(contrast(UI.textMuted, P.paper));
    expect(contrast(UI.rule, P.paper)).toBeLessThan(contrast(UI.textFaint, P.paper));
  });
});

describe('색 변수', () => {
  const vars = themeVars();

  it('팔레트의 색이 빠짐없이 변수로 나온다', () => {
    for (const k of Object.keys(P)) {
      const name = `--c-${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;
      expect(vars[name], name).toBe(P[k as keyof typeof P]);
    }
    expect(vars['--c-paper-lit']).toBe(P.paperLit);
    expect(vars['--u-seal']).toBe(P.cinnabar);
  });

  it('값은 색이거나 글꼴 이름이다 — 그라데이션은 없다', () => {
    for (const [k, v] of Object.entries(vars)) {
      expect(v, k).not.toMatch(/gradient/i);
      if (!k.startsWith('--font-')) expect(v, k).toMatch(/^(#[0-9a-f]{6}|rgba?\([^)]+\))$/i);
    }
  });

  it('첫 화면이 뜨기 전의 바탕이 밤색과 같다', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).toContain(`background: ${P.night};`);
    expect(html).toContain(`<meta name="theme-color" content="${P.night}" />`);
  });
});

describe('index.html', () => {
  const html = readFileSync('index.html', 'utf8');

  it('제목과 검색 설명이 그대로 있다', () => {
    expect(html).toContain('<title>첫닭</title>');
    expect(html).toMatch(/<meta name="claude:search" content="[^"]{40,}"/);
  });

  it('밖에서 가져오는 것이 없다 (끊긴 곳에서도 뜬다)', () => {
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toMatch(/<link[^>]+href=/);
    const scripts = [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]);
    expect(scripts).toEqual(['/src/main.ts']);
  });
});

describe('rootFontPx: 화면 크기를 따라가는 글자 크기', () => {
  it('기준 화면(1280×720)에서 16px, 큰 화면에서는 같은 비율로 커진다', () => {
    expect(rootFontPx(1280, 720, 1)).toBe(16);
    expect(rootFontPx(1920, 1080, 1)).toBe(24);
    expect(rootFontPx(2560, 1440, 1)).toBe(32);
  });

  it('가로세로 가운데 좁은 쪽을 따른다', () => {
    expect(rootFontPx(2560, 1080, 1)).toBe(24);
    expect(rootFontPx(1280, 1440, 1)).toBe(16);
  });

  it('너무 작아지지도 너무 커지지도 않는다', () => {
    expect(rootFontPx(1000, 600, 1)).toBe(13.6);
    expect(rootFontPx(7680, 4320, 1)).toBe(36);
  });

  it('전화기와 세워 든 판은 늘리지 않는다', () => {
    expect(rootFontPx(390, 844, 1)).toBe(16);
    expect(rootFontPx(820, 1180, 1)).toBe(16);
    expect(rootFontPx(844, 390, 1)).toBe(16);
  });

  it('설정의 글씨 배율이 곱해지고, 0.85..1.3 을 벗어나지 않는다', () => {
    expect(rootFontPx(1280, 720, 1.3)).toBe(20.8);
    expect(rootFontPx(1280, 720, 0.85)).toBe(13.6);
    expect(rootFontPx(1280, 720, 5)).toBe(20.8);
    expect(rootFontPx(1280, 720, 0.1)).toBe(13.6);
    expect(rootFontPx(1280, 720, Number.NaN)).toBe(16);
    expect(rootFontPx(390, 844, 1.3)).toBe(20.8);
  });
});

describe('isNarrow: 한 줄로 흐르는 배치를 쓰는 화면', () => {
  it('전화기와 세워 든 판', () => {
    expect(isNarrow(390, 844)).toBe(true);
    expect(isNarrow(640, 360)).toBe(true);
    expect(isNarrow(820, 1180)).toBe(true);
    expect(isNarrow(960, 960)).toBe(true);
  });

  it('눕힌 화면은 넓게 쓴다', () => {
    expect(isNarrow(1280, 720)).toBe(false);
    expect(isNarrow(960, 600)).toBe(false);
    expect(isNarrow(1024, 1366)).toBe(false);
    expect(isNarrow(641, 600)).toBe(false);
  });

  it('스타일의 미디어 질의와 같은 조건이다', () => {
    const query = '@media (max-width: 640px), (max-width: 960px) and (orientation: portrait) {';
    for (const file of ['components.css', 'screens.css', 'pages.css']) {
      const css = readFileSync(`src/styles/${file}`, 'utf8');
      expect(css, file).toContain(query);
      // 다른 폭 조건이 섞여 들면 배치와 글자 크기가 어긋난다
      const widths = [...css.matchAll(/@media[^{]*max-width[^{]*\{/g)].map((m) => m[0]);
      expect(widths, file).toEqual([query]);
    }
  });
});

describe('deckle: 종이 가장자리', () => {
  it('같은 씨앗이면 같은 가장자리, 다른 씨앗이면 다른 가장자리', () => {
    expect(deckle(3)).toBe(deckle(3));
    expect(deckle(3)).not.toBe(deckle(4));
  });

  it('네 변을 도는 다각형이다', () => {
    const step = 12;
    const d = deckle(1, 1.6, step);
    expect(d.startsWith('polygon(')).toBe(true);
    const pts = d.slice('polygon('.length, -1).split(',');
    expect(pts.length).toBe(step * 4);
    for (const p of pts) expect(p).toMatch(/^calc\(-?[\d.]+% \+ -?[\d.]+px\) calc\(-?[\d.]+% \+ -?[\d.]+px\)$/);
  });

  it('들쭉날쭉은 정한 깊이를 넘지 않는다', () => {
    const rough = 2;
    const d = deckle(9, rough, 20);
    const px = [...d.matchAll(/\+ (-?[\d.]+)px/g)].map((m) => Math.abs(Number(m[1])));
    expect(Math.max(...px)).toBeLessThanOrEqual(rough);
    expect(Math.max(...px)).toBeGreaterThan(0);
  });
});
