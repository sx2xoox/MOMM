/**
 * 빌드한 dist/ 를 한 판 해 본다 (npx vite preview 가 떠 있어야 한다). 개발 도구가 없으니 DOM 과 키·마우스만 쓴다.
 *
 *   node tests/e2e/build.cjs [주소] [갈무리 폴더] [초]
 *   기본: http://localhost:5210 · <임시 폴더>/cheotdak-build · 150
 *
 * 제목 → 시작 → 굴 → 출발 → 지도 → 싸움(WASD 를 돌려 누르고 마우스를 쥔 채 둘레를 쓴다) → 단계 올림 · 보상 ·
 * 장터 · 쉼터를 누름으로 → 시간이 다 되면 Esc 로 멈춤 창을 열고 밤을 접는다 → 결과 → 다시 → 지도 →
 * 다시 접고 → 결과 → 굴로 → 굴.
 * 실패: console.error · pageerror · 고장 쪽지 · 결과에 닿지 못함 · 굴로 돌아가지 못함 · 404 (상대 경로가 아닌 자원).
 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { look, play, giveUp, results } = require('./drive.cjs');

const BASE = (process.argv[2] || 'http://localhost:5210').replace(/\/$/, '');
const OUT = process.argv[3] || path.join(os.tmpdir(), 'cheotdak-build');
const SECONDS = Number(process.argv[4]) || 150;

const problems = [];
const notes = [];
const fail = (what, extra) => problems.push(extra === undefined ? what : `${what} ${JSON.stringify(extra)}`);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') fail(`console.error: ${m.text()}`);
  });
  page.on('pageerror', (e) => fail(`pageerror: ${e.message}`));
  page.on('response', (r) => {
    if (r.status() >= 400) fail(`HTTP ${r.status()} ${r.url()}`);
  });
  const shots = [];
  let n = 0;
  const shot = async (name) => {
    const file = path.join(OUT, `${String(++n).padStart(2, '0')}-${name}.png`);
    await page.screenshot({ path: file });
    shots.push(file);
  };
  const note = (s) => notes.push(s);

  try {
    await page.goto(`${BASE}/`);
    const start = page.locator('button[aria-label="시작"]');
    await start.waitFor({ state: 'visible', timeout: 20000 });
    const dev = await page.evaluate(() => !!window.__cheotdak);
    if (dev) fail('빌드에 개발 도구(window.__cheotdak)가 들어 있다');
    await page.waitForTimeout(500);
    await shot('title');
    await start.click();
    const go = page.locator('button.seal[aria-label="출발"]');
    await go.waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(400);
    await shot('den');
    const t0 = Date.now();
    await go.click();
    for (let i = 0; i < 100; i++) {
      const v = await look(page);
      if (v.what === 'map' || v.what === 'story') break;
      await page.waitForTimeout(50);
    }
    note(`출발 → 지도 ${Date.now() - t0}ms`);

    const run = { seen: new Set(), counts: {}, actsDone: 0, lastAct: 1, bossBar: null, skipChecked: true, rerolled: false, banished: false, mapKeys: false };
    const end = await play(page, { seconds: SECONDS, ctx: run, shot, note, fail });
    note(`판: ${end} · 누른 것 ${JSON.stringify(run.counts)} · 본 것 ${[...run.seen].join(',')}`);
    if (!run.seen.has('map') || !run.seen.has('fight')) fail('지도·싸움까지 가지 못했다', [...run.seen]);
    if (end === 'crash') throw new Error('고장');
    if (end !== 'results') {
      if (!(await giveUp(page, { shot, fail }, 'pause'))) throw new Error('멈춤 창을 열지 못했다');
    } else note('밤손님이 쓰러져 판이 끝났다');
    await results(page, { shot }, 'again', 'results');

    // 다시 → 새 판의 지도 → 접고 → 결과 → 굴로
    let v = await look(page);
    for (let i = 0; i < 60 && v.what !== 'map'; i++) {
      await page.waitForTimeout(100);
      v = await look(page);
    }
    if (v.what !== 'map') fail('다시 한 뒤 지도가 뜨지 않았다', v);
    else {
      const purse = await page.locator('.rmap__purse').innerText();
      if (!/지나온 길목 0|길목 0/.test(purse) && /지나온 길목 [1-9]/.test(purse)) fail('다시 한 판의 지도에 앞 판이 남았다', purse);
      await shot('again-map');
    }
    await giveUp(page, { fail });
    await results(page, {}, 'home', null);
    await page.waitForTimeout(400);
    v = await look(page);
    const canvas = await page.evaluate(() => getComputedStyle(document.querySelector('.stage__canvas')).visibility);
    if (v.what !== 'den' || canvas !== 'hidden') fail('굴로 돌아가지 못했다', { v, canvas });
    await shot('den-after');
  } catch (err) {
    fail(`멈춤: ${err && err.message}`);
    await shot('error').catch(() => undefined);
  }
  await browser.close();
  for (const s of notes) console.log('  ', s);
  console.log('갈무리:');
  for (const s of shots) console.log('  ', s);
  if (problems.length) {
    console.log(`틀림 ${problems.length}:`);
    for (const p of problems) console.log('  ', p);
    process.exit(1);
  }
  console.log('통과');
})();
