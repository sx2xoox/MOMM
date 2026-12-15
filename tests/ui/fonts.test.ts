import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FACES } from '../../tools/fonts/subset.mjs';
import { FONT } from '@/ui/fonts';

const OUT = 'public/fonts';
const manifest = JSON.parse(readFileSync(path.join(OUT, 'manifest.json'), 'utf8')) as {
  chars: string;
  count: number;
  faces: Array<{ file: string; family: string; weight: number; glyphs: number; bytes: number; missing: string }>;
};

describe('글꼴 파일', () => {
  it('글꼴마다 woff2 파일이 있다', () => {
    for (const face of FACES) {
      const file = path.join(OUT, face.out);
      expect(existsSync(file), face.out).toBe(true);
      const bytes = readFileSync(file);
      expect(bytes.subarray(0, 4).toString('latin1'), face.out).toBe('wOF2');
      // 쓰는 글자만 담은 부분집합: 통째로 든 글꼴(수 MB)이 들어오면 안 된다
      expect(bytes.length, face.out).toBeGreaterThan(8 * 1024);
      expect(bytes.length, face.out).toBeLessThan(400 * 1024);
    }
  });

  it('@font-face 가 파일마다 하나씩 있고, 제목 글꼴은 block 으로 뜬다', () => {
    const css = readFileSync('src/styles/fonts.css', 'utf8');
    const blocks = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]!);
    expect(blocks.length).toBe(FACES.length);
    for (const face of FACES) {
      const block = blocks.find((b) => b.includes(`/fonts/${face.out}`));
      expect(block, face.out).toBeTruthy();
      expect(block).toContain(`font-family: '${face.family}'`);
      expect(block).toContain(`font-weight: ${face.weight}`);
      expect(block).toContain(`font-display: ${face.family.endsWith('Display') ? 'block' : 'swap'}`);
    }
  });

  it('글꼴 스택은 우리 이름으로 시작하고 기기 글꼴로 끝난다', () => {
    const families = new Set(FACES.map((f) => f.family));
    for (const [role, stack] of Object.entries(FONT)) {
      const first = /^'([^']+)'/.exec(stack)?.[1];
      expect(families.has(first ?? ''), role).toBe(true);
      expect(stack, role).toMatch(/, (serif|sans-serif)$/);
    }
    expect(FONT.display).toContain('Cheotdak Display');
    expect(FONT.read).toContain('Cheotdak Read');
    expect(FONT.ui).toContain('Cheotdak UI');
    expect(FONT.num).toBe(FONT.ui);
  });

  it('라이선스 글이 함께 있다', () => {
    const text = readFileSync(path.join(OUT, 'LICENSE.txt'), 'utf8');
    expect(text).toContain('SIL Open Font License');
    for (const face of FACES) expect(text, face.out).toContain(face.out);
  });

  it('목록(manifest)이 파일과 맞는다', () => {
    expect([...manifest.chars].length).toBe(manifest.count);
    for (const face of FACES) {
      const row = manifest.faces.find((r) => r.file === face.out);
      expect(row, face.out).toBeTruthy();
      expect(row!.bytes).toBe(statSync(path.join(OUT, face.out)).size);
      // 한글이 빠진 글꼴은 없다
      expect([...row!.missing].filter((c) => /[가-힣]/.test(c)), face.out).toEqual([]);
    }
  });
});

describe('글꼴에 담긴 글자', () => {
  function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      const p = path.join(dir, name);
      if (statSync(p).isDirectory()) walk(p, out);
      else if (/\.tsx?$/.test(name)) out.push(p);
    }
    return out;
  }

  /**
   * 콘텐츠나 화면 글을 더하고 `npm run fonts` 를 돌리지 않으면, 새로 쓴 글자만 기기 글꼴로 보인다.
   * 주석에만 있는 글자는 화면에 나오지 않으므로 따지지 않는다.
   */
  it('소스에 쓰인 글자가 전부 담겨 있다 — 떨어지면 `npm run fonts` 를 다시 돌린다', () => {
    const have = new Set(manifest.chars);
    const lacking = new Map<string, string>();
    for (const file of [...walk('src'), 'index.html']) {
      const text = readFileSync(file, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/[^\n]*/g, '')
        .replace(/<!--[\s\S]*?-->/g, '');
      for (const ch of text) {
        const cp = ch.codePointAt(0)!;
        if (cp < 0x20 || cp === 0x7f || cp === 0xfeff) continue;
        if (!have.has(ch) && !lacking.has(ch)) lacking.set(ch, file);
      }
    }
    const list = [...lacking].map(([ch, file]) => `${ch} (${file})`);
    expect(list, '글꼴에 없는 글자가 있다. `npm run fonts` 를 돌리고 public/fonts 를 함께 올린다').toEqual([]);
  });
});
