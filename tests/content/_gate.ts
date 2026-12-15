/**
 * 문지기(src/content/_lib/gate.ts)에 넘길 바깥 이름들. 그림 · 소리 · 글꼴은 콘텐츠가 import 하지 못하니 시험이 모아 준다.
 *   import { gateEnv, contentSources } from './_gate';
 *   const report = checkContent(registeredContent(), gateEnv({ sources: contentSources() }));
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { soundNames } from '@/audio/registry';
import '@/audio/sounds';
import { hasFx } from '@/render/fx/index';
import { icons } from '@/render/icons';
import type { GateEnv, RigFolder } from '@/content/_lib/gate';

/** 폴더 안 리그 파일 이름 (_ 로 시작하는 도우미 파일은 리그가 아니다). 불러오지 않고 이름만 읽는다 */
const RIG_FILES: Record<RigFolder, Record<string, unknown>> = {
  creatures: import.meta.glob('/src/render/rigs/creatures/*.ts'),
  weapons: import.meta.glob('/src/render/rigs/weapons/*.ts'),
  props: import.meta.glob('/src/render/rigs/props/*.ts'),
  allies: import.meta.glob('/src/render/rigs/allies/*.ts'),
  bosses: import.meta.glob('/src/render/rigs/bosses/*.ts'),
};

export function rigNames(folder: RigFolder): Set<string> {
  const out = new Set<string>();
  for (const path of Object.keys(RIG_FILES[folder])) {
    const name = path.slice(path.lastIndexOf('/') + 1).replace(/\.ts$/, '');
    if (!name.startsWith('_')) out.add(name);
  }
  return out;
}

interface Manifest {
  chars: string;
  faces: Array<{ file: string; family: string; missing: string }>;
}

/** 표제 글꼴(Display)이 담은 글자인가: 부분집합의 글자 목록에 있고, 그 글꼴이 빠뜨린 글자가 아니다 */
export function displayGlyph(): (ch: string) => boolean {
  const path = fileURLToPath(new URL('../../public/fonts/manifest.json', import.meta.url));
  const m = JSON.parse(readFileSync(path, 'utf8')) as Manifest;
  const chars = new Set([...m.chars]);
  const display = m.faces.find((f) => f.family.endsWith('Display'));
  const missing = new Set([...(display?.missing ?? '')]);
  return (ch) => chars.has(ch) && !missing.has(ch);
}

/** src/content 의 소스 글자 (경로 → 내용) */
export function contentSources(): Record<string, string> {
  return import.meta.glob('/src/content/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
}

const SOUNDS = new Set(soundNames());

/** 게임 그대로의 환경. over 로 칸을 바꾸거나 끈다(undefined 를 넣으면 그 검사를 건너뛴다) */
export function gateEnv(over: Partial<GateEnv> = {}): GateEnv {
  return {
    motif: (name) => icons.has(name),
    sound: (name) => SOUNDS.has(name),
    fx: (kind) => hasFx(kind),
    rigs: {
      creatures: rigNames('creatures'),
      weapons: rigNames('weapons'),
      props: rigNames('props'),
      allies: rigNames('allies'),
      bosses: rigNames('bosses'),
    },
    displayGlyph: displayGlyph(),
    ...over,
  };
}
