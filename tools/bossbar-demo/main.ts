/**
 * 우두머리 체력바 시연장. http://localhost:5211/tools/bossbar-demo/index.html
 * 게임과 같은 그림(src/render/hud/bossbar.ts)을 HUD 와 같은 자리 셈(layoutHud 의 bossBar 칸)에 그린다.
 *
 * 주소 뒤에 붙이는 값:
 *  skin=ember|frost|ink|feather|gold|shadow   처음 재료
 *  w= h=        그리는 크기 (CSS px, 없으면 창 크기) · dpr= 기기 배율 · uiscale=0.85..1.3 글씨·HUD 배율
 *  busy=1       바쁜 싸움(40초 대본)으로 시작 · reduce=1 번쩍임 줄이기 · panel=0 단추 숨김 · outline=1 자리 테두리
 *  manual=1     저절로 돌지 않는다. window.__bb.advance(초) 로 한 칸씩 (갈무리용)
 */
import '@/styles/fonts.css';
import { createBossBar } from '@/render/hud/bossbar';
import type { BossBarEnv } from '@/render/hud/bossSlot';
import { layoutHud, type Rect } from '@/render/hud/layout';
import { DEFAULT_FONTS, TextPainter, type FontSet } from '@/render/hud/text';
import { alpha, P } from '@/render/palette';
import { FakeBoss, Script, SKINS } from './boss';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number): number => {
  const v = q.get(k);
  const n = v === null || v === '' ? NaN : Number(v);
  return Number.isFinite(n) ? n : d;
};

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const panel = document.getElementById('panel') as HTMLDivElement;
const readout = document.getElementById('readout') as HTMLPreElement;
const g = canvas.getContext('2d')!;

const manual = q.get('manual') === '1';
const outline = q.get('outline') === '1';
let reduce = q.get('reduce') === '1';
let uiScale = num('uiscale', 1);
let busy = q.get('busy') === '1';
if (q.get('panel') === '0') {
  panel.style.display = 'none';
  readout.style.display = 'none';
}

let W = 0;
let H = 0;
let dpr = 1;
let rect: Rect = { x: 0, y: 0, w: 0, h: 0 };
let u = 1;
let bg: HTMLCanvasElement | null = null;

function size(): void {
  W = Math.round(num('w', window.innerWidth));
  H = Math.round(num('h', window.innerHeight));
  dpr = num('dpr', window.devicePixelRatio || 1);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const lay = layoutHud(W, H, { uiScale, boss: true });
  rect = lay.bossBar;
  u = lay.u;
  bg = bakeBackground();
}

/** 싸움 화면의 밤 바닥 비슷한 것 (체력바가 어두운 데서 어떻게 읽히는지 보려고) */
function bakeBackground(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = canvas.width;
  c.height = canvas.height;
  const b = c.getContext('2d')!;
  b.fillStyle = P.night;
  b.fillRect(0, 0, c.width, c.height);
  let s = 7;
  const rnd = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < 520; i++) {
    b.fillStyle = alpha(rnd() < 0.7 ? P.indigo : P.nightDeep, 0.25 + 0.3 * rnd());
    b.beginPath();
    b.ellipse(rnd() * c.width, rnd() * c.height, (4 + 30 * rnd()) * dpr, (2 + 10 * rnd()) * dpr, rnd() * 3, 0, Math.PI * 2);
    b.fill();
  }
  // 바닥에 흩어진 짚 몇 가닥
  b.strokeStyle = alpha(P.ochre, 0.18);
  b.lineWidth = 1.2 * dpr;
  for (let i = 0; i < 140; i++) {
    const x = rnd() * c.width;
    const y = rnd() * c.height;
    const a = rnd() * 3.14;
    const l = (6 + 14 * rnd()) * dpr;
    b.beginPath();
    b.moveTo(x, y);
    b.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    b.stroke();
  }
  return c;
}

const painter = new TextPainter(DEFAULT_FONTS);
const fonts: FontSet = { display: '', read: '', ui: '', num: '' };
function syncFonts(): void {
  fonts.display = painter.family('display');
  fonts.read = painter.family('read');
  fonts.ui = painter.family('ui');
  fonts.num = painter.family('num');
}
syncFonts();

const sounds: string[] = [];
const env: BossBarEnv = {
  rect,
  u: 1,
  dpr: 1,
  uiScale: 1,
  screenW: 0,
  screenH: 0,
  reduceFlash: false,
  painter,
  fonts,
  sfx: (name) => {
    sounds.push(`${(clockT).toFixed(2)}s ${name}`);
    if (sounds.length > 4) sounds.shift();
  },
};

const layer = createBossBar();
const startSkin = SKINS.find((s) => s.key === q.get('skin')) ?? SKINS[0]!;
const boss = new FakeBoss(startSkin);
const script = new Script();
let clockT = 0;
/** 쓰러진 뒤 부적이 다 타면 HUD 처럼 더는 그리지 않는다 */
let gone = false;
let sawBusy = false;
let deadFrames = 0;
const msHist: number[] = [];

function frame(dt: number): void {
  clockT += dt;
  if (busy) script.update(boss, dt);
  boss.update(dt);
  if (!boss.dead) {
    gone = false;
    sawBusy = false;
    deadFrames = 0;
  } else {
    deadFrames++;
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (bg) g.drawImage(bg, 0, 0);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (outline) {
    g.strokeStyle = alpha(P.paper, 0.4);
    g.setLineDash([5, 4]);
    g.lineWidth = 1;
    g.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);
    g.setLineDash([]);
  }
  // HUD 의 자리처럼: 쓰러진 뒤에는 부적이 다 탈 때까지만 (busy)
  if (!gone) {
    env.rect = rect;
    env.u = u;
    env.dpr = dpr;
    env.uiScale = uiScale;
    env.screenW = W;
    env.screenH = H;
    env.reduceFlash = reduce;
    g.save();
    layer.draw(g, boss.state, env, dt);
    g.restore();
    if (layer.busy) sawBusy = true;
    if (boss.dead && deadFrames > 2 && (!layer.busy || deadFrames > 60 * 6)) {
      gone = true;
      layer.reset();
    }
    void sawBusy;
  }
  msHist.push(layer.stats.ms);
  if (msHist.length > 120) msHist.shift();
}

function showReadout(): void {
  let sum = 0;
  let max = 0;
  for (const v of msHist) {
    sum += v;
    if (v > max) max = v;
  }
  const s = boss.state;
  readout.textContent =
    `${s.name} · ${boss.skin.label}\n` +
    `체력 ${(s.hpRatio * 100).toFixed(1)}%  단계 ${s.phase + 1}${s.invuln ? '  무적' : ''}${s.crow !== null ? `  울음 ${(s.crow * 100).toFixed(0)}%` : ''}\n` +
    `그리기 ${(sum / Math.max(1, msHist.length)).toFixed(3)}ms (최대 ${max.toFixed(2)})  입자 ${layer.stats.parts}  굽기 ${layer.stats.bakes}\n` +
    `${busy ? `대본 ${script.t.toFixed(1)}s\n` : ''}${sounds.join('\n')}`;
}

// ── 단추 ──
function group(label: string): HTMLDivElement {
  const d = document.createElement('div');
  d.className = 'group';
  const l = document.createElement('span');
  l.className = 'label';
  l.textContent = label;
  d.appendChild(l);
  panel.appendChild(d);
  return d;
}
function button(parent: HTMLElement, text: string, fn: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = text;
  b.addEventListener('click', fn);
  parent.appendChild(b);
  return b;
}

const gHit = group('피해');
button(gHit, '작게 2%', () => boss.hit(0.02));
button(gHit, '중간 8%', () => boss.hit(0.08));
button(gHit, '크게 22%', () => boss.hit(0.22));
button(gHit, '연타 10번', () => {
  for (let i = 0; i < 10; i++) setTimeout(() => boss.hit(0.01), i * 70);
});
const gHeal = group('회복');
button(gHeal, '+20%', () => boss.heal(0.2));
const gState = group('상태');
button(gState, '단계 넘기기', () => boss.phaseBreak());
const invBtn = button(gState, '무적', () => {
  boss.holdInvuln = !boss.holdInvuln;
  invBtn.setAttribute('aria-pressed', String(boss.holdInvuln));
});
button(gState, '대사', () => boss.say());
button(gState, '쓰러뜨리기', () => boss.kill());
button(gState, '다시 등장', () => boss.intro());
const gCrow = group('울음');
const crowOn = document.createElement('input');
crowOn.type = 'checkbox';
gCrow.appendChild(crowOn);
const crowSlider = document.createElement('input');
crowSlider.type = 'range';
crowSlider.min = '0';
crowSlider.max = '1';
crowSlider.step = '0.01';
crowSlider.value = '0.5';
gCrow.appendChild(crowSlider);
const applyCrow = (): void => {
  boss.crowRate = 0;
  boss.crow = crowOn.checked ? Number(crowSlider.value) : null;
};
crowOn.addEventListener('change', applyCrow);
crowSlider.addEventListener('input', () => {
  crowOn.checked = true;
  applyCrow();
});
const gSkin = group('재료');
const skinBtns: HTMLButtonElement[] = [];
for (const sk of SKINS) {
  const b = button(gSkin, sk.label, () => {
    boss.intro(sk);
    for (const x of skinBtns) x.setAttribute('aria-pressed', String(x === b));
  });
  if (sk === startSkin) b.setAttribute('aria-pressed', 'true');
  skinBtns.push(b);
}
const gMode = group('보기');
const busyBtn = button(gMode, '바쁜 싸움', () => {
  busy = !busy;
  busyBtn.setAttribute('aria-pressed', String(busy));
  if (busy) script.reset();
});
busyBtn.setAttribute('aria-pressed', String(busy));
const reduceBtn = button(gMode, '번쩍임 줄이기', () => {
  reduce = !reduce;
  reduceBtn.setAttribute('aria-pressed', String(reduce));
});
reduceBtn.setAttribute('aria-pressed', String(reduce));
const scaleIn = document.createElement('input');
scaleIn.type = 'range';
scaleIn.min = '0.85';
scaleIn.max = '1.3';
scaleIn.step = '0.05';
scaleIn.value = String(uiScale);
scaleIn.title = '글씨·HUD 배율';
scaleIn.addEventListener('input', () => {
  uiScale = Number(scaleIn.value);
  size();
});
gMode.appendChild(scaleIn);

// ── 돌리기 ──
async function boot(): Promise<void> {
  await Promise.all(
    ["900 16px 'Cheotdak Display'", "700 16px 'Cheotdak Read'", "600 16px 'Cheotdak UI'"].map((f) => document.fonts.load(f, '0닭').catch(() => [])),
  );
  painter.invalidate();
  syncFonts();
  size();
  // 갈무리(manual)에서도 창 크기를 바꾸면 따라간다 (싸우는 중에 창을 끄는 경우를 보려고)
  window.addEventListener('resize', size);
  if (!manual) {
    let last = performance.now();
    const loop = (t: number): void => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      frame(dt);
      showReadout();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  } else {
    frame(0);
  }
}

// ── 갈무리와 재기 (자동 점검 스크립트가 부른다) ──
let sheet: HTMLCanvasElement | null = null;
let sheetG: CanvasRenderingContext2D | null = null;
let sheetRow = 0;
let crop: Rect = { x: 0, y: 0, w: 0, h: 0 };

const api = {
  ready: false,
  boss,
  layer,
  script,
  rect: (): Rect => rect,
  /** 고정 간격으로 시간을 보낸다 (기본 1/120초씩) */
  advance(seconds: number, step = 1 / 120): void {
    let left = seconds;
    while (left > 1e-6) {
      const d = Math.min(step, left);
      frame(d);
      left -= d;
    }
    showReadout();
  },
  setBusy(on: boolean): void {
    busy = on;
    if (on) script.reset();
  },
  setReduce(on: boolean): void {
    reduce = on;
  },
  skin(key: string): void {
    const sk = SKINS.find((s) => s.key === key);
    if (sk) boss.intro(sk);
  },
  /** 체력바 둘레를 rows 칸짜리 한 장에 차례로 모은다 */
  sheetBegin(rows: number, padX = 30, padTop = 26, padBottom = 40): void {
    crop = { x: Math.max(0, rect.x - padX), y: Math.max(0, rect.y - padTop), w: rect.w + padX * 2, h: rect.h + padTop + padBottom };
    sheet = document.createElement('canvas');
    sheet.width = Math.round(crop.w * dpr);
    sheet.height = Math.round(crop.h * dpr) * rows;
    sheetG = sheet.getContext('2d')!;
    sheetRow = 0;
  },
  sheetGrab(label: string): void {
    if (!sheet || !sheetG) return;
    const h = Math.round(crop.h * dpr);
    const y = sheetRow * h;
    sheetG.drawImage(canvas, crop.x * dpr, crop.y * dpr, crop.w * dpr, crop.h * dpr, 0, y, sheet.width, h);
    sheetG.fillStyle = alpha(P.paper, 0.85);
    sheetG.font = `${11 * dpr}px ${fonts.ui}`;
    sheetG.fillText(label, 4 * dpr, y + 12 * dpr);
    sheetG.fillStyle = alpha(P.paper, 0.25);
    sheetG.fillRect(0, y + h - 1, sheet.width, 1);
    sheetRow++;
  },
  sheetEnd(): string {
    const url = sheet ? sheet.toDataURL('image/png') : '';
    sheet = null;
    sheetG = null;
    return url;
  },
  /**
   * 대본을 처음부터 n 프레임(1/60초씩) 돌리며 잰다.
   * draw = 체력바 draw 의 CPU 시간, frame = 바닥 + 체력바 + 래스터 마침, base = 바닥 + 래스터 마침
   */
  /** n 프레임을 재어 본다. still 이면 대본 없이 지금 모습 그대로 */
  bench(n: number, still = false): { draw: number[]; frame: number[]; base: number[]; parts: number } {
    const flush = (): void => {
      g.getImageData(0, 0, 1, 1);
    };
    const wasBusy = busy;
    busy = !still;
    if (!still) script.reset();
    const draw: number[] = [];
    const fr: number[] = [];
    const base: number[] = [];
    let peak = 0;
    for (let i = 0; i < n; i++) {
      const t0 = performance.now();
      frame(1 / 60);
      flush();
      const t1 = performance.now();
      draw.push(layer.stats.ms);
      fr.push(t1 - t0);
      if (layer.stats.parts > peak) peak = layer.stats.parts;
      // 같은 바닥만 그리고 마치는 데 드는 시간
      const t2 = performance.now();
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (bg) g.drawImage(bg, 0, 0);
      flush();
      base.push(performance.now() - t2);
    }
    busy = wasBusy;
    return { draw, frame: fr, base, parts: peak };
  },
};
Object.assign(window, { __bb: api });

void boot().then(() => {
  api.ready = true;
});
