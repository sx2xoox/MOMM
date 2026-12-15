/**
 * 조작 시연장을 진짜 브라우저 이벤트로 눌러 본다: 키보드·마우스, 흉내 낸 패드, 터치.
 *   node tools/input-demo/check.cjs [시연장 주소] [갈무리 폴더]
 * 개발 서버가 떠 있어야 한다(기본 http://localhost:5206). 하나라도 틀리면 0 이 아닌 값으로 끝난다.
 */
const { chromium } = require('playwright');

const URL = process.argv[2] || 'http://localhost:5206/tools/input-demo/index.html';
const SHOTS = process.argv[3] || '';
let failed = 0;
let passed = 0;

function ok(cond, what, extra) {
  if (cond) {
    passed++;
    return;
  }
  failed++;
  console.log('  틀림:', what, extra === undefined ? '' : JSON.stringify(extra));
}
const near = (a, b, eps = 0.02) => Math.abs(a - b) <= eps;
const state = (page) =>
  page.evaluate(() => {
    const s = window.__input;
    return { device: s.input.device.value, detail: s.input.detailHeld.value, frame: { ...s.frame }, counts: { ...s.counts }, menu: !document.getElementById('menu').hidden };
  });
const settle = (page, ms = 80) => page.waitForTimeout(ms);

async function open(browser, opts, query = '') {
  const ctx = await browser.newContext({ deviceScaleFactor: 1, ...opts });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page, errors, go: async () => { await page.goto(URL + query); await page.waitForFunction(() => window.__input && window.__input.counts.tick > 5); } };
}

async function keyboardAndMouse(browser) {
  console.log('키보드·마우스');
  const { ctx, page, errors, go } = await open(browser, { viewport: { width: 1280, height: 720 } });
  await go();
  let s = await state(page);
  ok(s.device === 'keyboard', '처음 장치는 키보드', s.device);
  ok(await page.evaluate(() => document.querySelector('.touch-layer').dataset.on) === 'false', '화면 막대는 숨어 있다');

  await page.keyboard.down('KeyW');
  await settle(page);
  s = await state(page);
  ok(s.frame.my === -1 && s.frame.mx === 0, 'W 로 위로 걷는다', s.frame);
  await page.keyboard.down('KeyD');
  await settle(page);
  s = await state(page);
  ok(near(Math.hypot(s.frame.mx, s.frame.my), 1, 1e-9) && s.frame.mx > 0, '대각선은 길이 1', s.frame);

  // 창이 뒤로 가면 풀린다
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await settle(page);
  s = await state(page);
  ok(s.frame.mx === 0 && s.frame.my === 0, '창이 뒤로 가면 키가 풀린다', s.frame);
  await page.keyboard.up('KeyW');
  await page.keyboard.up('KeyD');

  // 커서 쪽을 겨눈다 (밤손님은 화면 가운데)
  await page.mouse.move(640, 160);
  await settle(page);
  s = await state(page);
  ok(near(s.frame.aim, -Math.PI / 2), '커서가 위에 있으면 위를 겨눈다', s.frame.aim);
  ok(near(s.frame.aimDist, 200, 1), '조준 거리는 커서까지 (720 단위 화면에서 200px)', s.frame.aimDist);
  await page.mouse.move(940, 360);
  await settle(page);
  s = await state(page);
  ok(near(s.frame.aim, 0), '오른쪽을 겨눈다', s.frame.aim);

  // 쏘기
  await page.mouse.down();
  await settle(page, 200);
  s = await state(page);
  ok(s.frame.fire === true && s.counts.shots > 0, '왼쪽 단추를 누르고 있는 동안 쏜다', s.frame);
  // 누른 채 창 밖에서 떼어도 풀린다
  await page.mouse.move(1279, 719);
  await page.mouse.up();
  await settle(page);
  s = await state(page);
  ok(s.frame.fire === false, '떼면 멈춘다', s.frame);

  // 회피: 길게 눌러도 한 번
  const dash0 = s.counts.dash;
  await page.keyboard.down('Space');
  await settle(page, 1200);
  await page.keyboard.up('Space');
  s = await state(page);
  ok(s.counts.dash === dash0 + 1, '스페이스를 길게 눌러도 회피는 한 번', s.counts.dash - dash0);

  // 오른쪽 단추: 회피가 나가고 기기 메뉴는 뜨지 않는다
  await settle(page, 1000);
  await page.evaluate(() => {
    window.__ctx = null;
    window.addEventListener('contextmenu', (e) => (window.__ctx = e.defaultPrevented), { once: true });
  });
  await page.mouse.click(700, 400, { button: 'right' });
  await settle(page);
  s = await state(page);
  ok(s.counts.dash === dash0 + 2, '오른쪽 단추로 회피', s.counts.dash - dash0);
  ok((await page.evaluate(() => window.__ctx)) === true, '게임 요소에서 기기 메뉴를 막는다');

  // 고유 재주, 더 보기
  await page.keyboard.press('KeyQ');
  await settle(page);
  s = await state(page);
  ok(s.counts.skill === 1, 'Q 로 고유 재주', s.counts);
  await page.keyboard.down('Tab');
  await settle(page);
  ok((await state(page)).detail === true, 'Tab 을 누르고 있으면 더 보기');
  await page.keyboard.up('Tab');
  await settle(page);
  ok((await state(page)).detail === false, 'Tab 을 떼면 꺼진다');

  // 알아서 겨누기: 마우스를 멈추면 표적 쪽으로 돌아간다
  await page.evaluate(() => (window.__input.settings.autoAim = true));
  await page.mouse.move(100, 360);
  await page.mouse.move(120, 360);
  await settle(page);
  s = await state(page);
  ok(near(Math.abs(s.frame.aim), Math.PI, 0.05), '마우스를 움직이는 동안은 커서가 이긴다', s.frame.aim);
  await settle(page, 900);
  const auto = await page.evaluate(() => {
    const s = window.__input;
    return { aim: s.frame.aim, dist: s.frame.aimDist };
  });
  ok(!near(Math.abs(auto.aim), Math.PI, 0.05) || auto.dist < 520, '멈추면 가까운 닭 쪽을 겨눈다', auto);
  await page.evaluate(() => (window.__input.settings.autoAim = false));

  // 멈춤 → 메뉴. 메뉴에서는 WASD 가 방향 신호가 되고 싸움 조작은 꺼진다
  await page.keyboard.press('Escape');
  await settle(page);
  s = await state(page);
  ok(s.menu === true, 'Esc 로 멈춘다', s);
  const before = s.counts.menu;
  await page.keyboard.press('KeyD');
  await page.keyboard.press('KeyS');
  await settle(page);
  ok((await page.evaluate(() => document.activeElement.textContent)) === '5', '메뉴에서 D, S 로 초점이 옮겨 간다');
  await page.keyboard.press('ArrowLeft');
  await settle(page);
  ok((await page.evaluate(() => document.activeElement.textContent)) === '4', '화살표는 화면이 직접 받는다(두 번 움직이지 않는다)');
  s = await state(page);
  ok(s.counts.menu === before + 2, '메뉴 신호는 D 와 S 두 번뿐이다', s.counts.menu - before);
  const tick0 = s.counts.tick;
  await page.keyboard.press('Space');
  await settle(page);
  s = await state(page);
  ok(s.counts.dash === dash0 + 2 && s.counts.tick === tick0, '메뉴에서는 회피가 나가지 않는다');
  ok((await page.evaluate(() => document.querySelector('#menu-grid [data-picked="true"]')?.textContent)) === '4', 'Space 는 초점 있는 단추를 누른다(막지 않는다)');
  await page.keyboard.press('KeyP');
  await settle(page);
  s = await state(page);
  ok(s.menu === false, 'P 로 다시 연다', s);
  // 메뉴에서 누른 키가 싸움으로 넘어오지 않았다
  await settle(page, 100);
  ok((await state(page)).counts.dash === dash0 + 2, '메뉴가 닫힌 뒤에도 회피가 새어 나오지 않는다');

  // 글을 치는 칸에서는 조작이 아니다
  await page.evaluate(() => {
    const i = document.createElement('input');
    i.type = 'text';
    i.id = 'probe';
    i.style.cssText = 'position:fixed;left:300px;top:8px;z-index:9';
    document.body.appendChild(i);
    i.focus();
  });
  await page.keyboard.type('wasd q');
  await settle(page);
  s = await state(page);
  ok(s.counts.skill === 1 && s.frame.mx === 0, '글 칸에서 친 글자는 조작이 아니다', s.counts);
  ok((await page.inputValue('#probe')) === 'wasd q', '글자는 칸에 그대로 들어간다');
  // 게임을 누르면 글 칸의 초점이 풀려 키가 다시 조작이 된다
  await page.mouse.click(640, 500);
  ok((await page.evaluate(() => document.activeElement === document.body)) === true, '게임을 누르면 초점을 거둔다');
  await page.keyboard.down('KeyA');
  await settle(page);
  ok((await state(page)).frame.mx === -1, '그 뒤로는 키가 다시 조작이다');
  await page.keyboard.up('KeyA');

  // 치우면 듣지 않고, 얹어 둔 것도 걷어 간다
  await page.evaluate(() => window.__input.input.destroy());
  await page.keyboard.down('KeyD');
  await page.mouse.down();
  await settle(page);
  s = await state(page);
  ok(s.frame.mx === 0 && s.frame.fire === false, 'destroy 뒤에는 듣지 않는다', s.frame);
  await page.mouse.up();
  await page.keyboard.up('KeyD');
  const left = await page.evaluate(() => ({ layer: !!document.querySelector('.touch-layer'), cls: document.getElementById('stage').classList.contains('input-surface') }));
  ok(!left.layer && !left.cls, 'destroy 뒤에는 화면 막대와 표시가 남지 않는다', left);

  ok(errors.length === 0, '콘솔에 오류가 없다', errors);
  await ctx.close();
}

/** navigator.getGamepads 를 흉내 낸다. window.__pad 로 단추와 축을 바꾼다 */
const FAKE_PAD = () => {
  const pad = {
    id: 'Fake Pad (STANDARD GAMEPAD)',
    index: 0,
    connected: true,
    mapping: 'standard',
    timestamp: 0,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    rumble: [],
    vibrationActuator: {
      playEffect(type, params) {
        pad.rumble.push([type, params]);
        return Promise.resolve('complete');
      },
    },
  };
  window.__pad = {
    pad,
    on: false,
    connect() {
      this.on = true;
      window.dispatchEvent(new Event('gamepadconnected'));
    },
    disconnect() {
      this.on = false;
      window.dispatchEvent(new Event('gamepaddisconnected'));
    },
    press(i, down) {
      pad.buttons[i] = { pressed: down, touched: down, value: down ? 1 : 0 };
    },
    axes(a) {
      pad.axes = a;
    },
  };
  navigator.getGamepads = () => (window.__pad.on ? [pad, null, null, null] : [null, null, null, null]);
};
const B = { A: 0, B: 1, X: 2, Y: 3, RB: 5, LT: 6, RT: 7, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

async function gamepad(browser) {
  console.log('패드');
  const { ctx, page, errors, go } = await open(browser, { viewport: { width: 1280, height: 720 } });
  await page.addInitScript(FAKE_PAD);
  await go();
  const pad = (fn, ...args) => page.evaluate(([f, a]) => window.__pad[f](...a), [fn, args]);
  const tap = async (i, ms = 60) => {
    await pad('press', i, true);
    await settle(page, ms);
    await pad('press', i, false);
    await settle(page, 40);
  };

  await pad('connect');
  await settle(page);
  let s = await state(page);
  ok(s.device === 'keyboard', '꽂기만 해서는 장치가 바뀌지 않는다', s.device);

  await pad('axes', [0, -1, 0, 0]);
  await settle(page);
  s = await state(page);
  ok(s.device === 'gamepad', '막대를 밀면 패드로 바뀐다', s.device);
  ok(near(s.frame.my, -1, 1e-6) && s.frame.mx === 0, '왼쪽 막대로 걷는다', s.frame);
  await pad('axes', [0.1, 0.1, 0, 0]);
  await settle(page);
  s = await state(page);
  ok(s.frame.mx === 0 && s.frame.my === 0, '사각지대 안에서는 서 있다', s.frame);

  await pad('axes', [0, 0, 0, 1]);
  await settle(page);
  s = await state(page);
  ok(near(s.frame.aim, Math.PI / 2), '오른쪽 막대로 겨눈다', s.frame.aim);
  ok(s.frame.fire === false, '알아서 쏘기가 꺼져 있으면 막대만으로는 쏘지 않는다');
  await pad('axes', [0, 0, 0, 0]);
  await settle(page);
  s = await state(page);
  ok(near(s.frame.aim, Math.PI / 2), '막대를 놓아도 마지막 각도를 지킨다', s.frame.aim);

  await pad('press', B.RT, true);
  await settle(page, 200);
  s = await state(page);
  ok(s.frame.fire === true && s.counts.shots > 0, 'RT 로 쏜다', s.frame);
  await pad('press', B.RT, false);
  await settle(page);
  ok((await state(page)).frame.fire === false, 'RT 를 놓으면 멈춘다');

  await page.evaluate(() => (window.__input.settings.autoFire = true));
  await pad('axes', [0, 0, -0.9, 0]);
  await settle(page);
  // 닭이 없는 쪽이어도 막대를 밀면 쏜다
  ok((await state(page)).frame.fire === true, '알아서 쏘기가 켜져 있으면 막대를 미는 것만으로 쏜다');
  await pad('axes', [0, 0, 0, 0]);
  await page.evaluate(() => (window.__input.settings.autoFire = false));
  await settle(page);

  const c0 = (await state(page)).counts;
  await pad('press', B.A, true);
  await settle(page, 1200);
  await pad('press', B.A, false);
  await settle(page, 1000);
  await tap(B.LT);
  await tap(B.RB);
  await tap(B.X);
  s = await state(page);
  ok(s.counts.dash === c0.dash + 2, 'A 를 길게 눌러도 회피는 한 번, LT 로도 회피', s.counts.dash - c0.dash);
  ok(s.counts.skill === c0.skill + 1, 'RB 로 고유 재주', s.counts.skill - c0.skill);

  await pad('press', B.Y, true);
  await settle(page);
  ok((await state(page)).detail === true, 'Y 를 누르고 있으면 더 보기');
  await pad('press', B.Y, false);
  await settle(page);
  ok((await state(page)).detail === false, 'Y 를 놓으면 꺼진다');

  await page.evaluate(() => window.__input.input.vibrate(0.5, 120));
  const rumble = await page.evaluate(() => window.__pad.pad.rumble);
  ok(rumble.length === 1 && rumble[0][0] === 'dual-rumble' && rumble[0][1].duration === 120 && rumble[0][1].weakMagnitude === 0.5, '떨림이 패드로 간다', rumble);

  // 메뉴
  await tap(B.START);
  s = await state(page);
  ok(s.menu === true, 'Start 로 멈춘다', s);
  const focus = () => page.evaluate(() => document.activeElement.textContent);
  await tap(B.RIGHT);
  ok((await focus()) === '2', '십자키로 초점을 옮긴다', await focus());
  await pad('axes', [0, 1, 0, 0]);
  await settle(page, 60);
  ok((await focus()) === '5', '왼쪽 막대로도 옮긴다', await focus());
  await pad('axes', [0, 0, 0, 0]);
  await settle(page, 60);
  // 누르고 있으면 되풀이: 오른쪽 끝까지 간다
  await pad('press', B.LEFT, true);
  await settle(page, 700);
  await pad('press', B.LEFT, false);
  await settle(page, 60);
  ok((await focus()) === '4', '누르고 있으면 되풀이된다', await focus());
  const dashBefore = (await state(page)).counts.dash;
  await tap(B.A);
  ok((await page.evaluate(() => document.querySelector('#menu-grid [data-picked="true"]')?.textContent)) === '4', 'A 로 고른다');
  await tap(B.B);
  s = await state(page);
  ok(s.menu === false, 'B 로 닫는다', s);
  await settle(page, 150);
  ok((await state(page)).counts.dash === dashBefore, '메뉴에서 누른 A 가 회피로 새지 않는다');

  // 키보드로 돌아오면 패드 막대는 듣지 않는다
  await pad('axes', [0.3, 0, 0, 0]);
  await page.keyboard.down('KeyW');
  await settle(page);
  s = await state(page);
  ok(s.device === 'keyboard' && s.frame.mx === 0 && s.frame.my === -1, '키보드로 돌아오면 쏠린 막대가 끼어들지 않는다', s);
  await page.keyboard.up('KeyW');
  await page.evaluate(() => window.__input.input.vibrate(1, 100));
  ok((await page.evaluate(() => window.__pad.pad.rumble.length)) === 1, '패드를 쓰지 않을 때는 떨지 않는다');

  // 뽑으면 풀린다
  await pad('axes', [1, 0, 0, 0]);
  await settle(page);
  ok((await state(page)).frame.mx > 0.9, '다시 패드로');
  await pad('disconnect');
  await settle(page, 120);
  s = await state(page);
  ok(s.frame.mx === 0, '패드를 뽑으면 걸음이 멈춘다', s.frame);

  ok(errors.length === 0, '콘솔에 오류가 없다', errors);
  await ctx.close();
}

async function touch(browser, w, h) {
  console.log(`터치 ${w}×${h}`);
  const { ctx, page, errors, go } = await open(browser, { viewport: { width: w, height: h }, hasTouch: true, isMobile: true }, '?ui=0');
  await go();
  const cdp = await ctx.newCDPSession(page);
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const shot = (name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}-${w}x${h}.png` }) : null);
  const center = async (sel) => {
    const b = await page.locator(sel).boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };

  let s = await state(page);
  ok(s.device === 'touch', '손가락 기기에서는 처음부터 터치', s.device);
  ok((await page.evaluate(() => document.querySelector('.touch-layer').dataset.on)) === 'true', '화면 막대가 보인다');
  await settle(page, 300);
  await shot('touch-idle');

  // 단추들이 서로, 그리고 쉬는 막대와 겹치지 않고 화면 안에 있다
  const boxes = await page.evaluate(() =>
    ['.touch-stick--move', '.touch-stick--aim', '.touch-btn--dash', '.touch-btn--skill', '.touch-btn--pause'].map((sel) => {
      const r = document.querySelector(sel).getBoundingClientRect();
      return { sel, x: r.left + r.width / 2, y: r.top + r.height / 2, r: sel.startsWith('.touch-stick') ? 56 : r.width / 2 - 4 };
    }),
  );
  for (const b of boxes) ok(b.x - b.r >= 0 && b.y - b.r >= 0 && b.x + b.r <= w && b.y + b.r <= h, `${b.sel} 이 화면 안에 있다`, b);
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r, `${a.sel} 과 ${b.sel} 이 겹치지 않는다`, [a, b]);
    }

  // 왼쪽 절반: 걷는 막대. 닿은 자리에 생긴다
  const lx = w * 0.22;
  const ly = h * 0.62;
  await send('touchStart', [{ x: lx, y: ly, id: 1 }]);
  await settle(page);
  const base = await page.evaluate(() => {
    const r = document.querySelector('.touch-stick--move').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, held: document.querySelector('.touch-stick--move').dataset.held };
  });
  ok(base.held === 'true' && near(base.x, lx, 1.5) && near(base.y, ly, 1.5), '걷는 막대가 손가락 자리에 생긴다', base);
  await send('touchMove', [{ x: lx + 40, y: ly, id: 1 }]);
  await settle(page);
  s = await state(page);
  ok(near(s.frame.mx, 1, 1e-6) && near(s.frame.my, 0, 1e-6), '오른쪽으로 밀면 오른쪽으로 걷는다', s.frame);
  ok(s.frame.fire === false, '왼쪽 막대만으로는 쏘지 않는다');

  // 오른쪽 절반: 겨누는 막대. 닿아 있는 동안 쏜다
  const rx = w * 0.72;
  const ry = h * 0.45;
  await send('touchStart', [{ x: lx + 40, y: ly, id: 1 }, { x: rx, y: ry, id: 2 }]);
  await settle(page, 200);
  s = await state(page);
  ok(s.frame.fire === true && s.counts.shots > 0, '오른쪽에 손이 닿아 있으면 쏜다', s.frame);
  ok(near(s.frame.mx, 1, 1e-6), '걷기는 그대로 이어진다', s.frame);
  await send('touchMove', [{ x: lx + 40, y: ly, id: 1 }, { x: rx, y: ry - 40, id: 2 }]);
  await settle(page);
  s = await state(page);
  ok(near(s.frame.aim, -Math.PI / 2), '위로 밀면 위를 겨눈다', s.frame.aim);
  await shot('touch-held');

  // 멀리 끌면 받침이 따라온다
  await send('touchMove', [{ x: lx + 40, y: ly - 120, id: 1 }, { x: rx, y: ry - 40, id: 2 }]);
  await settle(page);
  s = await state(page);
  ok(s.frame.my < -0.7, '멀리 끌어도 방향을 따른다', s.frame);

  // 왼손만 뗀다
  // (touchEnd 에 적은 손가락만 떼어진다)
  await send('touchEnd', [{ x: lx + 40, y: ly - 120, id: 1 }]);
  await settle(page);
  s = await state(page);
  ok(s.frame.mx === 0 && s.frame.my === 0 && s.frame.fire === true, '왼손을 떼면 서고, 오른손은 계속 쏜다', s.frame);
  await send('touchEnd', []);
  await settle(page, 120);
  s = await state(page);
  ok(s.frame.fire === false, '오른손도 떼면 멈춘다', s.frame);

  // 단추
  const c0 = s.counts;
  const dash = await center('.touch-btn--dash');
  await send('touchStart', [{ x: dash.x, y: dash.y, id: 3 }]);
  await settle(page, 60);
  ok((await page.evaluate(() => document.querySelector('.touch-btn--dash').dataset.down)) === 'true', '누른 단추는 눌린 모습이다');
  await settle(page, 600);
  await send('touchEnd', []);
  await settle(page);
  s = await state(page);
  ok(s.counts.dash === c0.dash + 1, '회피 단추: 길게 눌러도 한 번', s.counts.dash - c0.dash);
  ok((await page.evaluate(() => document.querySelector('.touch-btn--dash').dataset.down)) === 'false', '떼면 눌린 모습이 풀린다');
  ok(s.frame.fire === false && (await page.evaluate(() => document.querySelector('.touch-stick--aim').dataset.held)) === 'false', '단추 위에서는 겨누는 막대가 생기지 않는다');
  const skill = await center('.touch-btn--skill');
  await send('touchStart', [{ x: skill.x, y: skill.y, id: 4 }]);
  await send('touchEnd', []);
  await settle(page, 150);
  s = await state(page);
  ok(s.counts.skill === c0.skill + 1, '고유 재주 단추', s.counts.skill - c0.skill);
  ok((await page.evaluate(() => document.querySelector('.touch-btn--skill').dataset.ready)) === 'false', '쓴 뒤에는 차오르는 고리가 돈다');
  await shot('touch-cooldown');

  // 멈춤 단추 → 메뉴. 막대가 숨는다
  await send('touchStart', [{ x: lx, y: ly, id: 5 }]);
  const pause = await center('.touch-btn--pause');
  await send('touchStart', [{ x: lx, y: ly, id: 5 }, { x: pause.x, y: pause.y, id: 6 }]);
  await settle(page);
  s = await state(page);
  ok(s.menu === true, '멈춤 단추로 멈춘다', s);
  const layer = await page.evaluate(() => {
    const l = document.querySelector('.touch-layer');
    return { on: l.dataset.on, inert: l.inert, held: document.querySelector('.touch-stick--move').dataset.held };
  });
  ok(layer.on === 'false' && layer.inert === true && layer.held === 'false', '메뉴가 열리면 막대가 숨고 놓인다', layer);
  await send('touchEnd', []);

  // 메뉴에서 길게 누르면 더 보기
  await send('touchStart', [{ x: w / 2, y: h * 0.2, id: 7 }]);
  await settle(page, 200);
  ok((await state(page)).detail === false, '짧게 누른 것은 더 보기가 아니다');
  await settle(page, 400);
  ok((await state(page)).detail === true, '길게 누르면 더 보기');
  await send('touchEnd', []);
  await settle(page);
  ok((await state(page)).detail === false, '떼면 꺼진다');

  // 메뉴를 닫으면 다시 보인다
  await page.evaluate(() => document.querySelector('#toggles button:nth-child(3)').click());
  await settle(page, 250);
  ok((await page.evaluate(() => document.querySelector('.touch-layer').dataset.on)) === 'true', '메뉴가 닫히면 막대가 다시 보인다');

  ok(errors.length === 0, '콘솔에 오류가 없다', errors);
  await ctx.close();
}

/** 여러 화면 크기에서 막대와 단추가 화면 안에 있고 서로 겹치지 않는지 */
async function layout(browser, w, h) {
  console.log(`자리 ${w}×${h}`);
  const { ctx, page, errors, go } = await open(browser, { viewport: { width: w, height: h }, hasTouch: true, isMobile: true }, '?ui=0&hints=0');
  await go();
  await page.evaluate(() => window.__input.input.setTouchHints({ canInteract: true, skillReady: 0.4 }));
  await settle(page, 250);
  const boxes = await page.evaluate(() =>
    ['.touch-stick--move', '.touch-stick--aim', '.touch-btn--dash', '.touch-btn--skill', '.touch-btn--interact', '.touch-btn--pause'].map((sel) => {
      const r = document.querySelector(sel).getBoundingClientRect();
      return { sel, x: r.left + r.width / 2, y: r.top + r.height / 2, r: sel.startsWith('.touch-stick') ? 56 : r.width / 2 - 4 };
    }),
  );
  for (const b of boxes) ok(b.x - b.r >= 0 && b.y - b.r >= 0 && b.x + b.r <= w && b.y + b.r <= h, `${b.sel} 이 화면 안에 있다`, b);
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r + 4, `${a.sel} 과 ${b.sel} 사이에 틈이 있다`, [a, b]);
    }
  // 단추는 손가락으로 누를 만큼 크다
  for (const b of boxes.filter((x) => x.sel.startsWith('.touch-btn'))) ok((b.r + 4) * 2 >= 48, `${b.sel} 은 48px 보다 작지 않다`, b);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/layout-${w}x${h}.png` });
  ok(errors.length === 0, '콘솔에 오류가 없다', errors);
  await ctx.close();
}

/** 손가락도 마우스도 있는 기기: 쓰는 쪽을 따라 막대가 나타났다 사라진다 */
async function hybrid(browser) {
  console.log('터치와 마우스를 오갈 때');
  const { ctx, page, errors, go } = await open(browser, { viewport: { width: 1024, height: 640 }, hasTouch: true });
  await go();
  const on = () => page.evaluate(() => document.querySelector('.touch-layer').dataset.on);
  await page.keyboard.press('KeyW');
  await settle(page);
  ok((await state(page)).device === 'keyboard' && (await on()) === 'false', '키를 누르면 키보드, 막대는 숨는다');
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 400, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: 360, id: 1 }] });
  await settle(page);
  let s = await state(page);
  ok(s.device === 'touch' && (await on()) === 'true', '손가락을 대면 막대가 나타난다', s.device);
  ok(near(s.frame.my, -1, 1e-6), '처음 댄 손가락부터 막대가 된다', s.frame);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await settle(page);
  ok((await state(page)).frame.my === 0, '떼면 선다');
  await page.keyboard.press('KeyW');
  await settle(page);
  ok((await state(page)).device === 'keyboard' && (await on()) === 'false', '다시 키를 누르면 막대가 사라진다');
  ok(errors.length === 0, '콘솔에 오류가 없다', errors);
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await keyboardAndMouse(browser);
    await gamepad(browser);
    await touch(browser, 844, 390);
    await touch(browser, 390, 844);
    for (const [w, h] of [[844, 390], [390, 844], [568, 320], [320, 568], [1024, 768], [768, 1024], [1366, 1024]]) await layout(browser, w, h);
    await hybrid(browser);
  } finally {
    await browser.close();
  }
  console.log(`${passed} 맞음, ${failed} 틀림`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
