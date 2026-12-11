/**
 * 몸 있는 것들: 그림자, 줍는 것, 소품, 닭, 밤손님, 아군.
 *
 * 닭은 구운 그림을 정수 자리에 그대로 찍는다(그림자까지 한 장에, 왼쪽을 볼 때는 뒤집어 둔 그림).
 * 우두머리와 큰 닭은 그림 창고가 한 장에 그때그때 다시 그려 주는 것을 찍고, 덧그림만 리그로 바로 그린다.
 * 밤손님과 아군은 몸마다 한 장(셀)을 두고 자세가 눈에 띄게 달라질 때만 다시 그린다 — 먹선 리그는 한 번 그리는
 * 값이 구운 그림 수십 장을 찍는 값이라, 프레임마다 그리면 닭 삼백 마리보다 밤손님 여덟이 더 무겁다.
 * 발 높이 순으로 그려서 앞에 선 것이 뒤에 선 것을 가린다.
 */
import { clamp01, TAU } from '@/core/math';
import { isCompanion } from '@/sim/boss';
import { Affixes, Bosses, Characters } from '@/sim/registry';
import type { Ally, Enemy, Player, Prop, WorldView } from '@/sim/types';
import type { Camera } from '../camera';
import { LAYER, type RenderLayer } from '../fx/api';
import type { ChickenLook, ChickenPose, CreaturePose } from '../look';
import { P } from '../palette';
import type { AllyRig, CreatureRig, PropRig, SpriteFrame } from '../rigs/api';
import { fallbackAlly, fallbackCreature, fallbackHeld, fallbackProp, warnMissing } from './fallback';
import { creatureRigName, FOOT, heldRigName, Kind, propRigName, type Shared } from './shared';
import { freeze, idPhase, imgH, imgW, makeCanvas, release, type Sprite } from './util';

type G = CanvasRenderingContext2D;

/** 큰 닭은 굽지 않고 바로 그린다 */
const LIVE_SIZE = 96;
/** 화상·독의 틱에 큰 닭을 비추는 옅은 번쩍임의 세기 (맞은 번쩍임은 1) */
const DOT_FLASH = 0.3;
const GHOST_LIFE = 0.24;
const GHOST_GAP = 0.034;

interface Ghost {
  x: number;
  fy: number;
  t: number;
}

interface PropSprite {
  img: Sprite;
  ox: number;
  oy: number;
}

/** 그림자를 같이 구운 닭 한 장. (x − ox, y − oy) 에 찍으면 발이 (x, y) 에 온다 */
interface Body {
  img: Sprite;
  ox: number;
  oy: number;
}

/**
 * 배율이 붙은 닭(대장, 수식어)은 크기만 바꾼 생김새로 따로 굽는다. 구운 그림을 늘려 찍으면 먹선이 뭉개지고
 * 정수 자리에 찍는 빠른 길도 못 탄다. 배율은 4% 단위로 묶어 장 수가 끝없이 늘지 않게 한다.
 */
const SCALE_STEP = 25;
const SCALES_PER_LOOK = 8;
const sized = new WeakMap<ChickenLook, Map<number, ChickenLook>>();

function sizedLook(look: ChickenLook, scale: number): ChickenLook | null {
  const q = Math.round(scale * SCALE_STEP);
  if (q === SCALE_STEP) return look;
  let set = sized.get(look);
  if (!set) {
    set = new Map();
    sized.set(look, set);
  }
  let l = set.get(q);
  if (!l) {
    if (set.size >= SCALES_PER_LOOK) return null;
    l = { ...look, size: (look.size * q) / SCALE_STEP };
    set.set(q, l);
  }
  return l;
}

/**
 * 밤손님·아군의 몸 한 장. 원점(발)이 (ox, oy) 에 온다. 보는 쪽까지 구워 두어 찍을 때는 변환이 없다.
 * 칸의 크기는 키에서 어림한다: 좌우로 키×1.5 + 22(꼬리, 회피로 늘어난 몸, 누운 몸), 위로 키×1.2 + 14, 아래로 12.
 * 지금 리그들을 온갖 자세로 재 보면 좌우 56 · 위 49 · 아래 6 이 가장 크다. 칸을 넘는 리그는 개발 중에 알린다.
 */
interface Cel {
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  ox: number;
  oy: number;
  rig: CreatureRig | AllyRig;
  scale: number;
  /** 그려 둔 자세의 이름표. 같으면 다시 그리지 않는다 */
  key: number;
  seen: number;
}

/**
 * 셀이 바뀌는 빠르기(초당 장 수): [움직일 때, 가만히 있을 때]. 닭의 구운 장(걷기 한 바퀴 8장)과 같은 결이다.
 * 아군은 곁다리라 더 성기게 둔다.
 */
const CEL_FPS_GUEST: readonly [number, number] = [20, 10];
const CEL_FPS_ALLY: readonly [number, number] = [12, 8];
const celChecked = new Map<object, number>();

/** 그림자 구운 닭 그림을 다 합쳐 이만큼(픽셀)까지 둔다 */
const BODY_BUDGET = 14_000_000;

export interface EntityLayers {
  shadows: RenderLayer;
  entities: RenderLayer;
  /** 싸움터나 그림 창고가 바뀌었을 때: 구워 둔 그림과 잔상을 비운다 */
  reset(): void;
}

export function createEntityLayers(sh: Shared): EntityLayers {
  const propSprites = new Map<string, PropSprite>();
  const bodiesR = new Map<CanvasImageSource, Body>();
  const bodiesL = new Map<CanvasImageSource, Body>();
  let bodyPixels = 0;
  const ghosts = new Map<number, Ghost[]>();
  const ghostClock = new Map<number, number>();
  const chickenPose: ChickenPose = { anim: 'idle', t: 0, facing: 1, flash: 0, charge: 0 };
  const creaturePose: CreaturePose = { t: 0, move: 0, aim: 0, facing: 1, dash: 0, hurt: 0, downed: false, recoil: 0 };
  const celPose: CreaturePose = { t: 0, move: 0, aim: 0, facing: 1, dash: 0, hurt: 0, downed: false, recoil: 0 };
  const playerCels = new Map<number, Cel>();
  const allyCels = new Map<number, Cel>();

  /**
   * 이 몸의 지금 자세를 담은 셀. 시간은 장 단위로, 나머지는 몇 단계로 묶어서 같은 장이면 그대로 돌려준다.
   * 자리는 프레임마다 매끄럽게 움직이고(찍는 쪽), 연장은 따로 바로 그리므로 조준은 굼뜨지 않다.
   * recoilSteps = 0 이면 반동을 자세에 넣지 않는다(연사할 때마다 다시 그리지 않게 — 밤손님의 반동은 찍는 자리로 낸다).
   */
  function celOf(
    cels: Map<number, Cel>,
    id: number,
    rig: CreatureRig | AllyRig,
    pose: CreaturePose,
    s: number,
    recoilSteps: number,
    rate: readonly [number, number],
  ): Cel {
    let c = cels.get(id);
    if (!c || c.rig !== rig || c.scale !== s) {
      const hw = Math.ceil((rig.height * 1.5 + 22) * s);
      const up = Math.ceil((rig.height * 1.2 + 14) * s);
      const canvas = makeCanvas(hw * 2, up + Math.ceil(12 * s));
      c = { canvas, g: canvas.getContext('2d')!, ox: hw, oy: up, rig, scale: s, key: -1, seen: 0 };
      cels.set(id, c);
    }
    c.seen = sh.frame;
    const busy = pose.move > 0.05 || pose.dash > 0;
    const fps = busy ? rate[0] : rate[1];
    const tq = Math.floor(pose.t * fps);
    const mq = Math.round(clamp01(pose.move) * 4);
    const aq = Math.round(Math.sin(pose.aim) * 4) + 4;
    const dq = pose.dash > 0 ? Math.ceil(clamp01(pose.dash) * 8) : 0;
    const hq = Math.ceil(clamp01(pose.hurt) * 5);
    const rq = recoilSteps > 0 ? Math.ceil(clamp01(pose.recoil) * recoilSteps) : 0;
    // 아군의 남은 수명: 1초 아래만 1/8초 단위로 가른다 (다 돌아 가는 팽이가 비틀거리는 것 따위)
    const life = pose.life;
    const lq = life !== undefined && life < 1 ? 1 + Math.floor(clamp01(life) * 8) : 0;
    const key =
      ((((((((tq * 2 + (busy ? 1 : 0)) * 5 + mq) * 9 + aq) * 9 + dq) * 6 + hq) * 4 + rq) * 2 + (pose.downed ? 1 : 0)) * 2 + (pose.facing > 0 ? 1 : 0)) * 10 + lq;
    if (key === c.key) return c;
    c.key = key;
    const q = celPose;
    q.t = tq / fps;
    q.move = mq / 4;
    q.aim = Math.asin((aq - 4) / 4);
    q.facing = pose.facing;
    q.dash = dq / 8;
    q.hurt = hq / 5;
    q.recoil = recoilSteps > 0 ? rq / recoilSteps : 0;
    q.downed = pose.downed;
    q.life = lq > 0 ? (lq - 1) / 8 : life;
    const cg = c.g;
    cg.setTransform(1, 0, 0, 1, 0, 0);
    cg.clearRect(0, 0, c.canvas.width, c.canvas.height);
    cg.setTransform(s * pose.facing, 0, 0, s, c.ox, c.oy);
    rig.draw(cg, q, sh.kit);
    if (import.meta.env?.DEV) checkCel(c);
    return c;
  }

  /** 개발 중: 그림이 칸의 가장자리에 닿으면(잘렸을 수 있다) 한 번 알린다. 리그마다 처음 몇십 장만 본다 */
  let edgeProbe: CanvasRenderingContext2D | null = null;
  function checkCel(c: Cel): void {
    const n = celChecked.get(c.rig) ?? 0;
    if (n < 0 || n >= 24) return;
    celChecked.set(c.rig, n + 1);
    const w = c.canvas.width;
    const h = c.canvas.height;
    // 네 가장자리만 작은 판에 옮겨서 읽는다 (셀을 직접 읽으면 셀이 느린 길로 빠진다)
    if (!edgeProbe || edgeProbe.canvas.width < w + 2 || edgeProbe.canvas.height < h) {
      edgeProbe = makeCanvas(w + 2, Math.max(h, 2)).getContext('2d', { willReadFrequently: true })!;
    }
    const pg = edgeProbe;
    pg.clearRect(0, 0, pg.canvas.width, pg.canvas.height);
    pg.drawImage(c.canvas, 0, 0, w, 1, 0, 0, w, 1);
    pg.drawImage(c.canvas, 0, h - 1, w, 1, 0, 1, w, 1);
    pg.drawImage(c.canvas, 0, 0, 1, h, w, 0, 1, h);
    pg.drawImage(c.canvas, w - 1, 0, 1, h, w + 1, 0, 1, h);
    const data = pg.getImageData(0, 0, w + 2, Math.max(h, 2)).data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i]! > 16) {
        celChecked.set(c.rig, -1);
        console.warn('[render] 리그의 그림이 셀 칸을 넘는다 (키에 비해 너무 넓거나 높다):', c.rig);
        return;
      }
    }
  }

  // ── 그림자와 줍는 것 ──────────────────────────────────────────────────────

  function drawShadows(g: G, world: WorldView, cam: Camera, alpha: number): void {
    g.setTransform(1, 0, 0, 1, 0, 0);
    const s = cam.scale;
    const items = sh.scene.items;
    for (let i = 0; i < items.length; i++) {
      const it = items[i]!;
      let r: number;
      if (it.kind === Kind.Enemy) {
        const e = it.ref as Enemy;
        if (e.elite || e.affixes.length > 0) drawAura(g, e, cam.dx(it.x), cam.dy(it.fy), s);
        // 땅을 딛고 선 닭의 그림자는 몸 그림에 같이 구워 둔다(한 번에 찍으려고). 여기서는 떠 있는 닭만
        if (!e.flying || e.spawnT > 0.3) continue;
        r = e.radius * 0.7;
      } else if (it.kind === Kind.Player) {
        const p = it.ref as Player;
        r = p.radius * 0.92;
        drawFootRing(g, p, cam.dx(it.x), cam.dy(it.fy), s);
      } else if (it.kind === Kind.Ally) {
        r = (it.ref as Ally).radius * 0.8;
      } else {
        continue; // 소품의 그림자는 소품 그림에 같이 구워져 있다
      }
      const img = sh.shadows.get(r * s);
      g.drawImage(img, cam.dx(it.x) - (img.width >> 1), cam.dy(it.fy) - (img.height >> 1));
    }

    // 줍는 것: 바닥에 놓인 것이라 몸들보다 먼저 그린다
    const v = cam.view;
    const ps = world.pickups;
    const t = sh.time;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]!;
      if (p.dead) continue;
      const x = p.px + (p.x - p.px) * alpha;
      const y = p.py + (p.y - p.py) * alpha;
      if (x < v.x0 - 24 || x > v.x1 + 24 || y < v.y0 - 24 || y > v.y1 + 40) continue;
      const sp = sh.pickups.get(p.kind, p.value, s);
      // 떨어질 때 한 번 튀고, 그다음엔 가만히 까딱인다. 끌려올 때는 곧장 온다
      let lift = 0;
      if (p.age < 0.32) lift = Math.sin((p.age / 0.32) * Math.PI) * 9;
      else if (p.towardId < 0) lift = 1.2 + Math.sin(t * 3.2 + idPhase(p.id) * TAU) * 1.4;
      const X = cam.dx(x);
      const Y = cam.dy(y);
      if (p.kind !== 'xp' && p.kind !== 'coin') {
        const shd = sh.shadows.get(sp.cx * 0.5);
        g.drawImage(shd, X - (shd.width >> 1), Y + Math.round(sp.cy * 0.42) - (shd.height >> 1));
      }
      g.drawImage(sp.img, X - sp.cx, Y - sp.cy - Math.round(lift * s));
    }
  }

  /** 수식어가 붙은 닭의 발밑 기운: 납작한 고리 두 겹 */
  function drawAura(g: G, e: Enemy, X: number, Y: number, s: number): void {
    let color: string | null = null;
    for (let i = 0; i < e.affixes.length; i++) {
      const a = Affixes.find(e.affixes[i]!)?.aura;
      if (a) {
        color = a.color;
        break;
      }
    }
    if (!color) {
      if (!e.elite) return;
      color = P.vermilion;
    }
    const r = e.radius * 1.5 * s;
    const pulse = 0.5 + 0.5 * Math.sin(sh.time * 3.4 + e.id);
    g.fillStyle = color;
    g.globalAlpha = 0.16 + 0.08 * pulse;
    g.beginPath();
    g.ellipse(X, Y, r, r * 0.42, 0, 0, TAU);
    g.fill();
    g.globalAlpha = 0.75;
    g.strokeStyle = color;
    g.lineWidth = Math.max(1.5, 1.6 * s);
    g.setLineDash([5 * s, 4 * s]);
    g.lineDashOffset = -sh.time * 14 * s;
    g.beginPath();
    g.ellipse(X, Y, r, r * 0.42, 0, 0, TAU);
    g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
  }

  /** 밤손님 발밑의 옥색 고리: 무리 속에서 내 자리를 바로 찾게 한다 */
  function drawFootRing(g: G, p: Player, X: number, Y: number, s: number): void {
    const r = (p.radius + (p.local ? 8 : 6)) * s;
    g.beginPath();
    g.ellipse(X, Y, r, r * 0.42, 0, 0, TAU);
    if (p.local && !p.downed) {
      // 내 자리: 옥빛이 고인 바닥에 굵은 고리
      g.fillStyle = P.jade;
      g.globalAlpha = 0.2;
      g.fill();
      g.strokeStyle = P.black;
      g.globalAlpha = 0.55;
      g.lineWidth = Math.max(3, 4.6 * s);
      g.stroke();
    }
    g.lineWidth = Math.max(1.5, (p.local ? 2.6 : 1.6) * s);
    g.strokeStyle = p.downed ? P.ash : p.local ? P.jade : P.celadon;
    g.globalAlpha = p.local ? 1 : 0.65;
    g.stroke();
    if (p.shield > 0) {
      g.strokeStyle = P.ice;
      g.globalAlpha = 0.8;
      g.setLineDash([4 * s, 3 * s]);
      g.beginPath();
      g.ellipse(X, Y, r + 4 * s, (r + 4 * s) * 0.42, 0, 0, TAU);
      g.stroke();
      g.setLineDash([]);
    }
    g.globalAlpha = 1;
  }

  // ── 닭 ────────────────────────────────────────────────────────────────────

  function dropBodies(): void {
    for (const b of bodiesL.values()) release(b.img);
    for (const b of bodiesR.values()) release(b.img);
    bodiesL.clear();
    bodiesR.clear();
    bodyPixels = 0;
  }

  /** 구운 닭 한 장 + 발밑 그림자를 한 그림으로. 원본 그림마다, 보는 쪽마다 하나 */
  function bodyOf(img: CanvasImageSource, flip: boolean, axPx: number, ayPx: number, rxPx: number): Body {
    const map = flip ? bodiesL : bodiesR;
    let b = map.get(img);
    if (b) return b;
    const w = imgW(img);
    const h = imgH(img);
    const shd = sh.shadows.get(rxPx);
    const sw = shd.width >> 1;
    const shh = shd.height >> 1;
    // 발(원점)에서 왼쪽·위·오른쪽·아래로 얼마나 뻗는가
    const ax = flip ? w - axPx : axPx;
    const left = Math.max(ax, sw);
    const right = Math.max(w - ax, sw);
    const top = Math.max(ayPx, shh);
    const bottom = Math.max(h - ayPx, shh);
    const c = makeCanvas(left + right, top + bottom);
    const cg = c.getContext('2d')!;
    cg.drawImage(shd, left - sw, top - shh);
    if (flip) {
      cg.setTransform(-1, 0, 0, 1, left - ax + w, top - ayPx);
      cg.drawImage(img, 0, 0);
    } else {
      cg.drawImage(img, left - ax, top - ayPx);
    }
    b = { img: freeze(c), ox: left, oy: top };
    bodyPixels += c.width * c.height;
    if (bodyPixels > BODY_BUDGET) {
      // 넘치면 통째로 비운다: 지금 화면에 있는 것만 다음 프레임에 다시 만들어진다
      dropBodies();
      bodyPixels = c.width * c.height;
    }
    map.set(img, b);
    return b;
  }

  /** 큰 닭의 한 장을 제 배율로 찍는다. 왼쪽을 보는데 뒤집어 그려 둔 장이 아니면 변환으로 뒤집는다 */
  function drawCel(g: G, f: SpriteFrame, X: number, Y: number, s: number, facing: 1 | -1): void {
    if (facing > 0 || f.flipped === true) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(f.img, X - Math.round(f.ax * s), Y - Math.round(f.ay * s));
    } else {
      g.setTransform(-1, 0, 0, 1, X + Math.round(f.ax * s), Y - Math.round(f.ay * s));
      g.drawImage(f.img, 0, 0);
    }
  }

  function drawEnemy(g: G, e: Enemy, x: number, fy: number, cam: Camera): void {
    const s = cam.scale;
    let look = e.def.look;
    // 남은 배율: 크기를 바꿔 구운 생김새를 쓰면 1 이 된다. 우두머리는 배율이 흐르듯 바뀔 수 있어 그대로 둔다.
    // 곁닭도 그대로 둔다: 크기만 바꾼 생김새는 곁닭으로 알아보지 못해 맞을 때 흰 오림이 된다
    let es = e.scale;
    if (es !== 1 && e.boss === null && !isCompanion(e.def)) {
      const l = sizedLook(look, es);
      if (l) {
        look = l;
        es = 1;
      }
    }
    const X = cam.dx(x);
    let Y = cam.dy(fy);
    const fade = e.spawnT > 0 ? clamp01(1 - e.spawnT / 0.55) : 1;
    if (fade <= 0.02) return;
    if (fade < 1) g.globalAlpha = 0.25 + 0.75 * fade;
    const big = look.size > LIVE_SIZE || e.boss !== null;
    const f = sh.bank.chicken(look, e.anim, e.animT, e.flashT > 0, big ? e.facing : 1);
    const grounded = es === 1 && !big && !e.flying && e.anim !== 'burrow';
    if (grounded) {
      // 가장 흔한 길: 그림자까지 구워 둔 한 장을 정수 자리에 찍는다. 이미 만들어 둔 것이면 따질 것 없이 찍는다
      const had = (e.facing < 0 ? bodiesL : bodiesR).get(f.img);
      if (had) {
        g.drawImage(had.img, X - had.ox, Y - had.oy);
        if (fade < 1) g.globalAlpha = 1;
        return;
      }
    }
    const exact = es === 1 && Math.abs(imgW(f.img) - f.w * s) < 1.01;

    if (exact && grounded) {
      const b = bodyOf(f.img, e.facing < 0, Math.round(f.ax * s), Math.round(f.ay * s), e.radius * 0.95 * s);
      g.drawImage(b.img, X - b.ox, Y - b.oy);
      if (fade < 1) g.globalAlpha = 1;
      return;
    }

    if (!e.flying && e.anim !== 'burrow' && e.spawnT <= 0.3) {
      const shd = sh.shadows.get(e.radius * 0.95 * s);
      g.drawImage(shd, X - (shd.width >> 1), Y - (shd.height >> 1));
    }
    if (e.flying) Y -= Math.round((look.size * 0.42 + Math.sin(sh.time * 4 + e.id) * 2) * es * s);

    if (big) {
      // 우두머리와 큰 닭: 그림 창고가 생김새마다 한 장을 두고 동작이 바뀔 때만 다시 그린다.
      // 그 한 장은 내용이 바뀌므로 뒤집은 그림을 따로 두지 않고 변환으로 뒤집는다
      const k = s * es;
      const pose = chickenPose;
      pose.anim = e.anim;
      pose.t = e.animT;
      pose.facing = e.facing;
      // 화상·독의 틱(dotT)은 맞은 번쩍임이 아니다: 큰 닭에만 아주 옅게 비춘다(작은 닭은 숫자만 뜬다)
      const dot = e.flashT <= 0 && (e.dotT ?? 0) > 0 ? DOT_FLASH : 0;
      pose.flash = e.flashT > 0 ? clamp01(e.flashT / 0.1) : dot;
      pose.charge = e.crow;
      const overlayName = e.boss ? Bosses.find(e.boss.defId)?.overlay : undefined;
      const overlay = overlayName ? sh.rigs.bossOverlays[overlayName] : undefined;
      const phase = e.boss ? e.boss.phase : 0;
      if (overlay?.under) {
        g.setTransform(k * e.facing, 0, 0, k, X, Y);
        overlay.under(g, look, pose, sh.kit, phase);
      }
      if (!exact) {
        // 제 배율이 아닐 때(커졌다 작아지는 우두머리)는 늘린 그림이 뭉개지므로 리그로 바로 그린다
        g.setTransform(k * e.facing, 0, 0, k, X, Y);
        sh.rigs.drawChicken(g, look, pose);
      } else {
        drawCel(g, f, X, Y, s, e.facing);
        if (dot > 0) {
          const a = g.globalAlpha;
          g.globalAlpha = a * dot;
          drawCel(g, sh.bank.chicken(look, e.anim, e.animT, true, e.facing), X, Y, s, e.facing);
          g.globalAlpha = a;
        }
      }
      if (overlay?.over) {
        g.setTransform(k * e.facing, 0, 0, k, X, Y);
        overlay.over(g, look, pose, sh.kit, phase);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
    } else {
      let img = f.img;
      let ax = f.ax;
      if (e.facing < 0) {
        img = sh.flips.get(f.img);
        ax = f.w - f.ax;
      }
      if (exact) {
        g.drawImage(img, X - Math.round(ax * s), Y - Math.round(f.ay * s));
      } else {
        const k = s * es;
        g.drawImage(img, X - Math.round(ax * k), Y - Math.round(f.ay * k), Math.round(f.w * k), Math.round(f.h * k));
      }
    }
    if (fade < 1) g.globalAlpha = 1;
  }

  // ── 밤손님 ────────────────────────────────────────────────────────────────

  function creatureRigOf(p: Player): CreatureRig {
    const rigName = creatureRigName(p.charId);
    const rig = sh.rigs.creatures[rigName];
    if (rig) return rig;
    warnMissing('creature', rigName);
    return fallbackCreature;
  }

  function drawCreature(g: G, p: Player, rig: CreatureRig, cel: Cel, X: number, Y: number, s: number, pose: CreaturePose): void {
    const heldName = heldRigName(p.weapon.defId);
    let held = sh.rigs.held[heldName];
    if (!held) {
      warnMissing('held', heldName);
      held = fallbackHeld;
    }
    const f = pose.facing;
    const drawHeld = (): void => {
      if (pose.downed) return;
      const c = Math.cos(pose.aim);
      const sn = Math.sin(pose.aim);
      // 손 자리에서 조준 각도로. 왼쪽을 겨눌 때는 위아래를 뒤집어 연장이 거꾸로 서지 않게 한다
      const hx = X + rig.hand.x * f * s;
      const hy = Y + rig.hand.y * s;
      const flip = c < 0 ? -1 : 1;
      g.setTransform(c * s, sn * s, -sn * s * flip, c * s * flip, hx, hy);
      held!.draw(g, sh.kit, pose.t, pose.recoil, p.weapon.charge);
    };
    // 위쪽을 겨눌 때는 연장이 몸 뒤로 간다
    const behind = Math.sin(pose.aim) < -0.35;
    if (behind) {
      drawHeld();
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    // 반동: 몸이 조준 반대쪽으로 살짝 밀린다
    const kick = pose.downed ? 0 : pose.recoil * 1.5 * s;
    g.drawImage(cel.canvas, X - cel.ox - Math.round(Math.cos(pose.aim) * kick), Y - cel.oy - Math.round(Math.sin(pose.aim) * kick));
    if (!behind) {
      drawHeld();
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
  }

  function drawPlayer(g: G, p: Player, x: number, fy: number, cam: Camera, dt: number): void {
    const s = cam.scale;
    const pose = creaturePose;
    const dashTime = Characters.find(p.charId)?.dash.time ?? 0.2;
    pose.t = sh.time + p.slot * 0.37;
    pose.move = p.moveAmt;
    pose.aim = p.aim;
    pose.facing = p.facing;
    pose.dash = p.dashT > 0 ? Math.max(0.01, clamp01(1 - p.dashT / dashTime)) : 0;
    pose.hurt = p.hurtT;
    pose.downed = p.downed;
    pose.recoil = p.recoil;

    const rig = creatureRigOf(p);
    const cel = celOf(playerCels, p.slot, rig, pose, s, 0, CEL_FPS_GUEST);

    // 회피 잔상: 지금의 몸 그림을 지나온 자리에 옅게 찍는다
    let trail = ghosts.get(p.slot);
    if (p.dashT > 0) {
      if (!trail) {
        trail = [];
        ghosts.set(p.slot, trail);
      }
      const clock = (ghostClock.get(p.slot) ?? 0) - dt;
      if (clock <= 0) {
        trail.push({ x, fy, t: GHOST_LIFE });
        ghostClock.set(p.slot, GHOST_GAP);
      } else {
        ghostClock.set(p.slot, clock);
      }
    } else {
      ghostClock.set(p.slot, 0);
    }
    if (trail && trail.length > 0) {
      for (let i = trail.length - 1; i >= 0; i--) {
        const gh = trail[i]!;
        gh.t -= dt;
        if (gh.t <= 0) {
          trail.splice(i, 1);
          continue;
        }
        g.globalAlpha = (gh.t / GHOST_LIFE) * 0.3;
        g.drawImage(cel.canvas, cam.dx(gh.x) - cel.ox, cam.dy(gh.fy) - cel.oy);
      }
    }

    // 무적 중 깜빡임 (회피 중에는 잔상이 그 일을 한다)
    let a = 1;
    if (p.iframes > 0 && p.dashT <= 0 && !p.downed) {
      a = sh.settings().reduceFlash ? 0.72 : Math.floor(sh.time * 15) % 2 ? 0.42 : 0.92;
    }
    g.globalAlpha = a;
    drawCreature(g, p, rig, cel, cam.dx(x), cam.dy(fy), s, pose);
    g.globalAlpha = 1;
  }

  // ── 아군 ──────────────────────────────────────────────────────────────────

  function drawAlly(g: G, a: Ally, x: number, fy: number, cam: Camera, world: WorldView, alpha: number): void {
    let rig = sh.rigs.allies[a.def.rig];
    if (!rig) {
      warnMissing('ally', a.def.rig);
      rig = fallbackAlly;
    }
    const pose = creaturePose;
    const speed = Math.hypot(a.vx, a.vy);
    pose.t = sh.time + idPhase(a.id) * 10;
    pose.move = clamp01(speed / 110);
    pose.aim = speed > 4 ? Math.atan2(a.vy, a.vx) : a.facing > 0 ? 0 : Math.PI;
    pose.facing = a.facing;
    // 아군의 꼴은 anim 으로 받는다: 'stun' 누운 꼴, 'windup' 힘을 모은 꼴 (AllyRig.draw 참고)
    pose.dash = a.anim === 'windup' ? 0.5 : 0;
    pose.hurt = 0;
    pose.downed = a.anim === 'stun';
    pose.recoil = a.anim === 'attack' ? clamp01(1 - a.animT / 0.2) : 0;
    pose.life = a.life;
    const s = cam.scale;
    // 수명이 다해 가면 옅어진다
    if (a.life < 0.6) g.globalAlpha = clamp01(a.life / 0.6);
    if (rig.tether) {
      // 주인까지 잇는 줄(연줄): 셀 밖이라 바로 그린다. 주인이 쥔 손 자리까지
      const o = world.getPlayer(a.ownerId);
      if (o && (o.alive || o.downed)) {
        const ox = o.px + (o.x - o.px) * alpha;
        const oy = o.py + (o.y - o.py) * alpha + o.radius * FOOT;
        const body = sh.rigs.creatures[creatureRigName(o.charId)];
        const hx = o.downed || !body ? ox : ox + body.hand.x * o.facing;
        const hy = o.downed || !body ? oy - 6 : oy + body.hand.y;
        g.setTransform(s, 0, 0, s, cam.dx(x), cam.dy(fy));
        rig.tether(g, hx - x, hy - fy, pose, sh.kit, a.data);
        g.setTransform(1, 0, 0, 1, 0, 0);
      }
    }
    const cel = celOf(allyCels, a.id, rig, pose, s, 3, CEL_FPS_ALLY);
    pose.life = undefined;
    g.drawImage(cel.canvas, cam.dx(x) - cel.ox, cam.dy(fy) - cel.oy);
    g.globalAlpha = 1;
  }

  // ── 소품 ──────────────────────────────────────────────────────────────────

  function propShadow(g: G, rig: PropRig): void {
    g.fillStyle = 'rgba(4,4,10,0.24)';
    g.beginPath();
    g.ellipse(0, 0, rig.w * 0.56, rig.w * 0.2, 0, 0, TAU);
    g.fill();
  }

  function drawProp(g: G, p: Prop, cam: Camera): void {
    const rigName = propRigName(p.defId);
    let rig = sh.rigs.props[rigName];
    if (!rig) {
      warnMissing('prop', rigName);
      rig = fallbackProp;
    }
    const s = cam.scale;
    const variant = (Math.imul(p.id, 0x9e3779b1) >>> 28) % 6;
    const seed = variant + 1;
    const X = cam.dx(p.x);
    const Y = cam.dy(p.y);
    if (p.shake > 0.01) {
      g.setTransform(s, 0, 0, s, X, Y);
      propShadow(g, rig);
      rig.draw(g, sh.kit, seed, p.shake);
      g.setTransform(1, 0, 0, 1, 0, 0);
      return;
    }
    const key = `${rigName}|${variant}`;
    let sp = propSprites.get(key);
    if (!sp) {
      const padX = rig.w * 0.3 + 10;
      const top = rig.h * 1.15 + 12;
      const bottom = rig.w * 0.26 + 8;
      const img = makeCanvas((rig.w + padX * 2) * s, (top + bottom) * s);
      const pg = img.getContext('2d')!;
      const ox = Math.round((rig.w / 2 + padX) * s);
      const oy = Math.round(top * s);
      pg.setTransform(s, 0, 0, s, ox, oy);
      propShadow(pg, rig);
      rig.draw(pg, sh.kit, seed, 0);
      sp = { img: freeze(img), ox, oy };
      propSprites.set(key, sp);
    }
    g.drawImage(sp.img, X - sp.ox, Y - sp.oy);
  }

  // ── 층 ────────────────────────────────────────────────────────────────────

  const shadows: RenderLayer = {
    order: LAYER.SHADOWS,
    space: 'screen',
    draw(g, world, cam, alpha) {
      drawShadows(g, world, cam, alpha);
    },
  };

  const entities: RenderLayer = {
    order: LAYER.ENTITIES,
    space: 'screen',
    draw(g, world, cam, alpha, dt) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      // 사라진 아군의 셀을 거둔다
      if (sh.frame % 240 === 0) {
        for (const [id, c] of allyCels) if (c.seen < sh.frame - 240) allyCels.delete(id);
      }
      const items = sh.scene.items;
      for (let i = 0; i < items.length; i++) {
        const it = items[i]!;
        switch (it.kind) {
          case Kind.Enemy:
            drawEnemy(g, it.ref as Enemy, it.x, it.fy, cam);
            break;
          case Kind.Player:
            drawPlayer(g, it.ref as Player, it.x, it.fy, cam, dt);
            break;
          case Kind.Ally:
            drawAlly(g, it.ref as Ally, it.x, it.fy, cam, world, alpha);
            break;
          case Kind.Prop:
            drawProp(g, it.ref as Prop, cam);
            break;
        }
      }
    },
  };

  return {
    shadows,
    entities,
    reset() {
      for (const sp of propSprites.values()) release(sp.img);
      propSprites.clear();
      dropBodies();
      ghosts.clear();
      ghostClock.clear();
      playerCels.clear();
      allyCels.clear();
    },
  };
}
