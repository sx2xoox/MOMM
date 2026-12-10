/**
 * 소리 검사. 검사대 페이지를 열어 실제 엔진을 OfflineAudioContext 로 굽고, 잰 값을 표로 찍는다.
 * 어긋난 것이 있으면 실패(종료 코드 1)로 끝난다.
 *
 *   VITE_CACHE_DIR=node_modules/.vite-audio npx vite --port 5205 --strictPort &
 *   node tools/audio-check/check.cjs
 *
 * 붙이는 값:
 *   --only <정규식>     이름이 맞는 소리만
 *   --seconds <초>      음악 장면을 굽는 길이 (기본 20)
 *   --quick             음악·싸움을 건너뛴다
 *   --wav <폴더>        잰 소리를 WAV 로 적는다 (저장소 밖의 폴더를 준다)
 *   --out <파일>        찍은 표를 파일에도 적는다
 *   --url <주소>        검사대 주소 (기본 http://localhost:5205/tools/audio-check/index.html)
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback;
};
const flag = (name) => argv.includes(`--${name}`);

const URL = arg('url', 'http://localhost:5205/tools/audio-check/index.html');
const ONLY = arg('only', '') ? new RegExp(arg('only', '')) : null;
const SECONDS = Number(arg('seconds', '20'));
const WAV = arg('wav', '');
const OUT = arg('out', '');
const QUICK = flag('quick');

/** 낮고 묵직해야 하는 소리. 4kHz 위에 힘이 실리면 잘못 만든 것이다 */
const THUDS = ['jg_kung', 'buk_dung', 'buk', 'tteokme', 'malttuk', 'hit_hard', 'ui_stamp', 'explode_small', 'explode', 'explode_big', 'boss_intro', 'boss_down', 'downed', 'hurt'];
/** 음량 손잡이의 기본값(으뜸·음악·효과음)과 끝까지 올린 값 */
const DEFAULTS = [0.8, 0.6, 0.8];
const FULL = [1, 1, 1];
/** 일부러 밝은 소리(불꽃·바늘·서리·폭죽) */
const BRIGHT = ['status_shock', 'solip', 'pickup_firecracker', 'status_frost'];

const lines = [];
const fails = [];
const warns = [];
const say = (s = '') => {
  lines.push(s);
  console.log(s);
};
const fail = (s) => fails.push(s);
const pad = (v, n) => String(v).padStart(n);
const f2 = (v) => v.toFixed(2);
const f1 = (v) => v.toFixed(1);
const bandText = (b) => b.map((x) => pad(Math.round(x * 100), 3)).join('');

function dump(name, base64) {
  if (!WAV || !base64) return;
  fs.mkdirSync(WAV, { recursive: true });
  fs.writeFileSync(path.join(WAV, `${name.replace(/[^a-z0-9_.-]+/gi, '_')}.wav`), Buffer.from(base64, 'base64'));
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', (e) => fail(`페이지 오류: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') fail(`콘솔 오류: ${m.text()}`);
    if (m.type() === 'warning') warns.push(`콘솔 경고: ${m.text()}`);
  });
  await page.goto(URL);
  await page.waitForFunction(() => window.audioCheck !== undefined && document.body.dataset.ready === '1', null, { timeout: 60000 });
  const wantWav = WAV !== '';

  // 1. 연출 이벤트가 빠짐없이 소리에 이어졌나
  const cover = await page.evaluate(() => window.audioCheck.coverage());
  say('■ 연출 → 소리');
  say(`  빠진 것 ${cover.missing.length} · 없는 소리를 가리키는 것 ${cover.unknown.length} · 일부러 조용한 것 ${cover.silent.length} (${cover.silent.join(' ')})`);
  for (const k of cover.missing) fail(`FX_SOUND 에 ${k} 가 없다`);
  for (const k of cover.unknown) fail(`FX_SOUND 가 없는 소리를 가리킨다: ${k}`);

  // 2. 길(누르개·끝막이)의 입출력
  const trims = await page.evaluate(() => window.audioCheck.trims());
  const transfer = await page.evaluate((v) => window.audioCheck.transfer(v), FULL);
  const transferDefault = await page.evaluate((v) => window.audioCheck.transfer(v), DEFAULTS);
  say('');
  say('■ 길의 입출력 (효과음 길에 1kHz 사인)');
  say(`  넣은 봉우리            ${transfer.map((t) => pad(f2(t.in), 7)).join('')}`);
  say(`  나온 봉우리 · 기본 음량 ${transferDefault.map((t) => pad(t.out.toFixed(3), 7)).join('')}`);
  say(`  나온 봉우리 · 끝까지    ${transfer.map((t) => pad(t.out.toFixed(3), 7)).join('')}`);
  // 누르개가 스스로 얹는 이득을 제대로 되돌렸다면, 작은 소리는 길의 기본 크기만큼만 달라진다
  const unity = transfer[0].out / transfer[0].in / trims.sfx;
  say(`  작은 소리의 이득 ÷ 길의 기본 크기(${trims.sfx.toFixed(2)}) = ${unity.toFixed(3)} (1 이어야 한다)`);
  if (unity < 0.92 || unity > 1.1) fail(`작은 소리가 길을 지나며 ${unity.toFixed(3)}배가 됐다 — 누르개 보정이 어긋났다`);
  for (const t of transfer) if (t.out >= 0.98) fail(`사인 ${t.in} 이 ${t.out.toFixed(3)} 으로 나왔다`);

  // 켜진 직후의 소리가 묻히지 않나(누르개는 켜진 직후 소리를 삼킨다 — 엔진이 그동안 건너뛰는지)
  const lateOk = await page.evaluate((v) => window.audioCheck.early('ui_ok', 0.6, v), DEFAULTS);
  say('');
  say('■ 켜진 직후의 누름 소리 (ui_ok, 기본 음량)');
  const earlyRow = [];
  for (const at of [0.005, 0.05, 0.12, 0.2, 0.3]) {
    const p = await page.evaluate(([t, v]) => window.audioCheck.early('ui_ok', t, v), [at, DEFAULTS]);
    earlyRow.push(`${at}초 ${p.toFixed(3)}`);
    if (p < lateOk * 0.6 || p > lateOk * 1.9) fail(`켜진 지 ${at}초에 낸 ui_ok 의 봉우리가 ${p.toFixed(3)} (자리 잡은 뒤 ${lateOk.toFixed(3)})`);
  }
  say(`  ${earlyRow.join(' · ')} · 자리 잡은 뒤 ${lateOk.toFixed(3)}`);

  // 3. 소리 하나씩
  const names = (await page.evaluate(() => window.audioCheck.names())).filter((n) => !ONLY || ONLY.test(n));
  say('');
  say(`■ 소리 ${names.length}개 — 구운 그대로(raw)와 엔진의 길을 지난 것(out, 기본 음량)`);
  say(`  ${'이름'.padEnd(19)} raw  out   rms    loud   dur  centr  sub low mid  hi  ch  ms`);
  let bakeMs = 0;
  for (const name of names) {
    const r = await page.evaluate(([n, w, v]) => window.audioCheck.sound(n, w, v), [name, wantWav, DEFAULTS]);
    dump(name, r.out.wav);
    bakeMs += r.ms;
    const notes = [];
    if (r.raw.peak >= 0.98) fail(`${name}: 구운 봉우리 ${f2(r.raw.peak)}`);
    if (r.out.peak >= 0.98) fail(`${name}: 나온 봉우리 ${f2(r.out.peak)}`);
    if (!(r.raw.rms > 0.003)) fail(`${name}: 들리지 않는다 (rms ${r.raw.rms.toExponential(1)})`);
    if (!(r.out.rms > 0.0015)) fail(`${name}: 길을 지나니 들리지 않는다 (rms ${r.out.rms.toExponential(1)})`);
    const full = await page.evaluate(([n, v]) => window.audioCheck.sound(n, false, v), [name, FULL]);
    if (full.out.peak >= 0.98) fail(`${name}: 음량을 끝까지 올리면 봉우리 ${f2(full.out.peak)}`);
    if (full.out.hot > 0.001) notes.push(`끝까지 올리면 끝막이 ${(full.out.hot * 100).toFixed(2)}%`);
    if (r.raw.dur < 0.01 || r.raw.dur > 9) fail(`${name}: 길이 ${f2(r.raw.dur)}초`);
    const hi = r.raw.bands[3];
    if (THUDS.includes(name)) {
      if (hi > 0.1) fail(`${name}: 묵직해야 하는데 4kHz 위가 ${Math.round(hi * 100)}%`);
      if (r.raw.bands[0] + r.raw.bands[1] < 0.5) fail(`${name}: 묵직해야 하는데 800Hz 아래가 ${Math.round((r.raw.bands[0] + r.raw.bands[1]) * 100)}%`);
    } else if (hi > 0.45 && !BRIGHT.includes(name)) {
      fail(`${name}: 4kHz 위가 ${Math.round(hi * 100)}% — 너무 날카롭다`);
    }
    if (r.raw.centroid > 6000) notes.push('밝다');
    if (r.out.hot > 0) notes.push(`끝막이 ${(r.out.hot * 100).toFixed(2)}%`);
    say(
      `  ${name.padEnd(20)}${pad(f2(r.raw.peak), 5)}${pad(f2(r.out.peak), 5)}${pad(f1(r.out.rmsDb), 6)}${pad(f1(r.raw.loud), 7)}${pad(f2(r.raw.dur), 6)}${pad(Math.round(r.raw.centroid), 7)} ${bandText(r.raw.bands)}  ${r.stereo ? 'st' : 'mo'}${pad(Math.round(r.ms), 4)}  ${notes.join(' ')}`,
    );
  }
  say(`  굽는 데 모두 ${Math.round(bakeMs)}ms`);
  if (!ONLY && names.length < 70) fail(`소리가 ${names.length}개뿐이다`);

  // 4. 한순간에 200번
  say('');
  say('■ 한순간에 hit_soft 200번 (음량 손잡이 끝까지)');
  say(`  ${'경우'.padEnd(26)} peak   rms    loud  끝막이%  부름  낸 수`);
  for (const raw of [false, true]) {
    const r = await page.evaluate(([w]) => window.audioCheck.burst('hit_soft', 200, w), [raw]);
    say(`  ${r.name.padEnd(28)}${pad(f2(r.peak), 5)}${pad(f1(r.rmsDb), 6)}${pad(f1(r.loud), 7)}${pad((r.hot * 100).toFixed(2), 8)}${pad(r.calls, 6)}${pad(r.started, 6)}`);
    if (r.peak >= 0.98) fail(`${r.name}: 봉우리 ${f2(r.peak)}`);
    if (!raw && r.hot > 0) fail(`${r.name}: 장부가 켜져 있는데 끝막이까지 갔다`);
  }

  if (!QUICK) {
    // 5. 음악 장면
    say('');
    say(`■ 음악 ${SECONDS}초씩 — 기본 음량으로 재고, 봉우리는 끝까지 올린 것(full)도 함께`);
    say(`  ${'장면'.padEnd(18)} peak full   rms    loud  onset  음 수  centr  sub low mid  hi`);
    const musicRow = async (state) => {
      const r = await page.evaluate(([s, sec, w, v]) => window.audioCheck.music(s, sec, w, v), [state, SECONDS, wantWav, DEFAULTS]);
      const full = await page.evaluate(([s, sec, v]) => window.audioCheck.music(s, sec, false, v), [state, SECONDS, FULL]);
      dump(`music_${r.name}`, r.wav);
      say(`  ${r.name.padEnd(20)}${pad(f2(r.peak), 5)}${pad(f2(full.peak), 5)}${pad(f1(r.rmsDb), 6)}${pad(f1(r.loud), 7)}${pad(r.onsets, 6)}${pad(r.notes, 7)}${pad(Math.round(r.centroid), 7)} ${bandText(r.bands)}`);
      if (r.peak >= 0.9) fail(`음악 ${r.name}: 봉우리 ${f2(r.peak)} (0.9 아래여야 한다)`);
      if (full.peak >= 0.9) fail(`음악 ${r.name}: 음량을 끝까지 올리면 봉우리 ${f2(full.peak)} (0.9 아래여야 한다)`);
      if (r.hot > 0) fail(`음악 ${r.name}: 기본 음량인데 끝막이까지 갔다`);
      return r;
    };
    const louderAndDenser = (lo, hi) => {
      if (!(hi.rmsDb > lo.rmsDb)) fail(`${hi.name} 가 ${lo.name} 보다 크지 않다 (${f1(hi.rmsDb)} / ${f1(lo.rmsDb)} dB)`);
      if (!(hi.onsets > lo.onsets)) fail(`${hi.name} 가 ${lo.name} 보다 빽빽하지 않다 (onset ${hi.onsets} / ${lo.onsets})`);
      if (!(hi.notes > lo.notes)) fail(`${hi.name} 가 ${lo.name} 보다 음이 많지 않다 (${hi.notes} / ${lo.notes})`);
    };
    for (const scene of ['title', 'hub', 'map', 'win', 'dawn']) {
      const r = await musicRow({ scene });
      if (!(r.rms > 0.002)) fail(`음악 ${scene}: 들리지 않는다`);
    }
    const silence = await page.evaluate(([sec, v]) => window.audioCheck.music({ scene: 'silence' }, sec, false, v), [4, FULL]);
    say(`  ${'silence'.padEnd(20)}${pad(f2(silence.peak), 5)}`);
    if (silence.peak > 1e-4) fail('silence 장면에서 소리가 난다');
    for (let jangdan = 0; jangdan < 5; jangdan++) {
      const lo = await musicRow({ scene: 'combat', jangdan, intensity: 0 });
      const mid = await musicRow({ scene: 'combat', jangdan, intensity: 0.5 });
      const hi = await musicRow({ scene: 'combat', jangdan, intensity: 1 });
      louderAndDenser(lo, hi);
      if (!(mid.notes > lo.notes && hi.notes > mid.notes)) fail(`combat j${jangdan}: 거셈에 따라 음이 늘지 않는다 (${lo.notes}/${mid.notes}/${hi.notes})`);
    }
    for (let theme = 0; theme < 4; theme++) {
      const lo = await musicRow({ scene: 'boss', theme, intensity: 0 });
      const hi = await musicRow({ scene: 'boss', theme, intensity: 1 });
      louderAndDenser(lo, hi);
    }

    // 6. 다 섞인 싸움
    say('');
    say('■ 꾸민 싸움 6초 (닭 200마리쯤의 연출 이벤트 + 음악)');
    say(`  ${'경우'.padEnd(44)} peak   rms    loud  끝막이%   부름  낸 수`);
    const cases = [
      [null, DEFAULTS, 1],
      [{ scene: 'combat', jangdan: 1, intensity: 1 }, DEFAULTS, 1],
      [{ scene: 'boss', theme: 0, intensity: 1 }, DEFAULTS, 1],
      [{ scene: 'boss', theme: 0, intensity: 1 }, FULL, 1],
      [{ scene: 'boss', theme: 0, intensity: 1 }, FULL, 3],
    ];
    for (const [state, volumes, density] of cases) {
      const r = await page.evaluate(([s, v, d, w]) => window.audioCheck.fight(6, s, v, d, w), [state, volumes, density, wantWav]);
      dump(`fight_${r.name}`, r.wav);
      say(`  ${r.name.padEnd(46)}${pad(f2(r.peak), 5)}${pad(f1(r.rmsDb), 6)}${pad(f1(r.loud), 7)}${pad((r.hot * 100).toFixed(2), 8)}${pad(r.calls, 7)}${pad(r.started, 7)}`);
      if (r.peak >= 0.98) fail(`${r.name}: 봉우리 ${f2(r.peak)}`);
      if (density === 1 && volumes[0] < 1 && r.hot > 0.002) fail(`${r.name}: 기본 음량인데 끝막이에 ${(r.hot * 100).toFixed(2)}% 가 닿았다`);
    }
  }

  await browser.close();
  say('');
  for (const w of [...new Set(warns)]) say(`경고  ${w}`);
  for (const f of fails) say(`실패  ${f}`);
  say(fails.length === 0 ? '통과' : `실패 ${fails.length}건`);
  if (OUT) fs.writeFileSync(OUT, `${lines.join('\n')}\n`);
  process.exit(fails.length === 0 ? 0 : 1);
})().catch((err) => {
  console.error(err);
  process.exit(2);
});
