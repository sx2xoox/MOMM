/**
 * 한 판을 진짜 브라우저로 끝까지 밀어 본다 (개발 서버가 떠 있어야 한다).
 *
 *   node tests/e2e/smoke.cjs [주소] [갈무리 폴더] [초]
 *   기본: http://localhost:5210 · <임시 폴더>/cheotdak-smoke · 90
 *
 * 제목에서 "시작" → 굴의 "출발"을 사람이 하듯 누르고, 그 뒤는 ?pilot(싸움 밖 고르기)과 ?bot(싸움)이
 * 4배 빠르기로 민다. 국면마다 처음 마주칠 때 한 장씩 찍는다:
 *   01 제목 · 02 굴 · 03 첫 싸움 · 04 단계 올림 · 05 지도 · 06 장터/사건/쉼터/보상 · 07 우두머리 쪽지 ·
 *   08 우두머리 싸움 · 09 멈춤 · 10 결과
 * 정해진 시간 안에 판이 끝나지 않으면 멈춤 창에서 손을 떼 결과까지 간다.
 * 그 뒤 "다시"와 "굴로"를 눌러 앞 판의 것이 남지 않는지 본다.
 *
 * 실패(0 이 아닌 값으로 끝남): console.error · pageerror · 고장 쪽지 · 첫 싸움에 닿지 못함 · 남은 것이 있음.
 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const BASE = (process.argv[2] || 'http://localhost:5210').replace(/\/$/, '');
const OUT = process.argv[3] || path.join(os.tmpdir(), 'cheotdak-smoke');
const SECONDS = Number(process.argv[4]) || 90;
const PILOT_MS = 600;

const problems = [];
const notes = [];
function fail(what, extra) {
  problems.push(extra === undefined ? what : `${what} ${JSON.stringify(extra)}`);
}

const state = (page) => page.evaluate(() => window.__cheotdak.state());
const call = (page, fn, ...args) =>
  page.evaluate(([f, a]) => {
    const r = window.__cheotdak.ui[f](...a);
    return r === undefined ? null : r;
  }, [fn, args]);

async function waitState(page, test, ms, what) {
  const t0 = Date.now();
  for (;;) {
    const st = await state(page);
    if (test(st)) return st;
    if (Date.now() - t0 > ms) {
      fail(`${what}: ${ms}ms 안에 닿지 못했다`, st);
      return null;
    }
    await page.waitForTimeout(60);
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') fail(`console.error: ${m.text()}`);
    else if (m.type() === 'warning') notes.push(`warning: ${m.text()}`);
  });
  page.on('pageerror', (e) => fail(`pageerror: ${e.message}`));

  const shots = [];
  const shot = async (name) => {
    const file = path.join(OUT, `${name}.png`);
    await page.screenshot({ path: file });
    shots.push(file);
  };

  try {
    // ?pilot 없이 연다: 출발 → 지도 → 첫 싸움까지 걸리는 시간을 따로 재려고. 잰 뒤에 켠다
    await page.goto(`${BASE}/?save=fresh&bot=1&speed=4`);
    await page.waitForFunction(() => !!window.__cheotdak, null, { timeout: 20000 });
    const start = page.locator('button[aria-label="시작"]');
    await start.waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(600);
    await shot('01-title');

    await start.click();
    const go = page.locator('button.seal[aria-label="출발"]');
    await go.waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(500);
    await shot('02-den');

    const t0 = Date.now();
    await go.click();
    let st = await waitState(page, (s) => s.phase === 'map' || s.phase === 'story', 5000, '출발 → 지도');
    if (!st) throw new Error('판이 열리지 않았다');
    const toMap = Date.now() - t0;
    if (st.phase === 'story') {
      await call(page, 'ackStory');
      st = await waitState(page, (s) => s.phase === 'map', 3000, '이야기 → 지도');
    }
    // 첫 길목을 고르고, 싸움의 첫 그림이 나올 때까지 (페이지 안에서 잰다)
    const toFight = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const d = window.__cheotdak;
          const run = d.run;
          const t = performance.now();
          const choice = run.choices()[0];
          d.ui.pickNode(choice.id);
          const wait = () => {
            const s = d.state();
            if (s.phase === 'combat' && d.game.loop.lastSteps >= 0 && d.run.world.time > 0) resolve(Math.round(performance.now() - t));
            else if (performance.now() - t > 5000) resolve(-1);
            else requestAnimationFrame(wait);
          };
          requestAnimationFrame(wait);
        }),
    );
    if (toFight < 0) fail('첫 길목 → 싸움: 5초 안에 첫 그림이 나오지 않았다');
    notes.push(`출발 → 지도 ${toMap}ms (클릭·화면 바뀜 포함) · 길목 고름 → 싸움 첫 그림 ${toFight}ms`);
    if (toMap + Math.max(0, toFight) > 2000) fail('출발 → 첫 싸움이 2초를 넘는다', { toMap, toFight });

    await page.evaluate((ms) => window.__cheotdak.pilot(ms), PILOT_MS);
    await page.waitForTimeout(1500);
    await shot('03-first-fight');

    // 판을 민다. 국면마다 처음 한 번씩 찍는다
    const seen = new Set();
    const once = async (key, name, ready) => {
      if (seen.has(key) || !ready) return;
      seen.add(key);
      await page.waitForTimeout(120);
      await shot(name);
    };
    const until = Date.now() + SECONDS * 1000;
    let fights = 0;
    let lastPhase = 'combat';
    while (Date.now() < until) {
      st = await state(page);
      if (st.crash) {
        fail('고장 쪽지', st.crash);
        await shot('99-crash');
        break;
      }
      if (st.phase === 'combat' && lastPhase === 'map') fights++;
      lastPhase = st.phase;
      await once('levelup', '04-levelup', st.phase === 'levelup');
      await once('map', '05-map', st.phase === 'map' && fights >= 1);
      if (st.phase === 'offer' && st.offer) await once(st.offer, `06-${st.offer}`, true);
      await once('bossIntro', '07-boss-intro', st.bossIntro !== null);
      await once('boss', '08-boss', st.phase === 'combat' && st.bossIntro === null && st.node === 'boss');
      if (st.results) break;
      await page.waitForTimeout(150);
    }

    st = await state(page);
    if (!st.results && !st.crash) {
      notes.push(`${SECONDS}초 안에 판이 끝나지 않아 손을 뗀다 (${st.act}경, 길목 ${st.steps}, 단계 ${st.level})`);
      // 싸움 중이어야 멈춤 창이 뜬다
      await waitState(page, (s) => s.phase === 'combat' && !s.bossIntro, 30000, '멈춤 전 싸움');
      await call(page, 'pause');
      await page.waitForTimeout(300);
      st = await state(page);
      if (!st.paused) fail('멈춤이 서지 않았다', st);
      await shot('09-pause');
      await call(page, 'giveUp');
      st = await waitState(page, (s) => s.results !== null, 5000, '손 떼기 → 결과');
    }
    if (st && st.results) {
      await page.evaluate(() => window.__cheotdak.pilot(0));
      // 판 끝의 이야기가 있으면 먼저 넘긴다
      if (st.story) await call(page, 'ackStory');
      await page.waitForTimeout(400);
      await shot('10-results');
      notes.push(`결과: ${st.results} · ${st.act}경 · 길목 ${st.steps} · 단계 ${st.level} · 싸움 ${fights + 1}번`);

      // 다시: 새 판에 앞 판의 것이 남지 않는다
      await call(page, 'again');
      const fresh = await waitState(page, (s) => (s.phase === 'map' || s.phase === 'story') && s.results === null, 3000, '다시');
      if (fresh) {
        const leak = [];
        if (fresh.level !== 1) leak.push(`level ${fresh.level}`);
        if (fresh.steps !== 0) leak.push(`steps ${fresh.steps}`);
        if (fresh.act !== 1) leak.push(`act ${fresh.act}`);
        if (fresh.bossIntro || fresh.crash || fresh.paused) leak.push('쪽지·멈춤');
        if (fresh.live !== 0) leak.push(`닭 ${fresh.live}`);
        const extra = await page.evaluate(() => {
          const d = window.__cheotdak;
          return { offer: d.state().offer, kills: d.run.world.enemies.length, guide: d.state().guide };
        });
        if (extra.offer !== null || extra.kills !== 0) leak.push(JSON.stringify(extra));
        if (leak.length) fail('다시 한 판에 앞 판이 남았다', leak);
      }
      // 굴로: 판이 닫히고 캔버스가 숨는다
      await call(page, 'toHub');
      await page.waitForTimeout(400);
      const hub = await page.evaluate(() => ({
        screen: window.__cheotdak.state().screen,
        session: window.__cheotdak.session !== null,
        canvas: getComputedStyle(document.querySelector('.stage__canvas')).visibility,
        phase: window.__cheotdak.state().phase,
      }));
      if (hub.screen !== 'hub' || hub.session || hub.canvas !== 'hidden' || hub.phase !== null) fail('굴로 돌아가지 못했다', hub);
      await shot('11-den-after');
    }
  } catch (err) {
    fail(`멈춤: ${err && err.message}`);
    try {
      await shot('99-error');
    } catch {
      /* 찍지 못해도 보고는 한다 */
    }
  }
  await browser.close();

  for (const n of notes) console.log('  ', n);
  console.log('갈무리:');
  for (const s of shots) console.log('  ', s);
  if (problems.length) {
    console.log(`틀림 ${problems.length}:`);
    for (const p of problems) console.log('  ', p);
    process.exit(1);
  }
  console.log('통과');
})();
