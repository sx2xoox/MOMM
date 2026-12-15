/**
 * 한 판을 진짜 브라우저로, 진짜 덧판을 눌러 가며 민다 (개발 서버가 떠 있어야 한다).
 *
 *   node tests/e2e/smoke.cjs [주소] [갈무리 폴더] [초]
 *   기본: http://localhost:5210 · <임시 폴더>/cheotdak-smoke · 600   (SMOKE_SPEED=<n> 빨리 감기, 기본 4)
 *
 * 제목 "시작" → 굴 "출발"을 누르고, 싸움 밖의 일은 전부 덧판을 눌러서 한다(drive.cjs): 이야기(아무 키),
 * 첫 판 안내(알았다), 지도(숫자 키 · 길목 누름), 단계 올림(다시 뽑기 · 치우기 · 숫자 키 · 누름), 보상(넘긴다 → 엽전),
 * 장터(사기 · 떠난다), 사건(숫자 키 · 간다), 쉼터(쉰다/단련한다), 우두머리 쪽지(아무 키). 싸움만 봇(?bot)이 한다.
 * ?pilot 은 쓰지 않는다. ?samples 는 콘텐츠에 사건·이야기가 아직 없을 때 견본을 하나씩 들인다.
 * 길은 사건 · 장터 · 쉼터를 한 번씩 지나게 고르고, 한 경을 끝내고 그것들을 다 거쳤으면(아니면 둘째 경 끝에서) 멈춘다.
 * 그 뒤: Esc 로 멈춤 창 → 설정을 펴 보고(굴 지우기 갈래가 없어야 한다) → 밤을 접는다 → 묻는 창에서 접는다 →
 * 결과(세는 중 · 다 센 뒤) → 다시 → 새 판에 앞 판이 남지 않았나 → 첫 싸움까지 가서 봇을 끄고 체력 1로 서 있다가
 * 닭에게 쓰러진다 → 결과에서 굴로 → 굴에서 다시 출발 → 또 처음부터인가 (시작 → 죽음 → 시작).
 * 처음 마주친 화면마다 한 장씩 찍는다 (번호-이름.png).
 * 끝으로 이어하기: 진짜 저장소를 쓰는 새 창에서 두 길목을 간 뒤 다시 불러와 "이어하기"로 같은 자리에 서는지,
 * 깨진 이어하기 저장은 치우고 알리는지 본다 (resume-*.png). 이 부분만 빨리 가려고 ?pilot 을 쓴다.
 * 우두머리 체력바 자리: 체력바를 떼어 내도(bossbar.ts 가 없을 때와 같다) 우두머리 싸움이 던지지 않고 이어지는지.
 * 그리고 멈춤 키: 싸움과 지도에서 Esc·P 로 멈춤이 열리고 닫히는지, 탭을 가리면 싸움이 멈추는지.
 *
 * 실패(0 이 아닌 값으로 끝남): console.error · pageerror · 고장 쪽지 · 한 경을 끝내지 못함 · 거치지 못한 덧판 ·
 * 우두머리 체력바가 붙지 않음 · 보상 넘김 엽전이 틀림 · 장터에서 사도 엽전이 그대로 · 남은 것이 있음.
 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { play, giveUp, results } = require('./drive.cjs');

const BASE = (process.argv[2] || 'http://localhost:5210').replace(/\/$/, '');
const OUT = process.argv[3] || path.join(os.tmpdir(), 'cheotdak-smoke');
const SECONDS = Number(process.argv[4]) || 600;
const SPEED = Number(process.env.SMOKE_SPEED) || 4;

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

/** 새 판에 앞 판의 것이 남았는가 */
function leaks(fresh, extra) {
  const leak = [];
  if (fresh.level !== 1) leak.push(`level ${fresh.level}`);
  if (fresh.steps !== 0) leak.push(`steps ${fresh.steps}`);
  if (fresh.act !== 1) leak.push(`act ${fresh.act}`);
  if (fresh.bossIntro || fresh.crash || fresh.paused) leak.push('쪽지·멈춤');
  if (fresh.live !== 0) leak.push(`닭 ${fresh.live}`);
  if (fresh.coins > 40) leak.push(`엽전 ${fresh.coins}`);
  if (extra.offer !== null || extra.enemies !== 0) leak.push(JSON.stringify({ offer: extra.offer, enemies: extra.enemies }));
  const stale = extra.overlays.filter((c) => c === 'rres' || c === 'rpause' || c === 'tb' || c === 'rboss' || c === 'dialog');
  if (stale.length) leak.push(`덧판 ${stale.join(',')}`);
  return leak;
}

/** 진짜 저장소(새 창, 비어 있는 localStorage)로 두 길목을 가고, 다시 불러와 이어한다. 깨진 저장도 본다 */
async function resumeCheck(browser, shots) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const watch = (pg, tag) => {
    pg.on('console', (m) => {
      if (m.type() === 'error') fail(`${tag} console.error: ${m.text()}`);
    });
    pg.on('pageerror', (e) => fail(`${tag} pageerror: ${e.message}`));
  };
  watch(page, '이어하기');
  const snap = async (pg, name) => {
    const file = path.join(OUT, `${name}.png`);
    await pg.screenshot({ path: file });
    shots.push(file);
  };
  await page.goto(`${BASE}/`);
  await page.waitForFunction(() => !!window.__cheotdak, null, { timeout: 20000 });
  await page.locator('button[aria-label="시작"]').click();
  await page.locator('button.seal[aria-label="출발"]').click();
  await page.evaluate(() => {
    const d = window.__cheotdak;
    d.pilot(250);
    d.bot(1);
    d.speed(4);
  });
  const before = await waitState(page, (s) => s.phase === 'map' && s.steps >= 2 && s.saved, 150000, '이어하기: 두 길목');
  await page.evaluate(() => window.__cheotdak.pilot(0));
  if (!before) return;
  await page.reload();
  await page.waitForFunction(() => !!window.__cheotdak, null, { timeout: 20000 });
  const resume = page.locator('button[aria-label="이어하기"]');
  await resume.waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(300);
  await snap(page, 'resume-1-title');
  await resume.click();
  const after = await waitState(page, (s) => s.phase === 'map', 3000, '이어하기 → 지도');
  if (after) {
    const keys = ['act', 'steps', 'level', 'hp', 'coins', 'cards'];
    const diff = keys.filter((k) => after[k] !== before[k]).map((k) => `${k} ${before[k]} → ${after[k]}`);
    if (diff.length) fail('이어한 판이 저장한 판과 다르다', diff);
    else notes.push(`이어하기: ${before.act}경 · 길목 ${before.steps} · 단계 ${before.level} · 엽전 ${before.coins} · 패 ${before.cards} 그대로`);
    await snap(page, 'resume-2-map');
  }
  // 굴로 나가도 이어하기는 남는다
  await page.evaluate(() => window.__cheotdak.ui.toHub());
  const hub = await waitState(page, (s) => s.screen === 'hub' && s.phase === null, 2000, '이어한 판 → 굴');
  if (hub && !hub.saved) fail('굴로 나왔더니 이어하기 저장이 사라졌다');
  await ctx.close();

  // 깨진 저장: 이어하기를 누르면 치우고 알린다. 제목에 머문다
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const p2 = await ctx2.newPage();
  watch(p2, '깨진 저장');
  await p2.goto(`${BASE}/?save=fresh&run=1`);
  await p2.waitForFunction(() => !!window.__cheotdak, null, { timeout: 20000 });
  const broken = p2.locator('button[aria-label="이어하기"]');
  await broken.waitFor({ state: 'visible', timeout: 5000 });
  await broken.click();
  await p2.waitForTimeout(500);
  const st2 = await p2.evaluate(() => window.__cheotdak.state());
  const left = await p2.locator('button[aria-label="이어하기"]').count();
  const said = await p2.locator('.toast').allTextContents();
  if (st2.screen !== 'title' || st2.saved || left !== 0 || said.length === 0) fail('깨진 이어하기를 치우지 못했다', { st2, left, said });
  await snap(p2, 'resume-3-broken-save');
  await ctx2.close();
}

/**
 * 우두머리 체력바 자리: 체력바가 붙어 있으면 우두머리 싸움에 그려지고, 떼어 내도(bossbar.ts 가 없을 때와 같다)
 * 자리만 비고 아무것도 던지지 않는다.
 */
async function bossSlotCheck(browser, shots) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('console', (m) => {
    if (m.type() === 'error') fail(`체력바 자리 console.error: ${m.text()}`);
  });
  page.on('pageerror', (e) => fail(`체력바 자리 pageerror: ${e.message}`));
  await page.goto(`${BASE}/?force=boss&bot=1`);
  await page.waitForFunction(() => window.__cheotdak && window.__cheotdak.state().phase === 'combat', null, { timeout: 20000 });
  await page.waitForTimeout(1200);
  const had = await page.evaluate(() => window.__cheotdak.game.renderer.bossBar !== null);
  await page.evaluate(() => window.__cheotdak.game.renderer.setBossBar(null));
  await page.waitForTimeout(1500);
  const st = await page.evaluate(() => ({ crash: window.__cheotdak.state().crash, bar: window.__cheotdak.game.renderer.bossBar }));
  if (st.crash || st.bar !== null) fail('체력바를 떼어 낸 우두머리 싸움이 멈췄다', st);
  const file = path.join(OUT, 'bossbar-empty-slot.png');
  await page.screenshot({ path: file });
  shots.push(file);
  notes.push(`체력바 자리: 붙어 있었다 ${had} · 떼어 내도 싸움이 이어진다`);
  await page.close();
}

/** 멈춤: 싸움 중 Esc·P 로 열고 닫는다, 지도에서도 Esc 로 열고 닫는다, 탭을 가리면 싸움이 멈춘다 */
async function keysCheck(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('console', (m) => {
    if (m.type() === 'error') fail(`멈춤 키 console.error: ${m.text()}`);
  });
  page.on('pageerror', (e) => fail(`멈춤 키 pageerror: ${e.message}`));
  await page.goto(`${BASE}/?force=combat`);
  await page.waitForFunction(() => window.__cheotdak && window.__cheotdak.state().phase === 'combat', null, { timeout: 20000 });
  await page.mouse.click(640, 500);
  const paused = () => page.evaluate(() => window.__cheotdak.state().paused);
  const press = async (key, want, what) => {
    await page.keyboard.press(key);
    await page.waitForTimeout(150);
    const p = await paused();
    if (p !== want) fail(`${what}: 멈춤이 ${want} 이어야 한다`);
  };
  await press('Escape', true, '싸움 중 Esc');
  await press('Escape', false, '멈춤 중 Esc');
  await press('KeyP', true, '싸움 중 P');
  await press('KeyP', false, '멈춤 중 P');
  await page.evaluate(() => window.__cheotdak.force('map'));
  await page.waitForTimeout(150);
  await press('Escape', true, '지도에서 Esc');
  await press('Escape', false, '지도 멈춤 중 Esc');
  await page.evaluate(() => window.__cheotdak.force('combat'));
  await page.waitForTimeout(150);
  const vis = (v) =>
    page.evaluate((state) => {
      Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, v);
  await vis('hidden');
  await page.waitForTimeout(100);
  const hidden = await page.evaluate(() => ({ paused: window.__cheotdak.state().paused, loop: window.__cheotdak.game.loop.active }));
  if (!hidden.paused || hidden.loop) fail('탭을 가렸는데 싸움이 멈추지 않았다', hidden);
  await vis('visible');
  await page.waitForTimeout(100);
  const back = await page.evaluate(() => ({ paused: window.__cheotdak.state().paused, loop: window.__cheotdak.game.loop.active }));
  if (!back.paused || !back.loop) fail('탭이 돌아왔는데 루프가 깨지 않았거나 멈춤 창이 닫혔다', back);
  await page.close();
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
  let shotNo = 0;
  const shot = async (name) => {
    const file = path.join(OUT, `${String(++shotNo).padStart(2, '0')}-${name}.png`);
    await page.screenshot({ path: file });
    shots.push(file);
  };
  const note = (s) => notes.push(s);

  try {
    // 덧판을 사람처럼 눌러 민다. 싸움만 봇이 한다(?bot). ?samples: 콘텐츠에 사건·이야기가 없으면 견본을 하나씩 들인다
    await page.goto(`${BASE}/?save=fresh&bot=1&speed=${SPEED}&samples=1`);
    await page.waitForFunction(() => !!window.__cheotdak, null, { timeout: 20000 });
    const start = page.locator('button[aria-label="시작"]');
    await start.waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(600);
    await shot('title');

    await start.click();
    const go = page.locator('button.seal[aria-label="출발"]');
    await go.waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(500);
    await shot('den');

    const t0 = Date.now();
    await go.click();
    let st = await waitState(page, (s) => s.phase === 'map' || s.phase === 'story', 5000, '출발 → 지도');
    if (!st) throw new Error('판이 열리지 않았다');
    const toMap = Date.now() - t0;

    // 첫 길목을 눌러 첫 싸움의 첫 그림이 나올 때까지 (페이지 안에서 잰다: 길목을 누른 때부터)
    const timing = page.evaluate(
      () =>
        new Promise((resolve) => {
          const d = window.__cheotdak;
          let t = -1;
          document.addEventListener('pointerdown', (ev) => {
            if (t < 0 && ev.target instanceof Element && ev.target.closest('button.rnode')) t = performance.now();
          }, true);
          document.addEventListener('keydown', (ev) => {
            if (t < 0 && d.state().phase === 'map' && /^Digit[1-9]$/.test(ev.code)) t = performance.now();
          }, true);
          const t0 = performance.now();
          const wait = () => {
            const s = d.state();
            if (t >= 0 && s.phase === 'combat' && d.run.world.time > 0) resolve(Math.round(performance.now() - t));
            else if (performance.now() - t0 > 30000) resolve(-1);
            else requestAnimationFrame(wait);
          };
          requestAnimationFrame(wait);
        }),
    );

    // 한 경을 끝까지 (사건 · 장터 · 쉼터를 한 번씩 거치게 길을 고른다). 다 거쳤거나 둘째 경도 끝나면 멈춘다
    const run = { seen: new Set(), counts: {}, actsDone: 0, lastAct: 1, bossBar: null, skipChecked: false, rerolled: false, banished: false, mapKeys: false };
    const end = await play(page, {
      seconds: SECONDS,
      ctx: run,
      shot,
      note,
      fail,
      stop: (c) => (c.actsDone >= 1 && c.counts.shop && c.counts.event && c.counts.rest) || c.actsDone >= 2,
    });
    const toFight = await timing;
    notes.push(`출발 → 지도/이야기 ${toMap}ms (클릭·화면 바뀜 포함) · 길목 누름 → 싸움 첫 그림 ${toFight}ms`);
    if (toFight < 0) fail('첫 길목 → 싸움: 첫 그림이 나오지 않았다');
    else if (toFight > 2000) fail('길목 → 첫 싸움이 2초를 넘는다', { toFight });

    st = await state(page);
    notes.push(`덧판으로 민 판: ${end} · ${st.act}경 · 길목 ${st.steps} · 단계 ${st.level} · 누른 것 ${JSON.stringify(run.counts)}`);
    if (run.actsDone < 1) fail('한 경을 끝까지 가지 못했다', { end, act: st.act, steps: st.steps });
    for (const k of ['story', 'guide', 'map', 'levelup', 'reward', 'shop', 'event', 'rest', 'bossintro', 'bossfight']) {
      if (!run.seen.has(k)) fail(`덧판 "${k}" 을 거치지 않았다`);
    }
    if (run.bossBar === false) fail('우두머리 싸움에 체력바가 붙지 않았다');
    else if (run.bossBar === true) notes.push('우두머리 체력바가 붙었다');

    // 끝: 죽지 않았으면 멈춤 창에서 밤을 접는다 (키로 열고, 설정을 한 번 펴 보고, 묻는 창에서 접는다)
    if (end !== 'results') {
      if (end === 'crash') throw new Error('고장');
      await giveUp(page, { shot, fail }, 'pause');
    } else {
      notes.push('밤손님이 쓰러져 판이 끝났다');
    }
    st = await waitState(page, (s) => s.results !== null, 5000, '결과');
    if (st && st.story) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }
    await results(page, { shot }, 'again', 'results');

    // 다시: 새 판에 앞 판의 것이 남지 않는다
    const fresh = await waitState(page, (s) => (s.phase === 'map' || s.phase === 'story') && s.results === null, 4000, '다시');
    if (fresh) {
      const leak = leaks(fresh, await page.evaluate(() => {
        const d = window.__cheotdak;
        return { offer: d.state().offer, enemies: d.run.world.enemies.length, guide: d.state().guide, overlays: [...document.querySelectorAll('.run-layer > *')].map((e) => e.className.split(' ')[0]) };
      }));
      if (leak.length) fail('다시 한 판에 앞 판이 남았다', leak);
      await shot('again-map');
    }

    // 두 번째 판: 첫 싸움까지 덧판으로 가서, 봇을 끄고 체력을 1로 깎아 닭에게 쓰러진다 → 결과에서 "굴로"
    await play(page, { seconds: 40, shot: async () => undefined, note, fail, stop: (c, s) => s && s.phase === 'combat' && s.live > 0 });
    await page.evaluate(() => window.__cheotdak.bot(null));
    let dead = null;
    for (let i = 0; i < 300 && !dead; i++) {
      dead = await page.evaluate(() => {
        const d = window.__cheotdak;
        const st = d.state();
        if (st.results !== null) return st;
        const p = d.run && d.run.world.players[0];
        if (p && p.alive && !p.downed && p.hp > 1) p.hp = 1;
        return null;
      });
      if (!dead) await page.waitForTimeout(100);
    }
    if (!dead) {
      fail('30초 동안 서 있어도 쓰러지지 않았다');
      await giveUp(page, { fail });
      await waitState(page, (s) => s.results !== null, 5000, '두 번째 결과');
    } else {
      if (dead.results !== 'lost') fail('쓰러졌는데 결과가 "날이 밝았다"가 아니다', dead.results);
      if (dead.story) {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
      }
      await page.locator('.rres').waitFor({ state: 'visible', timeout: 5000 });
      await page.waitForTimeout(300);
      const head = (await page.locator('.rres').innerText()).split('\n').filter(Boolean).slice(0, 3).join(' / ');
      notes.push(`쓰러졌다: 결과 ${dead.results} · ${head}`);
      await shot('results-dead');
    }
    await results(page, {}, 'home', null);
    const hub = await page.evaluate(() => ({
      screen: window.__cheotdak.state().screen,
      session: window.__cheotdak.session !== null,
      canvas: getComputedStyle(document.querySelector('.stage__canvas')).visibility,
      phase: window.__cheotdak.state().phase,
      overlays: document.querySelectorAll('.run-layer').length,
    }));
    if (hub.screen !== 'hub' || hub.session || hub.canvas !== 'hidden' || hub.phase !== null) fail('굴로 돌아가지 못했다', hub);
    await shot('den-after');

    // 굴에서 다시 출발: 세 번째 판도 처음부터
    await page.locator('button.seal[aria-label="출발"]').click();
    const third = await waitState(page, (s) => s.phase === 'map' && s.results === null, 4000, '굴 → 다시 출발');
    if (third) {
      const leak = leaks(third, await page.evaluate(() => {
        const d = window.__cheotdak;
        return { offer: d.state().offer, enemies: d.run.world.enemies.length, guide: d.state().guide, overlays: [] };
      }));
      if (leak.length) fail('굴에서 다시 연 판에 앞 판이 남았다', leak);
    }
    await call(page, 'toHub');
    await page.waitForTimeout(300);
  } catch (err) {
    fail(`멈춤: ${err && err.message}`);
    try {
      await shot('error');
    } catch {
      /* 찍지 못해도 보고는 한다 */
    }
  }

  // ── 이어하기 · 멈춤 키 ────────────────────────────────────────────────────
  try {
    await resumeCheck(browser, shots);
  } catch (err) {
    fail(`이어하기 멈춤: ${err && err.message}`);
  }
  try {
    await bossSlotCheck(browser, shots);
  } catch (err) {
    fail(`체력바 자리 멈춤: ${err && err.message}`);
  }
  try {
    await keysCheck(browser);
  } catch (err) {
    fail(`멈춤 키 멈춤: ${err && err.message}`);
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
