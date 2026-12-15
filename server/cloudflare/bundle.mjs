/**
 * 정적 파일을 Worker 코드 안에 묶어 올리는 길. `wrangler deploy` 의 정적 파일 올리기([assets])를 쓸 수 없는 곳
 * (업로드 단계의 일회용 키를 프록시가 계정 토큰으로 바꿔 끼우는 곳 따위)에서 쓴다.
 *
 *   npm run build                      # 저장소 뿌리에서
 *   node server/cloudflare/bundle.mjs  # server/cloudflare/.bundle/ 을 만든다
 *   cd server/cloudflare && npx --yes wrangler@4 deploy -c .bundle/wrangler.toml
 *
 * 같은 이름(cheotdak) · 같은 Durable Object(RelayRoom, 이주 v1)를 쓰므로 어느 길로 올려도 서로 바꿔 올릴 수 있다.
 * 묶인 파일은 dist 의 것 그대로다. 길이 없으면(확장자 없는 길) index.html 을 준다.
 * 무료 요금제의 Worker 크기 한도(압축 3 MB) 안에 든다: dist 2.6 MB, 압축하면 그 절반 아래.
 */
import { cpSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, '..', '..', 'dist');
const out = join(here, '.bundle');

const TYPES = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  woff2: 'font/woff2',
  png: 'image/png',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  webp: 'image/webp',
};

function walk(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files.push(...walk(p));
    else files.push(p);
  }
  return files;
}

let files;
try {
  files = walk(dist);
} catch {
  console.error('dist 가 없다. 저장소 뿌리에서 먼저 npm run build');
  process.exit(1);
}
if (!files.some((f) => relative(dist, f) === 'index.html')) {
  console.error('dist/index.html 이 없다. 저장소 뿌리에서 먼저 npm run build');
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'files'), { recursive: true });

const imports = [];
const table = [];
files.forEach((f, i) => {
  const path = '/' + relative(dist, f).split(sep).join('/');
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  // 확장자를 .bin 으로 바꿔 Data 규칙 하나로만 읽힌다 (.js 가 모듈로 읽히지 않게)
  cpSync(f, join(out, 'files', `${i}.bin`));
  imports.push(`import f${i} from './files/${i}.bin';`);
  table.push(`  [${JSON.stringify(path)}, f${i}, ${JSON.stringify(TYPES[ext] ?? 'application/octet-stream')}],`);
});

const entry = `// bundle.mjs 가 만든 것. 고치지 않는다
import worker, { RelayRoom } from '../worker.ts';
${imports.join('\n')}

const FILES = new Map<string, [ArrayBuffer, string]>(
  ([
${table.join('\n')}
  ] as Array<[string, ArrayBuffer, string]>).map(([p, b, t]) => [p, [b, t]]),
);

function serve(req: Request): Response {
  let path = new URL(req.url).pathname;
  if (path.endsWith('/')) path += 'index.html';
  let hit = FILES.get(path);
  // 확장자 없는 길은 index.html (한 쪽짜리 앱)
  if (!hit && !/\\.[a-z0-9]+$/i.test(path)) hit = FILES.get('/index.html');
  if (!hit) return new Response('없다', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const [body, type] = hit;
  // 이름에 해시가 붙은 것(assets/)은 오래 둔다. 나머지는 매번 묻는다
  const cache = path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
  const head = req.method === 'HEAD';
  return new Response(head ? null : body, { headers: { 'content-type': type, 'cache-control': cache } });
}

export { RelayRoom };
export default {
  fetch(req: Request, env: { ROOMS: unknown }): Promise<Response> {
    return worker.fetch(req, { ...env, ASSETS: { fetch: async (r: Request) => serve(r) } } as never);
  },
};
`;
writeFileSync(join(out, 'entry.ts'), entry);

writeFileSync(
  join(out, 'wrangler.toml'),
  `# bundle.mjs 가 만든 것. 고치지 않는다 (원본은 ../wrangler.toml)
name = "cheotdak"
main = "entry.ts"
compatibility_date = "2025-09-01"

[[rules]]
type = "Data"
globs = ["**/*.bin"]
fallthrough = false

[[durable_objects.bindings]]
name = "ROOMS"
class_name = "RelayRoom"

[[migrations]]
tag = "v1"
new_sqlite_classes = ["RelayRoom"]
`,
);
console.log(`.bundle/ 에 파일 ${files.length}개를 묶었다`);
