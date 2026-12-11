/**
 * 우두머리 여섯(새벽잡이 · 알할멈 · 반반 · 가마솥 · 달걀귀신 · 무정란)의 생김새와 덧그림.
 *
 * BOSS_LOOKS 는 docs/plan/bosses.md 2–7장의 look 줄을 그대로 옮긴 것이다. 우두머리 콘텐츠(BossDef.look)는 이것을 베껴 간다.
 * 몸은 렌더러처럼 구운 장의 시각(frameTime)으로 그리고, 덧그림은 렌더러와 같은 변환(발 = 원점, 왼쪽은 뒤집기)으로 얹는다.
 *
 * 주소 인자:  boss=gamasot          그 우두머리만
 *            view=sheet|big|crowd  단계표(제 크기) · 세 배 · 무리 속
 *            bounds=1              덧그림이 약속한 자리(점선)
 */
import { hash01 } from '@/core/math';
import { createSpriteBank } from '@/render/bake';
import type { Anim, ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import type { BossOverlayRig } from '@/render/rigs/api';
import { animFrame, chickenBounds, drawChicken, frameTime } from '@/render/rigs/chicken';
import { bossOverlays } from '@/render/rigs/index';
import { kit } from '@/render/rigs/kit';
import { CAST } from '../cast';
import { cap, loopTime, makeStage, shadow, shadowRadius } from '../lib';
import type { GallerySection, Stage } from '../lib';

/** 우두머리 콘텐츠가 BossDef.look 에 옮겨 적을 생김새 */
export const BOSS_LOOKS = {
  saebyeokjabi: {
    body: 'rooster',
    size: 132,
    palette: { body: P.henRust, wing: P.henBlack, tail: P.henBlack, mark: P.henBlack },
    comb: 'crown',
    wattle: true,
    tail: 'sickle',
    eye: 'angry',
    beak: 'hook',
    pattern: 'laced',
    extras: [{ kind: 'spurs', amount: 0.8 }],
    aura: { kind: 'dawn', color: P.dawn },
    gait: 0.5,
  },
  alhalmeom: {
    body: 'fat',
    size: 150,
    palette: { body: P.henCream, wing: P.henBrown, tail: P.henBrown, mark: P.paperShade },
    comb: 'droop',
    wattle: true,
    tail: 'stub',
    eye: 'sleepy',
    beak: 'short',
    pattern: 'speckled',
    extras: [{ kind: 'scarf', color: P.paperAged }, { kind: 'eggBelt' }, { kind: 'sack', amount: 0.7 }],
    gait: 0.15,
  },
  banban: {
    body: 'hen',
    size: 118,
    palette: { body: P.glaze, wing: P.cinnabar, tail: P.persimmon, mark: P.batter },
    comb: 'single',
    wattle: true,
    tail: 'fan',
    eye: 'crazed',
    beak: 'short',
    pattern: 'glaze',
    gait: 0.8,
  },
  gamasot: {
    body: 'fat',
    size: 170,
    palette: { body: P.henBlack, wing: P.ashDark, tail: P.ashDark, mark: P.cinnabar },
    comb: 'none',
    tail: 'none',
    eye: 'glow',
    beak: 'none',
    pattern: 'charred',
    aura: { kind: 'glow', color: P.persimmon },
    gait: 0.1,
  },
  dalgyalgwisin: {
    body: 'ghost',
    size: 132,
    palette: { body: P.henWhite, wing: P.paper, tail: P.ash, mark: P.inkSoft },
    comb: 'none',
    tail: 'long',
    eye: 'none',
    beak: 'none',
    pattern: 'solid',
    aura: { kind: 'shadow', color: P.inkSoft },
    gait: 0.2,
  },
  mujeongran: {
    body: 'egg',
    size: 210,
    palette: { body: P.bone, wing: P.paperShade, tail: P.paperShade, mark: P.ash },
    comb: 'none',
    tail: 'none',
    eye: 'none',
    beak: 'none',
    pattern: 'speckled',
    gait: 0,
  },
} satisfies Record<string, ChickenLook>;

export type BossArtAId = keyof typeof BOSS_LOOKS;

interface Shot {
  label: string;
  anim: Anim;
  /** 정해 두면 그 시각, 아니면 흐르는 시간 */
  at?: number;
  charge?: number;
  /** 정해 두면 그 단계, 아니면 마지막 단계 */
  phase?: number;
  flash?: number;
}

interface BossSheet {
  id: BossArtAId;
  name: string;
  phases: number;
  /** 단계표에 세우는 공격 자세 */
  attack: Shot;
  /** 덧그림이 신호로 쓰는 동작들 */
  signals: Shot[];
}

const SHEETS: readonly BossSheet[] = [
  {
    id: 'saebyeokjabi',
    name: '새벽잡이',
    phases: 2,
    attack: { label: '전조(긁기 셋)', anim: 'windup', at: 0.8 },
    signals: [
      { label: '걷기', anim: 'walk' },
      { label: '긁기 하나', anim: 'windup', at: 0.12 },
      { label: '긁기 둘', anim: 'windup', at: 0.42 },
      { label: '울음 0.3', anim: 'crow', charge: 0.3 },
      { label: '울음 0.7', anim: 'crow', charge: 0.7 },
      { label: '울음 1', anim: 'crow', charge: 1 },
      { label: '기절', anim: 'stun' },
      { label: '돌진', anim: 'attack', at: 0.4 },
    ],
  },
  {
    id: 'alhalmeom',
    name: '알할멈',
    phases: 3,
    attack: { label: '전조(알)', anim: 'windup', at: 0.5 },
    signals: [
      { label: '걷기', anim: 'walk' },
      { label: '숨 고르기 0', anim: 'stun', phase: 0 },
      { label: '숨 고르기 2', anim: 'stun', phase: 2 },
      { label: '던지기', anim: 'attack', at: 0.12 },
      { label: '부르기', anim: 'crow', charge: 0 },
      { label: '번쩍', anim: 'idle', flash: 1 },
    ],
  },
  {
    id: 'banban',
    name: '반반',
    phases: 3,
    attack: { label: '솔질', anim: 'attack', at: 0.1 },
    signals: [
      { label: '걷기 0', anim: 'walk', phase: 0 },
      { label: '걷기 2', anim: 'walk', phase: 2 },
      { label: '담그기 0', anim: 'windup', at: 0.5, phase: 0 },
      { label: '담그기 1', anim: 'windup', at: 0.5, phase: 1 },
      { label: '담그기 2', anim: 'windup', at: 0.5, phase: 2 },
      { label: '솔 떨굼', anim: 'stun' },
      { label: '울음', anim: 'crow', charge: 0.6 },
    ],
  },
  {
    id: 'gamasot',
    name: '가마솥',
    phases: 2,
    attack: { label: '구르기', anim: 'attack', at: 0.6 },
    signals: [
      { label: '걷기', anim: 'walk' },
      { label: '국자', anim: 'windup', at: 0.5 },
      { label: '끓음 0.2', anim: 'crow', charge: 0.2, phase: 0 },
      { label: '끓음 0.6', anim: 'crow', charge: 0.6, phase: 0 },
      { label: '끓음 1', anim: 'crow', charge: 1, phase: 1 },
      { label: '김 빠짐', anim: 'stun' },
    ],
  },
  {
    id: 'dalgyalgwisin',
    name: '달걀귀신',
    phases: 3,
    attack: { label: '소매 들기', anim: 'windup', at: 0.5 },
    signals: [
      { label: '들켰다 0', anim: 'stun', phase: 0 },
      { label: '들켰다 2', anim: 'stun', phase: 2 },
      { label: '가라앉기', anim: 'burrow', at: 0.5 },
      { label: '솟기', anim: 'spawn', at: 0.5 },
      { label: '떠가기', anim: 'walk' },
    ],
  },
  {
    id: 'mujeongran',
    name: '무정란',
    phases: 3,
    attack: { label: '벌어짐', anim: 'windup', at: 0.5 },
    signals: [
      { label: '울림 0.3', anim: 'crow', charge: 0.3, phase: 1 },
      { label: '울림 0.8', anim: 'crow', charge: 0.8, phase: 1 },
      { label: '기울기', anim: 'stun', phase: 1 },
      { label: '쓰러짐 1.2', anim: 'spawn', at: 1.2, phase: 2 },
      { label: '쓰러짐 2.6', anim: 'spawn', at: 2.6, phase: 2 },
      { label: '쓰러짐 3.5', anim: 'spawn', at: 3.5, phase: 2 },
    ],
  },
];

/** 덧그림 파일이 내보낸 "몸 둘레 밖으로 더 쓰는 자리" */
type Reach = readonly [number, number, number, number];
const reachModules = import.meta.glob<{ reach?: Reach }>('/src/render/rigs/bosses/*.ts', { eager: true });
function reachOf(id: string): Reach {
  for (const [path, mod] of Object.entries(reachModules)) if (path.endsWith(`/${id}.ts`) && mod.reach) return mod.reach;
  return [0, 0, 0, 0];
}

/** 한 칸의 시간: 고정 시각이 있으면 그것, 아니면 동작에 맞게 되풀이 */
function timeOf(shot: Shot, t: number): number {
  return shot.at ?? loopTime(shot.anim, t);
}

/**
 * 렌더러(layers/entities.ts)와 같은 순서와 변환으로 우두머리 하나를 그린다. (x, y) = 발, 기기 픽셀.
 * s = 월드 1 이 기기 몇 픽셀인가. 몸은 구운 장과 같은 시각으로 그린다.
 */
function drawBoss(g: CanvasRenderingContext2D, look: ChickenLook, rig: BossOverlayRig | undefined, shot: Shot, t: number, phase: number, x: number, y: number, s: number, facing: 1 | -1, bounds: boolean): void {
  const at = timeOf(shot, t);
  const X = Math.round(x);
  const Y = Math.round(y);
  const pose = { anim: shot.anim, t: at, facing, flash: shot.flash ?? 0, charge: shot.charge ?? 0 };
  g.setTransform(s, 0, 0, s, X, Y);
  if (shot.anim !== 'burrow') shadow(g, 0, 0, shadowRadius(look));
  g.setTransform(s * facing, 0, 0, s, X, Y);
  rig?.under?.(g, look, pose, kit, phase);
  g.setTransform(s * facing, 0, 0, s, X, Y);
  drawChicken(g, look, { anim: shot.anim, t: frameTime(look, shot.anim, animFrame(look, shot.anim, at)), facing: 1, flash: shot.flash ?? 0 });
  g.setTransform(s * facing, 0, 0, s, X, Y);
  rig?.over?.(g, look, pose, kit, phase);
  if (bounds) {
    const b = chickenBounds(look);
    const r = reachOf(idOf(look));
    const z = look.size;
    g.setLineDash([4 / s, 4 / s]);
    g.strokeStyle = P.vermilion;
    g.lineWidth = 1 / s;
    g.strokeRect(b.x0 - r[0] * z, b.y0 - r[2] * z, b.x1 - b.x0 + (r[0] + r[1]) * z, b.y1 - b.y0 + (r[2] + r[3]) * z);
    g.setLineDash([]);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
}

function idOf(look: ChickenLook): BossArtAId {
  for (const id of Object.keys(BOSS_LOOKS) as BossArtAId[]) if (BOSS_LOOKS[id] === look) return id;
  return 'saebyeokjabi';
}

function night(s: Stage, light: boolean): void {
  const { g } = s;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = P.night;
  g.fillRect(0, 0, s.canvas.width, s.canvas.height);
  if (!light) return;
  // 밤손님 둘레의 빛: 평평한 두 겹(crowd 장과 같다)
  const cx = (s.w / 2) * s.dpr;
  const cy = (s.h / 2) * s.dpr;
  g.fillStyle = '#18223a';
  g.beginPath();
  g.arc(cx, cy, 250 * s.dpr, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#222f4e';
  g.beginPath();
  g.arc(cx, cy, 170 * s.dpr, 0, Math.PI * 2);
  g.fill();
}

interface Cell {
  shot: Shot;
  facing: 1 | -1;
  phase: number;
  label?: string;
}

/** 칸 크기: 몸과 덧그림이 들어갈 만큼(기운의 햇살 끝은 옆 칸으로 조금 넘어가도 둔다) */
function cellOf(look: ChickenLook, zoom: number): { w: number; up: number; down: number } {
  const z = look.size * zoom;
  const wide = look.body === 'fat' || look.body === 'egg' ? 1.75 : 2.05;
  return { w: Math.ceil(z * wide), up: Math.ceil(z * 1.62) + 16, down: Math.ceil(z * 0.36) };
}

/** 칸을 줄지어 세운 판. rows = 줄마다 [이름, 칸들] */
function mountGrid(host: HTMLElement, title: string, look: ChickenLook, rig: BossOverlayRig | undefined, rows: [string, Cell[]][], dpr: number, zoom: number, bounds: boolean): (t: number) => void {
  const c = cellOf(look, zoom);
  const cols = Math.max(...rows.map(([, cells]) => cells.length));
  const rowH = c.up + c.down;
  const s = makeStage(host, cols * c.w + 20, rows.length * rowH + 24, dpr);
  cap(s, title, 8, 4, 'head');
  rows.forEach(([name, cells], r) => {
    cap(s, name, 8, 24 + r * rowH + 2, 'dim');
    cells.forEach((cell, i) => {
      if (cell.label) cap(s, cell.label, 20 + i * c.w + c.w / 2, 24 + r * rowH + 2, 'dim center');
    });
  });
  return (t) => {
    night(s, false);
    rows.forEach(([, cells], r) => {
      const feet = (24 + r * rowH + c.up) * dpr;
      cells.forEach((cell, i) => drawBoss(s.g, look, rig, cell.shot, t, cell.phase, (20 + i * c.w + c.w / 2) * dpr, feet, zoom * dpr, cell.facing, bounds));
    });
  };
}

/** 단계마다 가만히 · 공격 자세를 양쪽으로 */
function phaseRows(sheet: BossSheet): [string, Cell[]][] {
  const idle: Shot = { label: '가만히', anim: 'idle' };
  const rows: [string, Cell[]][] = [];
  for (let p = 0; p < sheet.phases; p++) {
    rows.push([
      `단계 ${p}`,
      [
        { shot: idle, facing: 1, phase: p, label: p === 0 ? '가만히 →' : undefined },
        { shot: idle, facing: -1, phase: p, label: p === 0 ? '가만히 ←' : undefined },
        { shot: sheet.attack, facing: 1, phase: p, label: p === 0 ? `${sheet.attack.label} →` : undefined },
        { shot: sheet.attack, facing: -1, phase: p, label: p === 0 ? `${sheet.attack.label} ←` : undefined },
      ],
    ]);
  }
  return rows;
}

/** 덧그림이 신호로 쓰는 동작들 */
function signalRows(sheet: BossSheet, perRow: number): [string, Cell[]][] {
  const rows: [string, Cell[]][] = [];
  sheet.signals.forEach((sig, i) => {
    if (i % perRow === 0) rows.push(['신호', []]);
    rows[rows.length - 1]![1].push({ shot: sig, facing: i % 2 ? -1 : 1, phase: sig.phase ?? sheet.phases - 1, label: sig.label });
  });
  return rows;
}

interface Extra {
  x: number;
  y: number;
  member: number;
  flip: boolean;
  phase: number;
  anim: Anim;
}

/** 무리 속: 우두머리 하나와 흔한 닭 서른, 실제 크기 */
function mountCrowd(host: HTMLElement, sheet: BossSheet, dpr: number, bank: ReturnType<typeof createSpriteBank>, phaseQ: number | null): (t: number) => void {
  const look = BOSS_LOOKS[sheet.id];
  const rig = bossOverlays[sheet.id];
  const W = 760;
  const H = 470;
  const s = makeStage(host, W, H, dpr);
  const pool = CAST.filter((c) => c.look.size <= 48);
  const birds: Extra[] = [];
  const seed = sheet.id.length * 31;
  for (let i = 0; i < 30; i++) {
    const a = hash01(seed + i * 5 + 1) * Math.PI * 2;
    const d = 120 + hash01(seed + i * 5 + 2) * 230;
    const special: Anim[] = ['windup', 'crow', 'attack', 'stun'];
    birds.push({
      x: W / 2 + Math.cos(a) * d * 1.3,
      y: H / 2 + 40 + Math.sin(a) * d * 0.62,
      member: Math.floor(hash01(seed + i * 5 + 3) * pool.length),
      flip: hash01(seed + i * 5 + 4) < 0.5,
      phase: hash01(seed + i * 5 + 5) * 3,
      anim: i % 5 === 0 ? special[(i / 5) % special.length]! : 'walk',
    });
  }
  void bank.prewarm(pool.map((c) => c.look));
  const phase = phaseQ ?? sheet.phases - 1;
  cap(s, `${sheet.name} · 무리 속 · 단계 ${phase}`, 8, 4, 'head');
  const bossY = H / 2 + 40 + look.size * 0.3;
  const sorted = [...birds, null].sort((a, b) => (a ? a.y : bossY) - (b ? b.y : bossY));
  return (t) => {
    night(s, true);
    const { g } = s;
    const beat = Math.floor(t / 2.2) % 4;
    const bossShot: Shot = beat === 2 ? sheet.attack : { label: '', anim: beat === 0 ? 'walk' : 'idle' };
    for (const b of sorted) {
      if (b === null) {
        drawBoss(g, look, rig, bossShot, t % 2.2, phase, (W / 2) * dpr, bossY * dpr, dpr, beat % 2 ? 1 : -1, false);
        continue;
      }
      const m = pool[b.member]!.look;
      const at = b.anim === 'windup' ? (t + b.phase) % 1.2 : b.anim === 'attack' ? (t + b.phase) % 0.8 : t + b.phase;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      shadow(g, Math.round(b.x), Math.round(b.y), shadowRadius(m));
      const f = bank.chicken(m, b.anim, at);
      g.translate(Math.round(b.x), Math.round(b.y));
      if (b.flip) g.scale(-1, 1);
      g.drawImage(f.img, -f.ax, -f.ay, f.w, f.h);
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
  };
}

export const section: GallerySection = {
  id: 'boss-art-a',
  title: '우두머리 ①',
  hint: '새벽잡이 · 알할멈 · 반반 · 가마솥 · 달걀귀신 · 무정란. ?boss=<id> &view=sheet|big|crowd &bounds=1',
  order: 80,
  mount(host, env) {
    const only = env.query.get('boss');
    const view = env.query.get('view');
    const bounds = env.query.get('bounds') === '1';
    const phaseQ = env.query.has('phase') ? Number(env.query.get('phase')) : null;
    const bank = createSpriteBank(env.dpr);
    const painters: ((t: number) => void)[] = [];
    const zoom = env.query.has('zoom') ? Number(env.query.get('zoom')) : 1;
    for (const sheet of SHEETS) {
      if (only && only !== sheet.id) continue;
      const look = BOSS_LOOKS[sheet.id];
      const rig = bossOverlays[sheet.id];
      if (!view || view === 'sheet') {
        // 신호 줄은 화면 너비에 맞춰 접는다
        const avail = Math.max(600, (host.clientWidth || window.innerWidth) - 40);
        const perRow = Math.max(4, Math.floor(avail / cellOf(look, zoom).w));
        const rows = [...phaseRows(sheet), ...signalRows(sheet, perRow)];
        painters.push(mountGrid(host, `${sheet.name} · ${zoom === 1 ? '제 크기' : `${zoom} 배`}`, look, rig, rows, env.dpr, zoom, bounds));
      }
      if (!view || view === 'big') painters.push(mountGrid(host, `${sheet.name} · 세 배`, look, rig, phaseRows(sheet), env.dpr, 3, bounds));
      if (!view || view === 'crowd') painters.push(mountCrowd(host, sheet, env.dpr, bank, phaseQ));
    }
    return (t) => {
      for (const paint of painters) paint(t);
    };
  },
};
