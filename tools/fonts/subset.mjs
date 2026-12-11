/**
 * 글꼴 부분집합 만들기 — `npm run fonts`
 *
 * src 아래 .ts/.tsx 와 index.html 에 실제로 쓰인 글자만 골라 public/fonts/ 에 woff2 로 담는다.
 * 콘텐츠(이름·설명·이야기)를 더한 뒤에는 한 번 다시 돌린다. 같은 입력이면 같은 파일이 나온다.
 * 글꼴에 없는 글자(한자 등)는 건너뛰고 목록으로 알려 준다 — 화면에서는 글꼴 스택의 다음 글꼴로 보인다.
 *
 * 우두머리 인장(BossDef.bar.seal, 체력바의 빈 생김새 bossSlot.ts 도)은 한글 한 음절(가~힣)이고 표제 글꼴(Hahmlet)에 있어야 한다.
 * 받아 둔 글꼴 어디에도 한자가 없어서 한자 인장은 컴퓨터마다 다른 꼴로 찍힌다. 그래서 체력바는 한글 한 음절이 아닌 인장에는
 * 어디서나 닭발을 새긴다. 어긋난 인장은 여기서 경고로 알려 준다.
 */
import { createRequire } from 'node:module';
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCodepoints } from './cmap.mjs';

const require = createRequire(import.meta.url);
const subsetFont = require('subset-font');
const fontverter = require('fontverter');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'public/fonts');

/** 화면에서 쓰는 글꼴. family 는 src/styles/fonts.css 의 @font-face 이름과 맞춘다. */
export const FACES = [
  { out: 'display-900.woff2', family: 'Cheotdak Display', weight: 900, pkg: '@fontsource/hahmlet', src: 'files/hahmlet-korean-900-normal.woff2', name: 'Hahmlet Black' },
  { out: 'read-400.woff2', family: 'Cheotdak Read', weight: 400, pkg: '@fontsource/gowun-batang', src: 'files/gowun-batang-korean-400-normal.woff2', name: 'Gowun Batang Regular' },
  { out: 'read-700.woff2', family: 'Cheotdak Read', weight: 700, pkg: '@fontsource/gowun-batang', src: 'files/gowun-batang-korean-700-normal.woff2', name: 'Gowun Batang Bold' },
  { out: 'ui-400.woff2', family: 'Cheotdak UI', weight: 400, pkg: '@fontsource/ibm-plex-sans-kr', src: 'files/ibm-plex-sans-kr-korean-400-normal.woff2', name: 'IBM Plex Sans KR Regular' },
  { out: 'ui-600.woff2', family: 'Cheotdak UI', weight: 600, pkg: '@fontsource/ibm-plex-sans-kr', src: 'files/ibm-plex-sans-kr-korean-600-normal.woff2', name: 'IBM Plex Sans KR SemiBold' },
];

/** 소스에 없어도 늘 담는 글자: ASCII, 흔한 문장 부호, 키 이름에 쓰는 화살표. */
const ALWAYS =
  Array.from({ length: 0x7f - 0x20 }, (_, i) => String.fromCharCode(0x20 + i)).join('') +
  '·ㆍ…“”‘’×÷±↑↓–—°';

async function walk(dir, out) {
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) await walk(p, out);
    else if (/\.(ts|tsx)$/.test(ent.name)) out.push(p);
  }
  return out;
}

/** 소스에 쓰인 글자 전부(정렬된 문자열). 제어 문자와 서로게이트 반쪽은 뺀다. */
export async function collectChars(root = ROOT) {
  const files = await walk(path.join(root, 'src'), []);
  files.push(path.join(root, 'index.html'));
  const set = new Set(ALWAYS);
  for (const f of files.sort()) {
    const text = await readFile(f, 'utf8');
    for (const ch of text) {
      const cp = ch.codePointAt(0);
      if (cp < 0x20 || cp === 0x7f || cp === 0xfeff) continue;
      set.add(ch);
    }
  }
  return [...set].sort((a, b) => a.codePointAt(0) - b.codePointAt(0)).join('');
}

/** 한글 한 음절인가 (가 U+AC00 ~ 힣 U+D7A3) */
export function isHangulSyllable(text) {
  const cps = [...text];
  if (cps.length !== 1) return false;
  const cp = cps[0].codePointAt(0);
  return cp >= 0xac00 && cp <= 0xd7a3;
}

/**
 * 우두머리 인장 글자를 살핀다: src/content 전부와 체력바의 빈 생김새(src/render/hud/bossSlot.ts).
 * displayHas = 표제 글꼴이 가진 코드포인트. 돌려주는 것: 어긋난 인장마다 한 줄 ("파일: '글자' — 까닭").
 */
export async function checkSeals(displayHas, root = ROOT) {
  const dir = path.join(root, 'src/content');
  const files = existsSync(dir) ? (await walk(dir, [])).sort() : [];
  const slot = path.join(root, 'src/render/hud/bossSlot.ts');
  if (existsSync(slot)) files.push(slot);
  const out = [];
  for (const f of files) {
    const text = await readFile(f, 'utf8');
    for (const m of text.matchAll(/\bseal\s*:\s*(['"`])(.*?)\1/g)) {
      const glyph = m[2];
      const rel = path.relative(root, f);
      if (!isHangulSyllable(glyph)) out.push(`${rel}: '${glyph}' — 인장은 한글 한 음절이어야 한다`);
      else if (!displayHas.has(glyph.codePointAt(0))) out.push(`${rel}: '${glyph}' — 표제 글꼴에 없는 글자다`);
    }
  }
  return out;
}

async function writeIfChanged(file, data) {
  if (existsSync(file)) {
    const prev = await readFile(file);
    if (Buffer.compare(prev, Buffer.from(data)) === 0) return false;
  }
  await writeFile(file, data);
  return true;
}

async function licenceText() {
  const seen = new Map();
  for (const f of FACES) {
    if (seen.has(f.pkg)) continue;
    const meta = JSON.parse(await readFile(path.join(ROOT, 'node_modules', f.pkg, 'metadata.json'), 'utf8'));
    if (meta.license?.type !== 'OFL-1.1') throw new Error(`${f.pkg}: OFL-1.1 이 아니다 (${meta.license?.type})`);
    seen.set(f.pkg, meta);
  }
  const first = FACES[0].pkg;
  const ofl = (await readFile(path.join(ROOT, 'node_modules', first, 'LICENSE'), 'utf8')).split('\n').slice(1).join('\n').trim();
  const lines = [
    'Fonts in this folder',
    '====================',
    '',
    'These files are subsets (only the glyphs the game uses) of the open fonts listed below.',
    'Each is licensed under the SIL Open Font License, Version 1.1. They are served under the',
    "game's own family names (Cheotdak Display / Read / UI); the original names are kept here.",
    '',
  ];
  for (const f of FACES) {
    const meta = seen.get(f.pkg);
    lines.push(`${f.out}`);
    lines.push(`  ${f.name} (${meta.family}), from ${f.pkg}`);
    lines.push(`  ${meta.license.attribution.split(/\s+\S+\.ttf:/)[0].trim()}`);
    lines.push('');
  }
  lines.push('-----------------------------------------------------------', '', ofl, '');
  return lines.join('\n');
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const chars = await collectChars();
  const report = [];
  let changed = 0;
  let displayHas = new Set();

  for (const face of FACES) {
    const original = await readFile(path.join(ROOT, 'node_modules', face.pkg, face.src));
    const sfnt = await fontverter.convert(original, 'truetype');
    const has = readCodepoints(new Uint8Array(sfnt));
    if (face === FACES[0]) displayHas = has;
    const keep = [...chars].filter((c) => has.has(c.codePointAt(0))).join('');
    const missing = [...chars].filter((c) => !has.has(c.codePointAt(0))).join('');
    const woff2 = await subsetFont(original, keep, { targetFormat: 'woff2' });
    if (await writeIfChanged(path.join(OUT, face.out), woff2)) changed++;
    report.push({ file: face.out, family: face.family, weight: face.weight, source: face.name, glyphs: [...keep].length, bytes: woff2.length, missing });
  }

  const manifest = { from: 'src/**/*.{ts,tsx} + index.html', count: [...chars].length, chars, faces: report };
  if (await writeIfChanged(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')) changed++;
  if (await writeIfChanged(path.join(OUT, 'LICENSE.txt'), await licenceText())) changed++;

  for (const r of report) {
    const miss = r.missing ? `  없는 글자: ${r.missing}` : '';
    console.log(`${r.file.padEnd(20)} ${String(r.glyphs).padStart(5)}자 ${(r.bytes / 1024).toFixed(1).padStart(7)} KB${miss}`);
  }
  console.log(changed ? `글꼴 파일 ${changed}개를 새로 썼다.` : '바뀐 것이 없다.');
  const seals = await checkSeals(displayHas);
  if (seals.length) {
    console.warn(`경고: 우두머리 인장 ${seals.length}개가 규칙(표제 글꼴에 있는 한글 한 음절)에 맞지 않는다. 체력바에는 닭발이 새겨진다 (한자는 어느 컴퓨터에서나).`);
    for (const line of seals) console.warn(`  ${line}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
