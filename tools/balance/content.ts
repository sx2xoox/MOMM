/**
 * 콘텐츠 등록. 게임과 시험은 src/content/index.ts 의 import.meta.glob 으로 읽지만, 저울(tsx 로 돈다)에는 그것이 없다.
 * 같은 규칙(밑줄로 시작하는 파일·폴더는 빼고, index.ts 도 뺀다)으로 폴더를 걸어 같은 차례(이름 순)로 읽는다.
 * vitest 안에서 불러도 된다: 이미 읽힌 모듈은 다시 돌지 않는다.
 */
import { readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Weapons } from '@/sim/registry';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../src/content');

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('_')) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (name.endsWith('.ts') && path !== join(ROOT, 'index.ts')) out.push(path);
  }
}

let loaded: Promise<void> | null = null;

/** 콘텐츠를 한 번만 읽는다. 이미 등록돼 있으면(vitest 에서 '@/content' 를 먼저 읽었으면) 아무것도 하지 않는다 */
export function loadContent(): Promise<void> {
  if (loaded !== null) return loaded;
  loaded = (async () => {
    if (Weapons.ids().length > 0) return;
    const files: string[] = [];
    walk(ROOT, files);
    files.sort();
    for (const f of files) await import(f);
  })();
  return loaded;
}
