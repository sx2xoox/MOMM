/**
 * 함께하기를 처음부터 끝까지 해 본다: 진짜 중계 + 진짜 화면 + 브라우저 둘.
 *
 *   node tests/e2e/coop.cjs [--port 8791] [--out <폴더>] [--seconds 75] [--dist <빌드 폴더>] [--base <주소>] [--relay <ws 주소>]
 *
 *  1. 게임을 빌드한다 (--dist 를 주면 건너뛴다). 개발 도구(window.__cheotdak: 봇 · 대신 고르기 · 상태 읽기)가 들어가야
 *     두 쪽을 봇이 놀 수 있으므로 NODE_ENV=development 로 빌드한다. 그 밖은 npm run build 와 같은 빌드다.
 *  2. server/relay.ts --static <빌드> 를 PORT=<port> 로 띄운다 (--base 를 주면 띄우지 않고 그 주소를 쓴다:
 *     wrangler dev 로 띄운 Cloudflare 판을 시험할 때. --relay 는 게임에 ?relay= 로 넘긴다).
 *  3. 크로뮴 둘(방장 · 손님)이 제목 → 시작 → 설정에서 이름 → 함께하기 장으로 간다. 방장이 방을 열고, 손님이 화면에
 *     번호 다섯 자를 적어 들어간다. 손님은 방장과 다른 밤손님을 고르고 채비를 마친다. 방장이 출발을 누른다.
 *  4. 두 쪽 모두 개발 봇(?bot · ?pilot)이 <seconds> 초 동안 논다. 손님은 일부러 늦게 골라 방장의 "기다린다"가 보이게 한다.
 *     0.25초마다 두 쪽의 상태를 읽고, 몇 번은 같은 순간에 두 화면을 찍고 두 세계의 닭 자리를 견준다.
 *  5. 방장의 탭을 3초 가린 척한다(visibilitychange). 함께하기는 재우지 않으므로 방장의 세계가 계속 흘러야 한다.
 *  6. 방장의 브라우저를 닫는다. 손님은 "방장이 나갔다" 알림 뒤 혼자 이어 가야 한다(판이 서지 않고 시간이 흐른다).
 *
 * 실패: console.error · pageerror · 고장 쪽지 · 어느 쪽이든 닭을 못 봤다 · 단계가 오르지 않았다 · 닭 자리가 크게 어긋난다
 *       · 내 탄이 내 기기에 바로 생기지 않는다 · 방장 탭이 가려지면 판이 선다 · 방장이 나간 뒤 손님 판이 멈췄다.
 * 결과: <out>/report.json, 화면은 <out>/*.png (짝 사진은 pair-<n>-host.png · pair-<n>-guest.png)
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
const PORT = Number(arg('port', process.env.PORT || 8791));
const OUT = path.resolve(arg('out', path.join(os.tmpdir(), 'cheotdak-coop')));
const SECONDS = Number(arg('seconds', 75));
const DIST = arg('dist', null);
const BASE = arg('base', null);
const RELAY = arg('relay', null);

/** 닭 자리 어긋남의 한도 (월드 단위). 손님은 방장보다 100ms 늦게 보간하므로 빠른 닭은 그만큼 뒤에 있다 */
const MAX_MEAN_GAP = 45;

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
    env: { ...process.env, NODE_ENV: 'development', VITE_CACHE_DIR: 'node_modules/.vite-e2e-coop' },
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(`빌드 실패\n${r.stdout}\n${r.stderr}`);
}

async function startRelay(dist) {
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
  try {
    process.kill(-child.pid);
  } catch {
    /* 이미 */
  }
  throw new Error(`중계가 뜨지 않았다\n${log}`);
}

/** 브라우저 하나 · 쪽 하나 (둘은 서로의 초점 · 가림에 끼어들지 않게 따로 띄운다) */
async function openSide(tag, url) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`);
  });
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

/** 두 세계의 닭 · 밤손님 · 탄 (같은 순간에 두 쪽에서 읽는다) */
function worldOf(side) {
  return side.page
    .evaluate(() => {
      const run = window.__cheotdak && window.__cheotdak.run;
      if (!run) return null;
      const w = run.world;
      return {
        tick: w.tick,
        time: run.time,
        guest: run.guest === true,
        enemies: w.enemies.filter((e) => !e.dead && !(e.spawnT > 0)).map((e) => ({ id: e.id, x: e.x, y: e.y })),
        players: w.players.map((p) => ({ slot: p.slot, local: p.local, x: p.x, y: p.y, downed: p.downed })),
        shots: w.projectiles.filter((b) => b.team === 0).map((b) => b.ownerId),
      };
    })
    .catch(() => null);
}

/** 탭을 가린 척한다(visibilitychange). 싸우는 동안 3초 가려 두고 세계의 틱이 흐르는지 본다 */
async function hideAndWatch(side) {
  const setHidden = (hidden) =>
    side.page.evaluate((h) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  for (let i = 0; i < 40; i++) {
    const st = await state(side);
    if (st && st.phase === 'combat') break;
    await sleep(250);
  }
  await setHidden(true);
  const a = await worldOf(side);
  const sa = await state(side);
  await sleep(3000);
  const b = await worldOf(side);
  const sb = await state(side);
  await setHidden(false);
  if (!a || !b || sa?.phase !== 'combat' || sb?.phase !== 'combat') {
    note(`${side.tag} 탭 가림: 싸우는 동안이 아니라 건너뛴다 (${sa?.phase} → ${sb?.phase})`);
    return;
  }
  note(`${side.tag} 탭 가림 3초: 틱 ${a.tick} → ${b.tick}`);
  if (b.tick - a.tick < 60) fail(`${side.tag} 탭이 가려지면 판이 선다 (틱 ${a.tick} → ${b.tick})`);
}

function gap(a, b) {
  const byId = new Map(b.enemies.map((e) => [e.id, e]));
  let n = 0;
  let sum = 0;
  let worst = 0;
  for (const e of a.enemies) {
    const o = byId.get(e.id);
    if (!o) continue;
    const d = Math.hypot(e.x - o.x, e.y - o.y);
    n++;
    sum += d;
    worst = Math.max(worst, d);
  }
  return { matched: n, of: a.enemies.length, mean: n > 0 ? sum / n : 0, worst };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (f.endsWith('.png')) fs.rmSync(path.join(OUT, f));
  let relay = null;
  const sides = [];
  const report = { port: PORT, seconds: SECONDS, shots: [], pairs: [], samples: {} };
  let shotN = 0;
  const shot = async (side, name) => {
    const file = path.join(OUT, `${String(++shotN).padStart(2, '0')}-${side.tag}-${name}.png`);
    await side.page.screenshot({ path: file }).catch(() => undefined);
    report.shots.push(file);
    return file;
  };

  try {
    let base = BASE;
    if (!base) {
      const dist = DIST ? path.resolve(DIST) : path.join(OUT, 'dist');
      if (!DIST) build(dist);
      relay = await startRelay(dist);
      base = `http://localhost:${PORT}`;
      note(`중계와 게임: ${base}`);
    }
    const q = new URLSearchParams({ save: 'veteran', bot: '1', pilot: '700' });
    if (RELAY) q.set('relay', RELAY);
    const url = `${base.replace(/\/$/, '')}/?${q}`;

    // ── 대기실 ──
    const host = await openSide('host', url);
    const guest = await openSide('guest', url);
    sides.push(host, guest);
    await Promise.all([toLobby(host, '부엉이네'), toLobby(guest, '삵돌이')]);
    await shot(guest, 'choose');

    await host.page.locator('.lobby__way--create button.seal').click();
    const codeEl = host.page.locator('[data-room-code]');
    await codeEl.waitFor({ timeout: 8000 });
    const code = await codeEl.getAttribute('data-room-code');
    note(`방 번호 ${code}`);

    const field = guest.page.locator('[data-lobby-code]');
    await field.click();
    await guest.page.keyboard.type(code.toLowerCase(), { delay: 40 });
    await shot(guest, 'code');
    await guest.page.getByRole('button', { name: '들어간다', exact: true }).click();
    await guest.page.locator(`[data-lobby-room="${code}"]`).waitFor({ timeout: 8000 });
    await host.page.locator('.seat[data-seat="1"]').waitFor({ timeout: 8000 });

    // 손님은 방장과 다른 밤손님을 고른다
    const hostChar = await host.page.locator('.lobby__roster .tile.is-selected').getAttribute('aria-label').catch(() => null);
    const other = guest.page.locator('.lobby__roster .tile--press:not(.is-locked):not(.is-selected)');
    if ((await other.count()) === 0) fail('손님이 고를 다른 밤손님이 없다');
    else {
      await other.first().click();
      await guest.page.waitForTimeout(300);
    }
    const guestChar = await guest.page.locator('.lobby__roster .tile.is-selected').getAttribute('aria-label').catch(() => null);
    note(`밤손님: 방장 ${hostChar} · 손님 ${guestChar}`);
    if (hostChar && hostChar === guestChar) fail('두 쪽이 같은 밤손님이다');
    await host.page.waitForTimeout(300);
    await shot(host, 'room');
    await shot(guest, 'room');

    // 채비 → 출발
    const goSeal = host.page.locator('.lobby__go button.seal');
    if (!(await goSeal.getAttribute('class')).includes('is-disabled')) fail('손님이 채비를 마치기 전에 출발이 눌린다');
    await guest.page.locator('.lobby__go button.seal').click();
    await host.page.locator('.seat[data-seat="1"][data-ready="1"]').waitFor({ timeout: 5000 });
    await host.page.waitForTimeout(400);
    await shot(host, 'ready');
    await shot(guest, 'ready');
    await goSeal.click();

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
    // 손님은 늦게 고른다: 방장 쪽에 "다른 밤손님을 기다린다"가 뜬다
    await guest.page.evaluate(() => window.__cheotdak.pilot(2600));

    // ── 함께 논다 ──
    const t0 = Date.now();
    const seen = { host: { live: 0, level: 1, phases: new Set(), shotsOwn: 0 }, guest: { live: 0, level: 1, phases: new Set(), shotsOwn: 0 } };
    let nextPair = Date.now() + 8000;
    let pairN = 0;
    let waitShot = false;
    let reviveShot = false;
    let downTried = false;
    const gaps = [];
    while (Date.now() - t0 < SECONDS * 1000) {
      const [hs, gs] = await Promise.all([state(host), state(guest)]);
      for (const [tag, st] of [
        ['host', hs],
        ['guest', gs],
      ]) {
        if (!st) continue;
        const s = seen[tag];
        s.live = Math.max(s.live, st.live);
        s.level = Math.max(s.level, st.level);
        s.phases.add(st.phase);
        if (st.crash) fail(`${tag}: 고장 쪽지 ${st.crash}`);
      }
      if (hs && gs && hs.crash && gs.crash) break;

      // 방장이 손님을 기다리는 모습
      if (!waitShot && (await host.page.locator('.cwait__who li').count()) > 0) {
        waitShot = true;
        await shot(host, 'waiting');
        await shot(guest, 'choosing');
      }
      // 부축 알림: 저절로 쓰러진 적이 없으면 45초쯤 손님을 한 번 쓰러뜨려 본다
      //  (밤손님의 몸은 저마다 제 기기가 맡는다: 손님 세계에서 쓰러뜨리면 방장 세계에도 건너간다)
      if (!reviveShot && (await host.page.locator('.crev').count()) + (await guest.page.locator('.crev').count()) > 0) {
        reviveShot = true;
        await Promise.all([shot(host, 'revive'), shot(guest, 'revive')]);
      }
      if (!reviveShot && !downTried && Date.now() - t0 > 45000 && hs && gs && hs.phase === 'combat' && gs.phase === 'combat') {
        downTried = true;
        const downed = await guest.page.evaluate(() => {
          const run = window.__cheotdak.run;
          const p = run && run.world.players.find((x) => x.local && x.alive && !x.downed);
          if (!p) return false;
          p.hp = 0;
          p.downed = true;
          p.revive = 0;
          return true;
        });
        if (downed) {
          const seenOn = async (side, text) => {
            const loc = side.page.locator('.crev', { hasText: text });
            return loc.waitFor({ timeout: 3000 }).then(() => true, () => false);
          };
          const [hOk, gOk] = await Promise.all([seenOn(host, '쓰러졌다'), seenOn(guest, '동무가 곁에 서면')]);
          reviveShot = true;
          await Promise.all([shot(host, 'revive'), shot(guest, 'revive')]);
          note(`부축 알림: 방장 ${hOk ? '봤다' : '못 봤다'} · 손님 ${gOk ? '봤다' : '못 봤다'}`);
          if (!hOk) fail('방장 화면에 쓰러진 동무 알림이 뜨지 않았다');
          if (!gOk) fail('손님 화면에 쓰러졌다는 알림이 뜨지 않았다');
          // 일으켜 두고 계속 논다
          await guest.page.evaluate(() => {
            const run = window.__cheotdak.run;
            const p = run && run.world.players.find((x) => x.local && x.downed);
            if (p) {
              p.downed = false;
              p.hp = p.maxHp;
            }
          });
        }
      }

      // 같은 순간의 두 화면 · 두 세계
      if (hs && gs && hs.phase === 'combat' && gs.phase === 'combat' && hs.live > 2 && gs.live > 2 && Date.now() >= nextPair) {
        pairN++;
        const [hw, gw] = await Promise.all([worldOf(host), worldOf(guest)]);
        const files = await Promise.all([shot(host, `pair-${pairN}`), shot(guest, `pair-${pairN}`)]);
        if (hw && gw) {
          const g = gap(hw, gw);
          const hostSlot = hw.players.find((p) => p.local)?.slot ?? 0;
          const guestSlot = gw.players.find((p) => p.local)?.slot ?? 1;
          // 손님의 밤손님: 손님 기기(제 것) ↔ 방장 기기(복제본)
          const gMe = gw.players.find((p) => p.slot === guestSlot);
          const gOnHost = hw.players.find((p) => p.slot === guestSlot);
          const pairInfo = {
            n: pairN,
            files,
            ticks: [hw.tick, gw.tick],
            chickens: g,
            guestBodyGap: gMe && gOnHost ? Math.hypot(gMe.x - gOnHost.x, gMe.y - gOnHost.y) : null,
            ownShots: { host: hw.shots.filter((o) => o === hostSlot).length, guest: gw.shots.filter((o) => o === guestSlot).length },
            shotsSeenOfOther: { host: hw.shots.filter((o) => o === guestSlot).length, guest: gw.shots.filter((o) => o === hostSlot).length },
          };
          report.pairs.push(pairInfo);
          if (g.matched > 0) gaps.push(g.mean);
          seen.host.shotsOwn = Math.max(seen.host.shotsOwn, pairInfo.ownShots.host);
          seen.guest.shotsOwn = Math.max(seen.guest.shotsOwn, pairInfo.ownShots.guest);
          note(
            `짝 ${pairN}: 닭 ${g.matched}/${g.of} 맞음, 평균 어긋남 ${g.mean.toFixed(1)} (최대 ${g.worst.toFixed(1)}), 손님 몸 어긋남 ${pairInfo.guestBodyGap?.toFixed(1)}, 제 탄 방장 ${pairInfo.ownShots.host} · 손님 ${pairInfo.ownShots.guest}`,
          );
        }
        nextPair = Date.now() + 11000;
      }
      await sleep(250);
    }
    report.samples = {
      host: { ...seen.host, phases: [...seen.host.phases] },
      guest: { ...seen.guest, phases: [...seen.guest.phases] },
    };
    note(`방장: 본 닭 최대 ${seen.host.live}, 단계 ${seen.host.level}, 국면 ${[...seen.host.phases].join(',')}`);
    note(`손님: 본 닭 최대 ${seen.guest.live}, 단계 ${seen.guest.level}, 국면 ${[...seen.guest.phases].join(',')}`);
    if (seen.host.live === 0) fail('방장이 닭을 보지 못했다');
    if (seen.guest.live === 0) fail('손님이 닭을 보지 못했다');
    if (seen.host.level < 2) fail('방장의 단계가 오르지 않았다');
    if (seen.guest.level < 2) fail('손님의 단계가 오르지 않았다');
    if (pairN === 0) fail('두 쪽이 함께 싸우는 순간을 찍지 못했다');
    if (gaps.length > 0) {
      const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      report.meanGap = mean;
      if (mean > MAX_MEAN_GAP) fail(`닭 자리가 두 화면에서 어긋난다: 평균 ${mean.toFixed(1)}`);
    }
    if (pairN > 0 && seen.guest.shotsOwn === 0) fail('손님의 탄이 손님 기기에 보이지 않는다');
    if (pairN > 0 && seen.host.shotsOwn === 0) fail('방장의 탄이 방장 기기에 보이지 않는다');

    // ── 방장의 탭이 가려진다: 함께하기는 재우지 않는다(방장이 서면 손님의 닭도 선다) ──
    await hideAndWatch(host);

    // ── 방장이 나간다 ──
    await shot(host, 'before-leave');
    const before = await worldOf(guest);
    for (const e of host.errors.splice(0)) fail(`host console: ${e}`);
    await host.browser.close();
    sides.shift();
    const toastSeen = await guest.page
      .locator('.toast__text', { hasText: '방장이 나갔다' })
      .waitFor({ timeout: 10000 })
      .then(() => true)
      .catch(() => false);
    if (!toastSeen) fail('방장이 나간 뒤 손님에게 알림이 뜨지 않았다');
    await guest.page.waitForTimeout(400);
    await shot(guest, 'host-left');
    // 혼자 이어 가는지: 판이 손님 판이 아니게 되고, 시간이 흐른다
    await guest.page.waitForTimeout(8000);
    const after = await worldOf(guest);
    const gst = await state(guest);
    await shot(guest, 'solo');
    report.afterLeave = { before: before && { time: before.time, guest: before.guest }, after: after && { time: after.time, guest: after.guest, players: after.players.length }, state: gst };
    if (!after) fail('방장이 나간 뒤 손님 판이 없다');
    else {
      if (after.guest) fail('방장이 나간 뒤에도 손님 판이 방장을 기다린다');
      if (after.players.length !== 1) fail(`혼자 이어 가는 판에 밤손님이 ${after.players.length}`);
      if (gst && gst.crash) fail(`손님: 고장 쪽지 ${gst.crash}`);
      if (gst && gst.screen !== 'run') fail(`손님이 판 밖으로 나갔다 (${gst.screen})`);
      note(`방장이 나간 뒤 손님: ${gst?.phase}, 판 시간 ${before?.time?.toFixed(1)} → ${after.time.toFixed(1)}`);
    }
    // 8초 더 지켜본다: 시간이 흐르는가 (고르기에서는 pilot 이 넘긴다)
    await guest.page.waitForTimeout(6000);
    const later = await worldOf(guest);
    if (after && later && later.time <= after.time && later.tick <= after.tick) fail('혼자 이어 가는 판이 서 있다');
  } catch (err) {
    fail(`멈췄다: ${err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : err}`);
    for (const s of sides) await shot(s, 'error').catch(() => undefined);
  } finally {
    for (const s of [...sides]) {
      for (const e of s.errors) fail(`${s.tag} console: ${e}`);
      await s.browser.close().catch(() => undefined);
    }
    if (relay) {
      try {
        process.kill(-relay.child.pid);
      } catch {
        /* 이미 */
      }
    }
  }
  report.problems = problems;
  report.notes = notes;
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(problems.length === 0 ? `통과 (${OUT})` : `실패 ${problems.length} (${OUT}/report.json)`);
  process.exit(problems.length === 0 ? 0 : 1);
})();
