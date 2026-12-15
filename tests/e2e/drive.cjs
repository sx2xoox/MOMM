/**
 * 판 안 덧판을 사람처럼 눌러 판을 민다 (smoke.cjs · build.cjs 가 함께 쓴다).
 *
 * 화면에 무엇이 떠 있는지는 DOM 으로 읽는다(빌드에는 개발 도구가 없다). 개발 서버에서는 window.__cheotdak 으로
 * 더 읽는다: 봇이 고를 자리(advise), 지도의 길목(mapInfo), 엽전·국면(state). 싸움은 개발 서버에서는 ?bot 이 하고,
 * 빌드에서는 키(WASD)를 돌려 누르고 마우스를 쥔 채 둘레를 쓸며 버틴다.
 *
 * 누르는 것: 지도의 길목(누름 · 숫자 키), 단계 올림(다시 뽑기 · 치우기 · 숫자 키 · 누름), 보상(넘긴다 · 누름),
 * 장터(사기 · 떠난다), 쉼터(쉰다/단련한다), 사건(말 고르기 · 간다), 이야기(아무 키), 우두머리 쪽지(아무 키),
 * 첫 판 안내(알았다). 처음 마주친 화면은 한 장씩 찍는다.
 */

/** 덧판이 깔리고 누름을 받기까지(250ms)에 조금 더 */
const READY_MS = 380;

/** 지금 화면에 떠 있는 것 */
function look(page) {
  return page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    // 우두머리 쪽지는 1.8초 만에 저절로 닫힌다: 둘러보는 사이에 놓치지 않도록 뜨고 닫힌 때를 쪽 적어 둔다
    if (!window.__rbossLog) {
      const log = { shown: 0, closed: 0, ms: 0, at: 0 };
      window.__rbossLog = log;
      let up = false;
      const seen = () => {
        const now = !!document.querySelector('.rboss');
        if (now && !up) { log.shown++; log.at = performance.now(); }
        if (!now && up) { log.closed++; log.ms = Math.round(performance.now() - log.at); }
        up = now;
      };
      new MutationObserver(seen).observe(document.body, { childList: true, subtree: true });
      seen();
    }
    const out = { what: 'none', guide: !!q('.rguide'), dialog: !!q('.dialog:not(.run-crash)'), title: null, rboss: { ...window.__rbossLog } };
    const canvas = q('.stage__canvas');
    if (q('.run-crash')) out.what = 'crash';
    else if (q('.rpause')) out.what = 'pause';
    else if (q('.rstory')) out.what = 'story';
    else if (q('.rres')) out.what = 'results';
    else if (q('.rboss')) out.what = 'bossintro';
    else if (q('.tb')) {
      out.title = q('.tb').getAttribute('aria-label');
      if (q('.tb .shop')) out.what = 'shop';
      else if (q('.tb .rest')) out.what = 'rest';
      else if (q('.tb .ev')) out.what = 'event';
      else if (out.title === '낟알이 찼다') out.what = 'levelup';
      else out.what = 'reward';
    } else if (q('.rmap')) out.what = 'map';
    else if (q('.hub')) out.what = 'den';
    else if (canvas && getComputedStyle(canvas).visibility === 'visible') out.what = 'fight';
    return out;
  });
}

const hasDev = (page) => page.evaluate(() => !!window.__cheotdak);
const devState = (page) => page.evaluate(() => (window.__cheotdak ? window.__cheotdak.state() : null));

/**
 * 지도에서 갈 길목: 아직 못 본 갈래(사건 · 장터 · 쉼터)를 가장 많이 지나는 길의 첫 길목.
 * 길은 우두머리까지 이어지는 것만 센다. 같으면 앞의 것.
 */
function planNode(info, want) {
  const byId = new Map(info.nodes.map((n) => [n.id, n]));
  const memo = new Map();
  const worth = (id) => {
    if (memo.has(id)) return memo.get(id);
    const n = byId.get(id);
    const here = want[n.kind] ?? 0;
    let best = 0;
    for (const nx of n.next) best = Math.max(best, worth(nx));
    memo.set(id, here + best);
    return here + best;
  };
  let pick = info.choices[0];
  let top = -1;
  for (const id of info.choices) {
    const w = worth(id);
    if (w > top) {
      top = w;
      pick = id;
    }
  }
  return pick;
}

/**
 * 판 하나를 민다. stop(ctx) 가 true 를 돌려주거나 결과가 뜨거나 시간이 다 되면 돌아온다.
 * 돌려주는 것: 'results' | 'stop' | 'timeout' | 'crash'
 */
async function play(page, opts) {
  const { shot, note, fail } = opts;
  const deadline = Date.now() + opts.seconds * 1000;
  const dev = await hasDev(page);
  const ctx = opts.ctx ?? { seen: new Set(), counts: {}, actsDone: 0, lastAct: 1, bossBar: null, skipChecked: false, rerolled: false, banished: false, mapKeys: false };
  const once = async (key, name) => {
    if (ctx.seen.has(key)) return false;
    ctx.seen.add(key);
    if (name) await shot(name);
    return true;
  };
  const bump = (k) => (ctx.counts[k] = (ctx.counts[k] ?? 0) + 1);
  const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
  let kiteAt = 0;
  let held = null;
  let mouseDown = false;
  const release = async () => {
    if (held) await page.keyboard.up(held);
    held = null;
    if (mouseDown) await page.mouse.up().catch(() => undefined);
    mouseDown = false;
  };

  try {
    while (Date.now() < deadline) {
      const v = await look(page);
      if (v.what !== 'fight' && held) await release();
      // 둘러보는 사이에 떴다가 저절로 닫힌 우두머리 쪽지도 거친 것으로 센다(찍지는 못했다)
      if (v.what !== 'bossintro' && v.rboss.closed > 0 && !ctx.seen.has('bossintro')) {
        ctx.seen.add('bossintro');
        bump('bossintro');
        note(`우두머리 쪽지: 찍기 전에 ${v.rboss.ms}ms 만에 저절로 닫혔다`);
      }

      // 첫 판 안내는 싸움 위에 뜬다: 한 번 찍고 "알았다"
      if (v.guide && v.what !== 'pause' && v.what !== 'results') {
        if (await once('guide', null)) {
          await page.waitForTimeout(250);
          await shot('guide');
        }
        const ok = button('알았다');
        if ((await ok.count()) > 0) {
          await ok.click().catch(() => undefined);
          bump('guide');
          await page.waitForTimeout(120);
          continue;
        }
      }

      if (dev) {
        const st = await devState(page);
        if (st && st.act > ctx.lastAct) {
          ctx.actsDone += st.act - ctx.lastAct;
          ctx.lastAct = st.act;
          note(`${st.act}경에 들어섰다 (길목 ${st.steps}, 단계 ${st.level})`);
        }
        if (opts.stop && opts.stop(ctx, st, v)) return 'stop';
      } else if (opts.stop && opts.stop(ctx, null, v)) return 'stop';

      switch (v.what) {
        case 'crash':
          fail('고장 쪽지가 떴다');
          await shot('99-crash');
          return 'crash';
        case 'results':
          return 'results';
        case 'story': {
          if (await once('story', null)) {
            await page.waitForTimeout(700);
            await shot('story');
          }
          // 아무 키나: 다음 줄, 다 읽으면 닫힌다
          await page.keyboard.press('Space');
          bump('storyKey');
          await page.waitForTimeout(260);
          break;
        }
        case 'bossintro': {
          await page.waitForTimeout(260);
          await once('bossintro', 'boss-intro');
          await page.keyboard.press('Space');
          bump('bossintro');
          await page.waitForTimeout(200);
          break;
        }
        case 'map':
          await onMap(page, ctx, { dev, once, bump, shot, fail });
          break;
        case 'levelup':
          await onLevelup(page, ctx, { dev, once, bump, button, fail });
          break;
        case 'reward':
          await onReward(page, ctx, { dev, once, bump, button, fail, note });
          break;
        case 'shop':
          await onShop(page, ctx, { dev, once, bump, button, fail, note });
          break;
        case 'rest':
          await onRest(page, ctx, { dev, once, bump, button, fail, note });
          break;
        case 'event':
          await onEvent(page, ctx, { dev, once, bump, button, fail, shot });
          break;
        case 'pause': {
          // 누가 연 멈춤 창(탭 가림 등): 계속
          await button('계속').click().catch(() => undefined);
          await page.waitForTimeout(150);
          break;
        }
        case 'fight': {
          if (dev) {
            const st = await devState(page);
            if (st && st.node === 'boss' && st.phase === 'combat' && !st.bossIntro && !ctx.seen.has('bossfight')) {
              await page.waitForTimeout(900);
              await once('bossfight', 'boss-fight');
              ctx.bossBar = await page.evaluate(() => {
                const r = window.__cheotdak.game.renderer;
                return r.bossBar !== null && r.bossBar !== undefined;
              });
            } else if (st && st.phase === 'combat' && !ctx.seen.has('fight')) {
              await page.waitForTimeout(900);
              await once('fight', 'first-fight');
            }
            await page.waitForTimeout(150);
          } else {
            // 빌드: 키를 돌려 누르며 둘레를 돈다. 마우스는 쥔 채 화면 가운데 둘레를 쓴다
            const now = Date.now();
            if (now - kiteAt > 700) {
              kiteAt = now;
              const keys = ['KeyW', 'KeyD', 'KeyS', 'KeyA'];
              const next = keys[(keys.indexOf(held) + 1) % keys.length];
              if (held) await page.keyboard.up(held);
              held = next;
              await page.keyboard.down(held);
            }
            const vp = page.viewportSize();
            const a = (now / 600) % (Math.PI * 2);
            await page.mouse.move(vp.width / 2 + Math.cos(a) * 220, vp.height / 2 + Math.sin(a) * 160);
            if (!mouseDown) {
              mouseDown = true;
              await page.mouse.down().catch(() => undefined);
            }
            if (!ctx.seen.has('fight')) {
              await page.waitForTimeout(1200);
              await once('fight', 'first-fight');
            }
            await page.waitForTimeout(120);
          }
          break;
        }
        default:
          await page.waitForTimeout(150);
      }
    }
  } finally {
    await release();
  }
  return 'timeout';
}

async function onMap(page, ctx, { dev, once, bump, shot }) {
  await page.waitForTimeout(260);
  const first = !ctx.seen.has('map');
  if (first) await once('map', 'map');
  else if (dev) {
    const st = await devState(page);
    if (st && st.act >= 2) await once('map-act2', 'map-act2');
  }
  // 처음 한 번은 숫자 키로 (키보드 길), 그 뒤로는 길목을 눌러서
  if (!ctx.mapKeys) {
    ctx.mapKeys = true;
    await page.keyboard.press('Digit1');
    bump('mapKey');
    await page.waitForTimeout(400);
    return;
  }
  let id = null;
  if (dev) {
    const info = await page.evaluate(() => window.__cheotdak.mapInfo());
    const want = {
      event: ctx.counts.event ? 0 : 5,
      shop: ctx.counts.shop ? 0 : 4,
      rest: ctx.counts.rest ? 0 : 3,
      chest: 1,
      hunt: 0,
      fight: 0,
      boss: 0,
    };
    if (info && info.choices.length > 0) id = planNode(info, want);
  }
  const node = id === null ? page.locator('button.rnode').first() : page.locator(`button.rnode[data-node="${id}"]`);
  if ((await node.count()) === 0) {
    await page.waitForTimeout(150);
    return;
  }
  await node.click();
  bump('mapClick');
  await page.waitForTimeout(300);
}

async function adviseOf(page) {
  return page.evaluate(() => (window.__cheotdak ? window.__cheotdak.advise() : null));
}

async function onLevelup(page, ctx, { dev, once, bump, button }) {
  await page.waitForTimeout(READY_MS);
  await once('levelup', 'levelup');
  // 한 번은 다시 뽑기, 한 번은 치우기 (남은 수가 있을 때)
  const reroll = button(/^다시 뽑기/);
  if (!ctx.rerolled && (await reroll.count()) > 0 && (await reroll.getAttribute('aria-disabled')) !== 'true') {
    ctx.rerolled = true;
    await reroll.click();
    bump('reroll');
    await page.waitForTimeout(READY_MS);
    await once('levelup-rerolled', 'levelup-rerolled');
    return;
  }
  const banish = button(/^치우기/);
  if (ctx.rerolled && !ctx.banished && (await banish.count()) > 0 && (await banish.getAttribute('aria-disabled')) !== 'true') {
    // 치울 수 있는 것(패·새 재주)이 있어야 한다: 아니면 다음 번에
    ctx.banished = true;
    await banish.click();
    await page.waitForTimeout(200);
    await once('levelup-banish', 'levelup-banish');
    await page.keyboard.press('Digit1');
    bump('banish');
    await page.waitForTimeout(READY_MS);
    // 치우기를 마치면 버릇처럼 Esc 로 물러난다 (아직 치우는 중이면 그만, 아니면 멈춤 창이 열린다 → 닫는다)
    const still = await page.locator('.tb-status__alert').count();
    if (still > 0) await page.keyboard.press('Escape');
    return;
  }
  const adv = dev ? await adviseOf(page) : null;
  const i = adv && adv.pick >= 0 ? adv.pick : 0;
  // 숫자 키와 누름을 번갈아
  const n = ctx.counts.levelPick ?? 0;
  if (n % 2 === 0) await page.keyboard.press(`Digit${i + 1}`);
  else await page.locator('.tb .tb-pick__btn').nth(i).click();
  bump('levelPick');
  await page.waitForTimeout(250);
}

async function onReward(page, ctx, { dev, once, bump, button, fail, note }) {
  await page.waitForTimeout(READY_MS);
  const title = await page.locator('.tb-sheet__head').first().innerText().catch(() => '');
  await once('reward', 'reward');
  if (/보따리/.test(title)) await once('chest', 'chest');
  // 첫 보상은 넘겨 본다: 넘기면 엽전이 붙는다
  if (!ctx.skipChecked && dev) {
    ctx.skipChecked = true;
    const offer = await page.evaluate(() => window.__cheotdak.offer());
    const before = (await devState(page)).coins;
    await button(/^넘긴다/).click();
    await page.waitForTimeout(250);
    const after = (await devState(page)).coins;
    const want = offer && offer.skipCoins ? offer.skipCoins : 0;
    if (after - before !== want || want <= 0) fail('보상을 넘겼는데 엽전이 맞지 않다', { before, after, want });
    else note(`보상 넘김: 엽전 +${want}`);
    bump('rewardSkip');
    return;
  }
  const adv = dev ? await adviseOf(page) : null;
  const i = adv && adv.pick >= 0 ? adv.pick : 0;
  await page.locator('.tb .tb-pick__btn').nth(i).click();
  bump('rewardPick');
  await page.waitForTimeout(250);
}

async function onShop(page, ctx, { dev, once, bump, button, fail, note }) {
  await page.waitForTimeout(READY_MS);
  await once('shop', 'shop');
  bump('shop');
  if (dev) {
    const adv = await adviseOf(page);
    const goods = await page.locator('.shop__goods .tb-pick__btn').count();
    const before = (await devState(page)).coins;
    if (adv && adv.pick >= 0) {
      if (adv.pick < goods) await page.locator('.shop__goods .tb-pick__btn').nth(adv.pick).click();
      else await page.locator('.shop__services button').nth(adv.pick - goods).click();
      await page.waitForTimeout(300);
      const after = (await devState(page)).coins;
      if (after >= before) fail('장터에서 샀는데 엽전이 줄지 않았다', { before, after, pick: adv.pick });
      else note(`장터: ${before - after}닢을 썼다`);
      await once('shop-bought', 'shop-bought');
    } else {
      // 봇이 바라는 것이 없다 (패가 바닥났거나 값이 모자란다): 다시 깔기를 한 번 눌러 본다
      const offer = await page.evaluate(() => window.__cheotdak.offer());
      const price = offer ? offer.rerollPrice : Infinity;
      if (before >= price) {
        await page.locator('.shop__services button').last().click();
        await page.waitForTimeout(300);
        const after = (await devState(page)).coins;
        if (before - after !== price) fail('장터 다시 깔기 값이 맞지 않는다', { before, after, price });
        const n = await page.locator('.shop__goods .tb-pick__btn').count();
        note(`장터: 봇이 바라는 물건이 없어 다시 깔았다 (${price}닢, 물건 ${goods} → ${n})`);
        await once('shop-rerolled', 'shop-rerolled');
      } else note(`장터: 살 수 있는 것이 없다 (엽전 ${before})`);
    }
  } else {
    // 빌드: 살 수 있는 패 하나를 산다
    const can = page.locator('.shop__goods .tb-pick__btn:not([aria-disabled="true"])');
    if ((await can.count()) > 0) {
      await can.first().click();
      await page.waitForTimeout(300);
      await once('shop-bought', 'shop-bought');
    }
  }
  await button('떠난다').click();
  await page.waitForTimeout(250);
}

async function onRest(page, ctx, { dev, once, bump, button, fail, note }) {
  await page.waitForTimeout(READY_MS);
  await once('rest', 'rest');
  bump('rest');
  let adv = dev ? await adviseOf(page) : null;
  if (!dev) {
    // 빌드: 누를 수 있는 첫 갈래
    const all = await page.locator('.rest .tb-pick__btn').evaluateAll((els) => els.map((e) => e.getAttribute('aria-disabled') === 'true'));
    adv = { pick: all.findIndex((off) => !off), rest: null };
  }
  const before = dev ? await devState(page) : null;
  if (adv && adv.pick >= 0) {
    await page.locator('.rest .tb-pick__btn').nth(adv.pick).click();
    await page.waitForTimeout(250);
    if (dev && (await devState(page)).phase === 'offer') {
      await button('그냥 간다').click();
      fail('쉼터에서 고른 것이 받아들여지지 않았다', adv);
    } else if (dev) {
      const after = await devState(page);
      note(`쉼터: ${adv.rest === 'heal' ? `쉬었다 (체력 ${before.hp} → ${after.hp})` : '단련했다'}`);
    }
  } else {
    await button('그냥 간다').click();
  }
  await page.waitForTimeout(250);
}

async function onEvent(page, ctx, { once, bump, button, fail }) {
  await page.waitForTimeout(READY_MS);
  if ((await page.locator('.ev__choices').count()) > 0) {
    await once('event', 'event');
    bump('event');
    const ok = page.locator('.ev__choice:not(.is-poor)');
    if ((await ok.count()) > 0) {
      // 숫자 키로 고른다 (누름 길은 장터·쉼터에서 이미 본다)
      const all = await page.locator('.ev__choice').evaluateAll((els) => els.map((e) => e.classList.contains('is-poor')));
      const i = all.findIndex((poor) => !poor);
      await page.keyboard.press(`Digit${i + 1}`);
      await page.waitForTimeout(450);
      await once('event-after', 'event-after');
    } else {
      await button('지나간다').click();
    }
    return;
  }
  // 고른 뒤: 간다 / 맞선다
  const go = page.locator('.tb .seal').first();
  if ((await go.count()) > 0) await go.click();
  else fail('사건을 고른 뒤 나가는 단추가 없다');
  await page.waitForTimeout(250);
}

/** 멈춤 창을 열고(키) 설정을 한 번 펴 보고 밤을 접는다 → 결과 */
async function giveUp(page, { shot, fail }, name = 'pause') {
  let v = await look(page);
  for (let i = 0; i < 40 && v.what !== 'fight' && v.what !== 'map'; i++) {
    // 새 경의 첫머리 이야기가 떠 있으면 읽어 넘긴다 (Esc 는 이야기를 닫을 뿐 멈춤을 열지 않는다)
    if (v.what === 'story') await page.keyboard.press('Space');
    await page.waitForTimeout(150);
    v = await look(page);
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  if ((await look(page)).what !== 'pause') {
    fail(`Esc 로 멈춤 창이 열리지 않았다 (${v.what})`);
    return false;
  }
  if (shot && name) {
    await shot(name);
    await page.getByRole('button', { name: '설정', exact: true }).click();
    await page.waitForTimeout(300);
    await shot(`${name}-settings`);
    const tabs = await page.locator('.rpause .set__tabs [role="tab"], .rpause .set__tabs button').allInnerTexts();
    if (tabs.some((s) => /저장/.test(s))) fail('판 안의 설정에 굴 지우기(저장) 갈래가 보인다', tabs);
    await page.getByRole('button', { name: '돌아간다', exact: true }).click();
    await page.waitForTimeout(200);
  }
  await page.getByRole('button', { name: '밤을 접는다', exact: true }).click();
  await page.waitForTimeout(300);
  if (shot && name) await shot(`${name}-confirm`);
  await page.locator('.dialog').getByRole('button', { name: '접는다', exact: true }).click();
  await page.waitForTimeout(300);
  return true;
}

/** 결과: 세는 중에 한 장, 아무 키로 끝까지, 한 장. 그리고 '다시' 또는 '굴로' */
/** 결과 위에 판이 끝난 뒤의 이야기('n번째 새벽' 같은)가 떠 있으면 "건너뛴다"를 눌러 덮는다. 덮었으면 true */
async function closeEndStory(page, shot, name) {
  let closed = false;
  for (let i = 0; i < 10 && (await page.locator('.rstory').count()) > 0; i++) {
    if (!closed && shot && name) await shot(`${name}-story`);
    closed = true;
    const skip = page.locator('.rstory__skip');
    if (await skip.count()) await skip.first().click();
    else await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  }
  return closed;
}

async function results(page, { shot }, then, name = 'results') {
  await page.locator('.rres').waitFor({ timeout: 8000 });
  await page.waitForTimeout(600);
  await closeEndStory(page, shot, name);
  await page.waitForTimeout(300);
  if (shot && name) await shot(`${name}-count`);
  await page.keyboard.press('Space');
  await page.waitForTimeout(700);
  if (shot && name) await shot(name);
  const label = then === 'again' ? '다시' : '굴로';
  await page.getByRole('button', { name: label, exact: true }).click();
  // 세는 것을 건너뛴 뒤에도 단추가 한 번 더 눌러야 할 수 있다 (세기가 덜 끝났으면 첫 누름은 끝까지 보이기)
  await page.waitForTimeout(400);
  if ((await page.locator('.rres').count()) > 0) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await page.waitForTimeout(400);
  }
}

module.exports = { look, play, giveUp, results, closeEndStory, planNode, READY_MS };
