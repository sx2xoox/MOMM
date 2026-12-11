/**
 * 함께하기의 남은 고장을 진짜 중계 + 브라우저 둘로 본다 (net-fix).
 *
 *   node tests/e2e/coop-residuals.cjs [--port 8794] [--out <폴더>] [--dist <개발 빌드 폴더>]
 *
 *  1. 중계에 닿지 않는 문제 화면: 노는 이에게 보이는 글에 npm 같은 손볼 이의 말이 없고, 그 말은 더 보기(Tab) 뒤에만 있다.
 *  2. 대기실: 방장도 손님과 같은 판의 한 줄(모드 설명)을 본다 ("오늘 밤은 혼자만 간다." 가 아니다).
 *  3. 판 안: 방장의 탭이 가려지면 탭 이름이 경고로 바뀐다. 방장의 기기가 몇 초 멎으면(가려진 탭이 오래되면 이렇게 된다)
 *     손님 화면에 "방장의 소식이 끊겼다" 줄이 뜨고, 다시 오면 쪽지로 알린다. 방장이 돌아오면 방장에게 쪽지가 뜬다.
 *  4. 중계가 멎는다(SIGSTOP: 소켓은 열린 채 아무것도 오지 않는다): 두 쪽 모두 몇 초 안에 끊긴 것을 알고,
 *     손님은 "중계와 끊겼다" 쪽지(방장이 나갔다가 아니다)와 함께 혼자 이어 간다.
 *
 * 개발 도구(window.__cheotdak)가 있어야 하므로 NODE_ENV=development 빌드를 쓴다 (--dist 가 없으면 <out>/dist 에 짓는다).
 * 결과: <out>/report.json, 화면은 <out>/*.png. 이 스크립트가 띄운 중계(프로세스 무리)만 멈추고 끈다.
 */
const { chromium } = require('playwright');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : def;
};
const PORT = Number(arg('port', process.env.PORT || 8794));
const OUT = path.resolve(arg('out', path.join(os.tmpdir(), 'cheotdak-coop-residuals')));
const DIST = arg('dist', null);

const problems = [];
const notes = [];
const fail = (what) => {
  problems.push(what);
  console.log(`  [실패] ${what}`);
};
const note = (what) => {
  notes.push(what);
  console.log(`  ${what}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function build(outDir) {
  note(`빌드: ${outDir}`);
  const r = spawnSync('npx', ['vite', 'build', '--mode', 'development', '--outDir', outDir, '--emptyOutDir'], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'development', VITE_CACHE_DIR: 'node_modules/.vite-e2e-residuals' },
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(`빌드 실패\n${r.stdout}\n${r.stderr}`);
}

async function startRelay(dist) {
  // 제 프로세스 무리로 띄운다: 멈추고(SIGSTOP) 끌 때 이 무리만 건드린다
  const child = spawn('npx', ['tsx', 'server/relay.ts', '--static', dist], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  let log = '';
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));
  const until = Date.now() + 30000;
  while (Date.now() < until) {
    try {
      const res = await fetch(`http://localhost:${PORT}/health`);
      if (res.ok) return { child, log: () => log };
    } catch {
      /* 아직 */
    }
    await sleep(250);
  }
  signalRelay(child, 'SIGKILL');
  throw new Error(`중계가 뜨지 않았다\n${log}`);
}

function signalRelay(child, sig) {
  try {
    process.kill(-child.pid, sig);
  } catch {
    /* 이미 */
  }
}

async function openSide(tag, url) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto(url);
  return { tag, browser, page, errors };
}

/** 제목 → 시작 → 설정에서 이름 → 함께하기 장 */
async function toLobby(side, name) {
  const p = side.page;
  const start = p.locator('button[aria-label="시작"]');
  await start.waitFor({ state: 'visible', timeout: 60000 });
  await p.waitForTimeout(300);
  await start.click();
  await p.getByRole('tab', { name: '설정' }).click();
  await p.getByRole('tab', { name: '이름과 말' }).click();
  const input = p.locator('label.field', { has: p.locator('.field__label', { hasText: /^이름$/ }) }).locator('input');
  await input.fill(name);
  await input.press('Enter');
  await p.waitForTimeout(150);
  await p.getByRole('tab', { name: '함께하기' }).click();
  await p.locator('.lobby-page--choose').waitFor({ timeout: 5000 });
}

const state = (side) => side.page.evaluate(() => (window.__cheotdak ? window.__cheotdak.state() : null)).catch(() => null);
const runInfo = (side) =>
  side.page
    .evaluate(() => {
      const run = window.__cheotdak && window.__cheotdak.run;
      if (!run) return null;
      return { guest: run.guest === true, phase: run.phase, tick: run.world.tick, time: run.time, players: run.world.players.length };
    })
    .catch(() => null);
const setHidden = (side, hidden) =>
  side.page.evaluate((h) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
const toastSeen = (side, text, ms) =>
  side.page
    .locator('.toast__text', { hasText: text })
    .first()
    .waitFor({ timeout: ms })
    .then(() => true)
    .catch(() => false);

async function bothFighting(host, guest, ms) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const [h, g] = await Promise.all([runInfo(host), runInfo(guest)]);
    if (h && g && h.phase === 'combat' && g.phase === 'combat') return true;
    await sleep(200);
  }
  return false;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (f.endsWith('.png')) fs.rmSync(path.join(OUT, f));
  let relay = null;
  const sides = [];
  const report = { port: PORT, shots: [] };
  let shotN = 0;
  const shot = async (side, name) => {
    const file = path.join(OUT, `${String(++shotN).padStart(2, '0')}-${side.tag}-${name}.png`);
    await side.page.screenshot({ path: file }).catch(() => undefined);
    report.shots.push(file);
    return file;
  };

  try {
    const dist = DIST ? path.resolve(DIST) : path.join(OUT, 'dist');
    if (!DIST) build(dist);
    relay = await startRelay(dist);
    const base = `http://localhost:${PORT}`;
    note(`중계와 게임: ${base}`);

    // ── 1. 중계에 닿지 않는다 ──
    {
      const q = new URLSearchParams({ save: 'veteran', relay: 'ws://127.0.0.1:9/relay' });
      const lone = await openSide('lone', `${base}/?${q}`);
      sides.push(lone);
      await toLobby(lone, '외톨이');
      await lone.page.locator('.lobby__way--create button.seal').click();
      const page = lone.page.locator('[data-lobby-problem="unreachable"]');
      await page.waitFor({ timeout: 12000 });
      const shown = (await page.locator('.lobby__big, .lobby__line').allInnerTexts()).join(' / ');
      note(`문제 화면: ${shown}`);
      if (/npm|serve/.test(shown)) fail(`문제 화면에 손볼 이의 말이 보인다: ${shown}`);
      await shot(lone, 'unreachable');
      // 할 일 줄에 마우스를 올리고 더 보기(Tab)를 누른다
      const todo = page.locator('p.lobby__line').first();
      const box = await todo.boundingBox();
      if (box) {
        await lone.page.mouse.move(box.x + 4, box.y + box.height / 2);
        await lone.page.mouse.move(box.x + 12, box.y + box.height / 2, { steps: 4 });
      }
      await lone.page.locator('.tip').waitFor({ timeout: 3000 }).catch(() => undefined);
      const tipShort = await lone.page.locator('.tip').innerText().catch(() => '');
      await lone.page.keyboard.down('Tab');
      await lone.page.waitForTimeout(250);
      const detail = await lone.page.locator('.tip__detail').innerText().catch(() => '');
      await shot(lone, 'unreachable-detail');
      await lone.page.keyboard.up('Tab');
      note(`더 보기: ${detail.replace(/\n/g, ' / ') || '(없다)'}`);
      if (/npm/.test(tipShort)) fail('풍선의 짧은 글에 npm 이 보인다 (더 보기 뒤에만 둔다)');
      if (!/npm run serve/.test(detail)) fail('중계를 띄우는 법이 더 보기에 없다');
      for (const e of lone.errors) if (!/WebSocket|ERR_CONNECTION_REFUSED|127\.0\.0\.1:9/.test(e)) fail(`lone console: ${e}`);
      await lone.browser.close();
      sides.length = 0;
    }

    // ── 2. 대기실 ──
    const q = new URLSearchParams({ save: 'veteran', bot: '1', pilot: '700' });
    const url = `${base}/?${q}`;
    const host = await openSide('host', url);
    const guest = await openSide('guest', url);
    sides.push(host, guest);
    await Promise.all([toLobby(host, '부엉이네'), toLobby(guest, '삵돌이')]);
    await host.page.locator('.lobby__way--create button.seal').click();
    const codeEl = host.page.locator('[data-room-code]');
    await codeEl.waitFor({ timeout: 8000 });
    const code = await codeEl.getAttribute('data-room-code');
    note(`방 번호 ${code}`);
    await guest.page.locator('[data-lobby-code]').click();
    await guest.page.keyboard.type(code.toLowerCase(), { delay: 30 });
    await guest.page.getByRole('button', { name: '들어간다', exact: true }).click();
    await guest.page.locator(`[data-lobby-room="${code}"]`).waitFor({ timeout: 8000 });
    await host.page.locator('.seat[data-seat="1"]').waitFor({ timeout: 8000 });
    const modeLine = (side, sel) => side.page.locator(`${sel} .lobby__block`).first().locator('.lobby__line--soft').first().innerText().catch(() => '');
    const hLine = await modeLine(host, '.lobby__rules:not(.lobby__rules--read)');
    const gLine = await modeLine(guest, '.lobby__rules--read');
    note(`판의 한 줄: 방장 「${hLine}」 · 손님 「${gLine}」`);
    if (!hLine || hLine !== gLine) fail(`방장과 손님이 보는 모드 설명이 다르다 (방장 「${hLine}」, 손님 「${gLine}」)`);
    if (/혼자만 간다/.test(hLine)) fail('방장에게 아직 "오늘 밤은 혼자만 간다." 가 보인다');
    await shot(host, 'room');
    await shot(guest, 'room');

    const other = guest.page.locator('.lobby__roster .tile--press:not(.is-locked):not(.is-selected)');
    if ((await other.count()) > 0) {
      await other.first().click();
      await guest.page.waitForTimeout(300);
    }
    await guest.page.locator('.lobby__go button.seal').click();
    await host.page.locator('.seat[data-seat="1"][data-ready="1"]').waitFor({ timeout: 5000 });
    await host.page.locator('.lobby__go button.seal').click();
    const inRun = async (side) => {
      const until = Date.now() + 15000;
      while (Date.now() < until) {
        const st = await state(side);
        if (st && st.screen === 'run') return true;
        await sleep(200);
      }
      return false;
    };
    const [hRun, gRun] = await Promise.all([inRun(host), inRun(guest)]);
    if (!hRun || !gRun) throw new Error(`판이 열리지 않았다 (방장 ${hRun}, 손님 ${gRun})`);
    note('두 쪽 모두 판에 들었다');

    // ── 3. 방장의 탭이 가려지고, 방장의 기기가 멎는다 ──
    if (!(await bothFighting(host, guest, 40000))) throw new Error('두 쪽이 함께 싸우는 때가 오지 않았다');
    await sleep(1500);
    if (!(await bothFighting(host, guest, 20000))) throw new Error('두 쪽이 함께 싸우는 때가 오지 않았다');
    const titleBefore = await host.page.title();
    await setHidden(host, true);
    const titleHidden = await host.page.title();
    note(`방장 탭 이름: 「${titleBefore}」 → 가려진 동안 「${titleHidden}」`);
    if (!/창이 가려져/.test(titleHidden)) fail('방장의 탭이 가려져도 탭 이름에 경고가 없다');
    // 가려진 탭이 오래되면 브라우저가 1분에 한 번만 깨운다: 방장의 기기를 7초 멈춰 그 모습을 낸다
    const freeze = host.page.evaluate(() => {
      const end = performance.now() + 7000;
      while (performance.now() < end) {
        /* 멎었다 */
      }
    });
    const awayNote = guest.page.locator('.crev [data-host-away]');
    const awaySeen = await awayNote
      .waitFor({ timeout: 6500 })
      .then(() => true)
      .catch(() => false);
    if (awaySeen) {
      note(`손님: 「${(await awayNote.innerText()).trim()}」`);
      await shot(guest, 'host-away');
    } else fail('방장이 멎었는데 손님 화면에 알림이 뜨지 않았다');
    await freeze;
    const backSeen = await toastSeen(guest, '방장의 소식이 다시 온다', 8000);
    if (!backSeen) fail('방장이 다시 돌아도 손님에게 알림이 없다');
    const awayGone = await awayNote
      .waitFor({ state: 'detached', timeout: 4000 })
      .then(() => true)
      .catch(() => false);
    if (!awayGone) fail('방장이 돌아왔는데 손님 화면의 알림이 남아 있다');
    await shot(guest, 'host-back');
    await setHidden(host, false);
    const hostNote = await toastSeen(host, '창을 가린 동안', 4000);
    const titleAfter = await host.page.title();
    if (!hostNote) fail('방장이 돌아왔을 때 가린 동안의 쪽지가 없다');
    if (titleAfter !== titleBefore) fail(`방장의 탭 이름이 돌아오지 않았다 (「${titleAfter}」)`);
    await shot(host, 'host-returned');
    note(`방장: 돌아온 쪽지 ${hostNote ? '봤다' : '못 봤다'}, 탭 이름 「${titleAfter}」`);

    // ── 4. 중계가 멎는다 ──
    await bothFighting(host, guest, 20000);
    const before = await runInfo(guest);
    for (const s of sides) for (const e of s.errors.splice(0)) fail(`${s.tag} console: ${e}`);
    signalRelay(relay.child, 'SIGSTOP');
    const t0 = Date.now();
    note('중계를 멈췄다 (소켓은 열린 채)');
    const [gLost, hLost] = await Promise.all([toastSeen(guest, '중계와 끊겼다. 이 길목부터', 25000), toastSeen(host, '중계와 끊겼다. 혼자 마저', 25000)]);
    note(`끊긴 것을 안 때: ${((Date.now() - t0) / 1000).toFixed(1)}초 안 (손님 ${gLost ? '봤다' : '못 봤다'} · 방장 ${hLost ? '봤다' : '못 봤다'})`);
    await Promise.all([shot(guest, 'relay-lost'), shot(host, 'relay-lost')]);
    if (!gLost) fail('중계가 멎은 뒤 손님에게 중계의 쪽지가 뜨지 않았다');
    if (!hLost) fail('중계가 멎은 뒤 방장에게 쪽지가 뜨지 않았다');
    if (await guest.page.locator('.toast__text', { hasText: '방장이 나갔다' }).count()) fail('중계가 멎었는데 손님에게 "방장이 나갔다" 가 떴다');
    if (await guest.page.locator('.toast__text', { hasText: '다시 온다' }).count()) fail('중계가 멎었는데 손님에게 "방장의 소식이 다시 온다" 가 떴다');
    await sleep(4000);
    const after = await runInfo(guest);
    const gst = await state(guest);
    report.afterRelay = { before, after, state: gst };
    if (!after || after.guest) fail('중계가 멎은 뒤 손님이 혼자 이어 가지 않는다');
    else if (after.players !== 1) fail(`혼자 이어 가는 판에 밤손님이 ${after.players}`);
    if (gst && gst.crash) fail(`손님: 고장 쪽지 ${gst.crash}`);
    await sleep(4000);
    const later = await runInfo(guest);
    if (after && later && later.time <= after.time && later.tick <= after.tick) fail('혼자 이어 가는 판이 서 있다');
    note(`중계가 멎은 뒤 손님: ${later?.phase}, 판 시간 ${after?.time?.toFixed(1)} → ${later?.time?.toFixed(1)}`);
    await shot(guest, 'solo');
    signalRelay(relay.child, 'SIGCONT');
  } catch (err) {
    fail(`멈췄다: ${err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : err}`);
    for (const s of sides) await shot(s, 'error').catch(() => undefined);
  } finally {
    for (const s of [...sides]) {
      for (const e of s.errors) fail(`${s.tag} console: ${e}`);
      await s.browser.close().catch(() => undefined);
    }
    if (relay) {
      signalRelay(relay.child, 'SIGCONT');
      signalRelay(relay.child, 'SIGTERM');
    }
  }
  report.problems = problems;
  report.notes = notes;
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(problems.length === 0 ? `통과 (${OUT})` : `실패 ${problems.length} (${OUT}/report.json)`);
  process.exit(problems.length === 0 ? 0 : 1);
})();
