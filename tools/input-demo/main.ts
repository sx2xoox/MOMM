/**
 * 조작 시연장. http://localhost:5206/tools/input-demo/index.html
 *
 * 실제 입력 관리자(createInput)를 작은 밤 마당에 물려 놓았다. 걷고, 겨누고, 쏘고, 회피해 본다.
 * 화면 막대는 손가락으로만 쓰는 기기(또는 터치를 흉내 낸 창)에서 보인다.
 *
 * 주소 뒤에 붙이는 값:
 *  autoAim=1 · autoFire=1   설정을 켠 채로 시작
 *  ui=0                     글 상자를 숨긴다(갈무리용)
 *  menu=1                   메뉴를 연 채로 시작
 *  dawn=0..1                거짓 새벽의 밝기(밝은 바닥 위에서 막대가 읽히는지 본다)
 *  hints=0                  단추의 재사용 고리를 마당이 건드리지 않는다(밖에서 setTouchHints 로 넣어 본다)
 */
import '@/styles/fonts.css';
import { TAU, angleDiff, clamp, hash01 } from '@/core/math';
import { createInput } from '@/input';
import type { AimContext, InputFrame, MenuEvent } from '@/input';
import { defaultKeys } from '@/meta/defaults';
import { P, alpha, mix } from '@/render/palette';
import './demo.css';

const q = new URLSearchParams(location.search);
const flag = (key: string): boolean => q.get(key) === '1';

const root = document.documentElement;
for (const [k, c] of Object.entries(P)) root.style.setProperty(`--c-${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`, c);
root.style.setProperty('--night-veil', alpha(P.nightDeep, 0.72));

const stage = document.getElementById('stage') as HTMLDivElement;
const canvas = document.getElementById('view') as HTMLCanvasElement;
const panel = document.getElementById('panel') as HTMLElement;
const readout = document.getElementById('readout') as HTMLPreElement;
const toggles = document.getElementById('toggles') as HTMLDivElement;
const menu = document.getElementById('menu') as HTMLDivElement;
const menuGrid = document.getElementById('menu-grid') as HTMLDivElement;
const menuLog = document.getElementById('menu-log') as HTMLParagraphElement;
const g = canvas.getContext('2d') as CanvasRenderingContext2D;
panel.dataset.ui = q.get('ui') === '0' ? '0' : '1';

const settings = { keys: defaultKeys(), autoAim: flag('autoAim'), autoFire: flag('autoFire') };
const dawn = clamp(Number(q.get('dawn') ?? 0) || 0, 0, 1);
const pushHints = q.get('hints') !== '0';

const input = createInput(stage, {
  keys: () => settings.keys,
  autoAim: () => settings.autoAim,
  autoFire: () => settings.autoFire,
});

// ── 마당 ─────────────────────────────────────────────────────────────────────

const VIEW_H = 720;
const DT = 1 / 60;
const AUTO_RANGE = 520;

interface Hen {
  x: number;
  y: number;
  heading: number;
  hitT: number;
}
interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

const guest = { x: 0, y: 0, px: 0, py: 0, aim: 0, aimDist: 200, dashT: 0, dashX: 0, dashY: 0, dashCool: 0, skillT: 0, skillCool: 0, fireCool: 0 };
const hens: Hen[] = [];
const shots: Shot[] = [];
const bundle = { x: 180, y: -120, n: 0 };
const counts = { tick: 0, dash: 0, skill: 0, interact: 0, shots: 0, menu: 0 };
let frame: InputFrame = { mx: 0, my: 0, aim: 0, aimDist: 200, fire: false, dash: false, skill: false, interact: false };
let lastMenu = '';
let seedN = 1;
const rnd = (): number => hash01(seedN++);

function placeHen(h: Hen): void {
  const a = rnd() * TAU;
  const d = 240 + rnd() * 380;
  h.x = guest.x + Math.cos(a) * d;
  h.y = guest.y + Math.sin(a) * d;
  h.heading = rnd() * TAU;
  h.hitT = 0;
}
for (let i = 0; i < 7; i++) {
  const h: Hen = { x: 0, y: 0, heading: 0, hitT: 0 };
  placeHen(h);
  hens.push(h);
}

let cssW = 1;
let cssH = 1;
let dpr = 1;

function resize(): void {
  cssW = Math.max(1, stage.clientWidth);
  cssH = Math.max(1, stage.clientHeight);
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
}
new ResizeObserver(resize).observe(stage);
resize();

/** 세로로 720 단위가 보이게. 세워 든 화면은 가로 720 단위 */
const unitsPerPixel = (): number => VIEW_H / Math.min(cssH, cssW * 1.2);

function nearestHen(): Hen | null {
  let best: Hen | null = null;
  let bestD = AUTO_RANGE;
  for (const h of hens) {
    const d = Math.hypot(h.x - guest.x, h.y - guest.y);
    if (d < bestD) {
      bestD = d;
      best = h;
    }
  }
  return best;
}

function tick(): void {
  const target = nearestHen();
  const ctx: AimContext = {
    playerScreenX: cssW / 2,
    playerScreenY: cssH / 2,
    unitsPerPixel: unitsPerPixel(),
    autoAimAngle: target ? Math.atan2(target.y - guest.y, target.x - guest.x) : null,
    autoAimDist: target ? Math.hypot(target.x - guest.x, target.y - guest.y) : 0,
    hasTarget: target !== null,
  };
  frame = input.sample(ctx);
  counts.tick++;
  guest.px = guest.x;
  guest.py = guest.y;
  guest.aim = frame.aim;
  guest.aimDist = frame.aimDist;

  if (frame.dash && guest.dashCool <= 0) {
    counts.dash++;
    const moving = Math.hypot(frame.mx, frame.my) > 0.1;
    const a = moving ? Math.atan2(frame.my, frame.mx) : frame.aim;
    guest.dashT = 0.16;
    guest.dashX = Math.cos(a) * 900;
    guest.dashY = Math.sin(a) * 900;
    guest.dashCool = 0.9;
  }
  if (frame.skill && guest.skillCool <= 0) {
    counts.skill++;
    guest.skillT = 0.5;
    guest.skillCool = 4;
  }
  const nearBundle = Math.hypot(bundle.x - guest.x, bundle.y - guest.y) < 70;
  if (frame.interact && nearBundle) {
    counts.interact++;
    bundle.n++;
    const a = rnd() * TAU;
    bundle.x = guest.x + Math.cos(a) * 220;
    bundle.y = guest.y + Math.sin(a) * 220;
  }

  if (guest.dashT > 0) {
    guest.dashT -= DT;
    guest.x += guest.dashX * DT;
    guest.y += guest.dashY * DT;
  } else {
    guest.x += frame.mx * 260 * DT;
    guest.y += frame.my * 260 * DT;
  }
  guest.dashCool = Math.max(0, guest.dashCool - DT);
  guest.skillCool = Math.max(0, guest.skillCool - DT);
  guest.skillT = Math.max(0, guest.skillT - DT);
  guest.fireCool -= DT;
  if (frame.fire && guest.fireCool <= 0) {
    guest.fireCool = 0.14;
    counts.shots++;
    shots.push({ x: guest.x + Math.cos(frame.aim) * 22, y: guest.y + Math.sin(frame.aim) * 22, vx: Math.cos(frame.aim) * 980, vy: Math.sin(frame.aim) * 980, life: 0.7 });
  }

  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i]!;
    s.x += s.vx * DT;
    s.y += s.vy * DT;
    s.life -= DT;
    let gone = s.life <= 0;
    for (const h of hens) {
      if (gone || h.hitT > 0 || Math.hypot(h.x - s.x, h.y - s.y) > 24) continue;
      h.hitT = 0.25;
      gone = true;
    }
    if (gone) shots.splice(i, 1);
  }
  for (const h of hens) {
    if (h.hitT > 0) {
      h.hitT -= DT;
      if (h.hitT <= 0) placeHen(h);
      continue;
    }
    h.heading += (rnd() - 0.5) * 0.3;
    h.x += Math.cos(h.heading) * 46 * DT;
    h.y += Math.sin(h.heading) * 46 * DT;
    if (Math.hypot(h.x - guest.x, h.y - guest.y) > 900) placeHen(h);
  }

  if (pushHints) {
    input.setTouchHints({
      dashReady: 1 - guest.dashCool / 0.9,
      skillReady: 1 - guest.skillCool / 4,
      canInteract: nearBundle,
    });
  }
}

// ── 그림 ─────────────────────────────────────────────────────────────────────

function draw(alphaT: number): void {
  const upp = unitsPerPixel();
  const zoom = dpr / upp;
  const gx = guest.px + (guest.x - guest.px) * alphaT;
  const gy = guest.py + (guest.y - guest.py) * alphaT;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = dawn > 0 ? mix(P.night, P.dawn, dawn * 0.8) : P.night;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.setTransform(zoom, 0, 0, zoom, canvas.width / 2 - gx * zoom, canvas.height / 2 - gy * zoom);

  // 바닥: 움직임이 보이게 짧은 먹 획을 뿌려 둔다
  const cell = 120;
  const halfW = canvas.width / 2 / zoom + cell;
  const halfH = canvas.height / 2 / zoom + cell;
  g.lineCap = 'round';
  g.strokeStyle = dawn > 0 ? alpha(P.ink, 0.22) : alpha(P.indigoLit, 0.5);
  g.lineWidth = 3;
  for (let cx = Math.floor((gx - halfW) / cell); cx <= Math.floor((gx + halfW) / cell); cx++) {
    for (let cy = Math.floor((gy - halfH) / cell); cy <= Math.floor((gy + halfH) / cell); cy++) {
      const k = cx * 7919 + cy * 104729;
      const x = (cx + hash01(k)) * cell;
      const y = (cy + hash01(k + 1)) * cell;
      const a = hash01(k + 2) * TAU;
      const len = 6 + hash01(k + 3) * 12;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      g.stroke();
    }
  }

  // 보따리
  g.fillStyle = P.gardenia;
  g.strokeStyle = P.ink;
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(bundle.x, bundle.y, 15, 12, 0, 0, TAU);
  g.fill();
  g.stroke();

  // 닭
  const target = nearestHen();
  for (const h of hens) {
    const flip = Math.cos(h.heading) >= 0 ? 1 : -1;
    g.save();
    g.translate(h.x, h.y);
    g.scale(flip, 1);
    g.globalAlpha = h.hitT > 0 ? h.hitT / 0.25 : 1;
    g.fillStyle = P.henWhite;
    g.strokeStyle = P.ink;
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(0, 0, 19, 15, 0, 0, TAU);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(15, -15, 9, 0, TAU);
    g.fill();
    g.stroke();
    g.fillStyle = P.comb;
    g.beginPath();
    g.arc(14, -25, 5, 0, TAU);
    g.fill();
    g.restore();
    if (h === target) {
      g.strokeStyle = alpha(P.persimmon, 0.8);
      g.lineWidth = 2;
      g.beginPath();
      g.arc(h.x, h.y - 4, 34, 0, TAU);
      g.stroke();
    }
  }

  // 탄
  g.fillStyle = P.wisp;
  for (const s of shots) {
    g.beginPath();
    g.arc(s.x, s.y, 5, 0, TAU);
    g.fill();
  }

  // 밤손님과 조준
  if (guest.skillT > 0) {
    const k = 1 - guest.skillT / 0.5;
    g.strokeStyle = alpha(P.jade, 1 - k);
    g.lineWidth = 5;
    g.beginPath();
    g.arc(gx, gy, 30 + k * 150, 0, TAU);
    g.stroke();
  }
  g.strokeStyle = alpha(P.celadon, 0.45);
  g.lineWidth = 2;
  g.setLineDash([5, 9]);
  g.beginPath();
  g.moveTo(gx + Math.cos(guest.aim) * 26, gy + Math.sin(guest.aim) * 26);
  g.lineTo(gx + Math.cos(guest.aim) * guest.aimDist, gy + Math.sin(guest.aim) * guest.aimDist);
  g.stroke();
  g.setLineDash([]);
  g.beginPath();
  g.arc(gx + Math.cos(guest.aim) * guest.aimDist, gy + Math.sin(guest.aim) * guest.aimDist, 9, 0, TAU);
  g.stroke();

  g.fillStyle = guest.dashT > 0 ? P.moon : P.celadon;
  g.strokeStyle = P.ink;
  g.lineWidth = 3;
  g.beginPath();
  g.arc(gx, gy, 17, 0, TAU);
  g.fill();
  g.stroke();
  g.fillStyle = P.ink;
  g.beginPath();
  g.arc(gx + Math.cos(guest.aim) * 10, gy + Math.sin(guest.aim) * 10, 4, 0, TAU);
  g.fill();
}

const sign = (v: number): string => (v < 0 ? '' : ' ') + v.toFixed(2);
const onOff = (v: boolean): string => (v ? '●' : '·');

function writeReadout(): void {
  const deg = ((frame.aim * 180) / Math.PI).toFixed(0).padStart(4);
  readout.textContent = [
    `장치   ${input.device.value}`,
    `걷기   ${sign(frame.mx)} ${sign(frame.my)}`,
    `겨누기 ${deg}°  ${frame.aimDist.toFixed(0).padStart(4)}`,
    `쏘기   ${onOff(frame.fire)}  (${counts.shots})`,
    `회피   ${counts.dash}   재주 ${counts.skill}   줍기 ${counts.interact}`,
    `더 보기 ${onOff(input.detailHeld.value)}   메뉴 ${lastMenu || '-'}`,
  ].join('\n');
}

// ── 설정 단추와 메뉴 시험 ────────────────────────────────────────────────────

function toggle(label: string, get: () => boolean, set: (v: boolean) => void): void {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  const sync = (): void => b.setAttribute('aria-pressed', String(get()));
  b.addEventListener('click', () => {
    set(!get());
    sync();
    b.blur();
  });
  sync();
  toggles.appendChild(b);
}

let menuOpen = false;
const cells: HTMLButtonElement[] = [];
for (let i = 0; i < 6; i++) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = String(i + 1);
  b.addEventListener('click', () => {
    cells.forEach((c) => (c.dataset.picked = String(c === b)));
  });
  menuGrid.appendChild(b);
  cells.push(b);
}

function setMenu(open: boolean): void {
  menuOpen = open;
  menu.hidden = !open;
  input.setEnabled(!open);
  if (open) cells[0]!.focus();
  else (document.activeElement as HTMLElement | null)?.blur();
}

function moveFocus(dx: number, dy: number): void {
  const at = Math.max(0, cells.indexOf(document.activeElement as HTMLButtonElement));
  const col = clamp((at % 3) + dx, 0, 2);
  const row = clamp(Math.floor(at / 3) + dy, 0, 1);
  cells[row * 3 + col]!.focus();
}

function onMenuEvent(e: MenuEvent, from: string): void {
  counts.menu++;
  lastMenu = `${e} (${from})`;
  if (e === 'pause') {
    setMenu(!menuOpen);
    return;
  }
  if (!menuOpen) return;
  menuLog.textContent = `${counts.menu}  ${e} · ${from}`;
  if (e === 'back') setMenu(false);
  else if (e === 'ok') (document.activeElement as HTMLElement | null)?.click();
  else moveFocus(e === 'left' ? -1 : e === 'right' ? 1 : 0, e === 'up' ? -1 : e === 'down' ? 1 : 0);
}
input.onMenu(onMenuEvent);

// 화면의 길잡이가 하는 일을 흉내 낸다: 화살표와 Esc 는 화면이 직접 받는다
window.addEventListener('keydown', (ev) => {
  if (!menuOpen || ev.defaultPrevented) return;
  const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const d = dirs[ev.key];
  if (d) {
    ev.preventDefault();
    moveFocus(d[0], d[1]);
  } else if (ev.key === 'Escape') setMenu(false);
});

toggle('알아서 겨누기', () => settings.autoAim, (v) => (settings.autoAim = v));
toggle('알아서 쏘기', () => settings.autoFire, (v) => (settings.autoFire = v));
toggle('메뉴', () => menuOpen, setMenu);
toggle('떨림', () => false, () => input.vibrate(0.8, 220));
if (flag('menu')) setMenu(true);

// ── 돌리기 ───────────────────────────────────────────────────────────────────

let last = performance.now();
let acc = 0;
let shown = 0;

function loop(now: number): void {
  acc += Math.min(0.1, (now - last) / 1000);
  last = now;
  let steps = 0;
  while (acc >= DT && steps < 5) {
    if (!menuOpen) tick();
    acc -= DT;
    steps++;
  }
  if (acc > DT) acc = 0;
  draw(menuOpen ? 1 : acc / DT);
  if (now - shown > 90) {
    shown = now;
    writeReadout();
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// 갈무리·시험용
Object.assign(window, { __input: { input, counts, settings, guest, get frame() { return frame; }, angleDiff } });
