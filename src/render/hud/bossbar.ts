/**
 * 우두머리 체력바: 부적 한 장. 누런 종이 띠에 주사(붉은 먹)로 그은 굵은 획이 체력이다.
 * docs/DESIGN.md 6장 "우두머리 체력바"가 이 그림의 약속이다.
 *
 *  - 닳을 때: 획의 오른쪽 끝이 탄다. 불씨 선이 120~220ms 동안 왼쪽으로 먹어 들어가고,
 *    잃은 자리는 0.5초쯤 검게 남았다가(얼마나 맞았는지 보이게) 알갱이째 부서져 재가 되어 날린다. 4% 넘게 맞으면 종이가 움찔한다.
 *    잇달아 맞으면 불길이 이어서 먹는다. 가장자리의 성질(skin.edge)마다 타는 꼴이 다르다:
 *    불씨는 빛나는 선과 불티, 서리는 얼었다 얼음 조각으로 떨어지고, 먹은 번져 아래로 흐르고,
 *    깃털은 깃이 되어 떠오르고, 금가루는 금박으로 벗겨지고, 그림자는 김이 되어 위로 흩어진다.
 *  - 차오를 때(등장, 회복): 붓이 왼쪽에서 오른쪽으로 긋는다. 붓머리는 먹이 앞자락에 몰린 물방울 꼴, 젖은 먹이 종이로 번지고,
 *    붓끝 앞으로 먹이 튀어 떨어진다. 지나간 자리는 천천히 말라 마른 붓 결이 드러난다.
 *    접힌 동안(무적) 돌아온 몫은 접힌 아래에서 긋지 않는다: 다 펴지고 한 박자 뒤에 접히기 전의 끝에서 새 끝까지 긋고,
 *    붓을 대자마자 방울 둘이 새 끝 쪽으로 튄다 (몇 % 만 돌아와도 보이게).
 *  - 등장: 종이가 가운데서 펴지고(0.35초), 이름이 쓰이고, 획이 그어지고(0.9초), 인장이 쿵 찍힌다(sfx 'ui_stamp').
 *  - 단계 경계: 획에 가는 틈, 그 발치와 종이 아랫자락에 걸쳐 찍은 작은 인장(一 二 三). 넘기면 인장이 튀어 오르며 갈라지고,
 *    종이가 한 번 하얗게 번쩍인 뒤 남은 획을 붓이 조금 더 짙게 덧칠한다.
 *  - 무적: 종이 윗자락이 꺾여 획의 위쪽을 덮고(꺾인 자리는 구멍, 덮은 자락은 종이 뒷면, 비스듬한 그늘),
 *    접힌 부적을 노끈이 비스듬히 칭칭 감아 묶는다(묶여 있는 동안은 닿지 않는다). 끈 사이로 아래쪽 획이 보여 체력이 읽힌다.
 *    울음: 종이 뒤에서 새벽빛이 아래부터 차오른다.
 *  - 쓰러질 때: 부적이 가운데부터 타서 없어지고, 인장만 남았다가 마지막에 떨어진다.
 *
 * 그림은 칸 크기·배율·생김새가 바뀔 때만 굽는다(bossbar/bake.ts, 여러 프레임에 나눠). 프레임마다는 찍고 오리기만 한다.
 * 창 크기를 끄는 동안에는 구운 그림을 늘려 쓰고, 0.2초 멈추면 새로 굽는다.
 */
import { alpha, mix, P } from '../palette';
import type { BossBarEnv, BossBarLayer, BossBarState } from './bossSlot';
import type { TextSprite, TextStyle } from './text';
import {
  Baker,
  crackLine,
  dryness,
  GHOST_STAGES,
  halfPath,
  S_BITS,
  S_HALO,
  S_PAPER,
  S_SEAL,
  S_WET,
  type Baked,
  type Tex,
} from './bossbar/bake';
import { dressOf, type Dress } from './bossbar/dress';
import { emptyGeo, layoutGeo, nameTab, SEAL_FULL, SEAL_GONE, SEAL_PIP, sealSlots, type Box, type Geo } from './bossbar/geo';
import { C, inkAgainst, materialOf, NAME_GAP, type Material } from './bossbar/material';
import {
  BarModel,
  brushEase,
  EV_BIG,
  EV_FLARE,
  EV_HIT,
  EV_PHASE,
  EV_REFILL,
  EV_SEAL_FALL,
  EV_STAMP,
  EV_TICK,
  END_BURNT,
  END_NATURAL,
  MAX_TICKS,
  MODE_BURN,
  MODE_PAINT,
  STAMP_HIT,
  TIMING,
  type Ghost,
} from './bossbar/model';
import { Dice, hash2, seedOf, vnoise } from './bossbar/noise';
import { ColumnMask } from './bossbar/mask';
import { K, Parts } from './bossbar/parts';

type G2 = CanvasRenderingContext2D;

/**
 * 우두머리가 칸 밑에 들었을 때 종이·이름의 불투명도, 그렇게 되는 몸의 몫(들 때 · 날 때), 바뀌는 빠르기(초).
 * 획·타는 끝·인장은 옅게 하지 않는다 (체력은 언제나 읽혀야 한다). 옅어진 종이 뒤에는 먹빛 받침을 깐다
 */
const VEIL = 0.7;
const VEIL_ON = 0.15;
const VEIL_OFF = 0.06;
const VEIL_EASE = 0.12;

/** 체력바 + 시연장이 읽는 재기 */
export interface BossBarView extends BossBarLayer {
  readonly stats: { ms: number; parts: number; bakes: number; bakeMs: number };
}

/** 설정의 화면 흔들림 (Settings.shake, 0..1). BossBarEnv 에 아직 없다: 넘어오면 움찔하는 폭에 곱한다 (0..1 밖은 자른다, 없으면 1) */
type EnvShake = Readonly<BossBarEnv> & { readonly shake?: number };

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut3 = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);
const smoothstep = (t: number): number => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};

/** 불씨 선의 꼭짓점 수 (획의 띠를 위에서 아래로) */
const EDGE_N = 32;
const V0 = -0.62;
const V1 = 1.62;
/** 무적의 접힘: 종이 높이의 이만큼이 꺾여 내려와 그만큼을 덮는다 */
const FOLD_DEPTH = 0.25;
/** 붓이 긋는 동안 초당 튀는 먹방울 (붓이 빠르고 먹이 많을 때), 붓끝 앞에 함께 보이는 방울의 수 */
const DROP_RATE = 18;
const DROPS_AHEAD = 4;
/** 떨어져 나가는 탄 자리 알갱이 하나가 재료 조각 하나가 될 몫 */
const CELL_EMIT: Record<string, number> = { ember: 0.36, frost: 0.5, ink: 0.22, feather: 0.08, gold: 0.22, shadow: 0.045 };

interface TextCache {
  text: string;
  size: number;
  color: string;
  ver: number;
  sp: TextSprite | null;
}

function sameRect(a: Geo, b: Geo): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

export function createBossBar(): BossBarView {
  const model = new BarModel();
  const parts = new Parts(420);
  const dice = new Dice(0x5eed);
  /** 지금 그리는 그림이 구워진 자리 */
  const G = emptyGeo();
  /** HUD 가 지금 비워 준 자리 (창을 끄는 중이면 G 와 다르다) */
  const Gn = emptyGeo();
  let M: Material | null = null;
  /** 이름 쪽지의 먹 (M 과 함께 바뀐다) */
  let nameInk: string = P.ink;
  let D: Dress = dressOf('');
  let bk: Baker | null = null;
  /** 옛 그림을 늘려 쓰는 동안 뒤에서 굽는 새 그림 */
  let pend: Baker | null = null;
  let B: Baked | null = null;
  // 생김새는 값으로 비교한다 (프레임마다 새 skin 객체를 넘겨도 다시 굽지 않게)
  let kId = '\u0000';
  let kPaper = '';
  let kInk = '';
  let kSeal = '';
  let kEdge = '';
  let seed = 1;
  let fontVer = -1;
  /** 칸이 마지막으로 바뀐 뒤 흐른 시간 */
  let still = 0;
  const stats = { ms: 0, parts: 0, bakes: 0, bakeMs: 0 };
  const cracks: Float32Array[] = [];
  for (let i = 0; i < MAX_TICKS; i++) {
    const a = new Float32Array(10);
    crackLine(i, a);
    cracks.push(a);
  }

  const nameC: TextCache = { text: '', size: 0, color: '', ver: -1, sp: null };
  const titleC: TextCache = { text: '', size: 0, color: '', ver: -1, sp: null };
  const barkC: TextCache = { text: '', size: 0, color: '', ver: -1, sp: null };

  // 쓰러질 때 떨어지는 인장 (split: 두 쪽으로 갈라져 떨어진다)
  const fall = { on: false, t: 0, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, split: false };
  const sealCrack = new Float32Array(10);
  crackLine(5, sealCrack);
  let clock = 0;
  let currentThresholds: readonly number[] = [];
  /** 단계 경계의 자리(획의 틈). 인장은 그 자리에 선다 (칸 끝에서만 안으로 민다) */
  const tickCut = new Float64Array(MAX_TICKS);
  const tickX = new Float64Array(MAX_TICKS);
  /** 인장마다 지금의 꼴 (geo.sealSlots), 지난 프레임의 꼴, 작은 표에서 인장으로 찍힌 뒤 흐른 시간 (-1 = 다 찍혔다) */
  const slot = new Int8Array(MAX_TICKS);
  const slotWas = new Int8Array(MAX_TICKS).fill(-1);
  const tickIn = new Float32Array(MAX_TICKS).fill(-1);
  const tickGone: boolean[] = [false, false, false, false];
  /** 종이·이름의 불투명도 (1 = 그대로). 우두머리가 칸 밑에 들면 VEIL 로 */
  let veil = 1;
  let veiled = false;

  const now = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);

  function textOf(cache: TextCache, env: Readonly<BossBarEnv>, text: string, style: TextStyle): TextSprite {
    if (cache.sp === null || cache.text !== text || cache.size !== style.size || cache.color !== style.color || cache.ver !== env.painter.version) {
      cache.text = text;
      cache.size = style.size;
      cache.color = style.color;
      cache.ver = env.painter.version;
      cache.sp = env.painter.sprite(text, style);
    }
    return cache.sp;
  }

  // ── 자리 셈 ──
  const xAt = (f: number): number => G.sx0 + f * G.L;

  /** 인장이 작은 표에서 다 찍힌 인장이 되는 데 걸리는 시간 */
  const STAMP_IN = 0.18;

  function placeTicks(dt: number): void {
    const n = Math.min(MAX_TICKS, currentThresholds.length);
    const lo = G.px + 0.62 * G.tickSize;
    const hi = G.sx1;
    for (let i = 0; i < n; i++) {
      const x = xAt(currentThresholds[i]!);
      tickCut[i] = x;
      tickX[i] = x < lo ? lo : x > hi ? hi : x;
      // 갈라진 두 쪽이 다 날아간 뒤에야 비킨다 (그 뒤에 다음 인장이 제자리에 찍힌다)
      tickGone[i] = model.crack[i]! >= TIMING.CRACK_POP + 0.2;
    }
    sealSlots(tickX, n, G.tickSize * 1.05, tickGone, slot);
    for (let i = 0; i < n; i++) {
      if (slot[i] === SEAL_FULL && slotWas[i] === SEAL_PIP && model.introDone) tickIn[i] = 0;
      else if (tickIn[i]! >= 0) tickIn[i] = tickIn[i]! + dt > STAMP_IN ? -1 : tickIn[i]! + dt;
      if (slot[i] === SEAL_FULL && slotWas[i] === SEAL_PIP && model.introDone) env0?.sfx('ui_stamp');
      slotWas[i] = slot[i]!;
    }
  }
  /** 이번 프레임의 env (인장이 새로 찍힐 때 소리를 낸다) */
  let env0: Readonly<BossBarEnv> | null = null;

  /**
   * 탄 끝의 들쭉날쭉: v = 획 띠 안의 높이(0 위 … 1 아래), x = 끝의 자리. 끝이 움직이면 꼴도 천천히 바뀐다.
   * 가장 느린 물결은 띠 하나를 지나는 동안 거의 곧게 기울어 비스듬히 깎은 모서리처럼 보인다: 그 기울기의 7할은 덜어 낸다
   */
  function burntOff(v: number, x: number): number {
    const A = G.sh * 0.34;
    const u = x / G.s;
    const lo = vnoise(v * 1.7 + u * 0.04, seed + 5) - (v - 0.5) * 0.7 * (vnoise(1.7 + u * 0.04, seed + 5) - vnoise(u * 0.04, seed + 5));
    return A * ((lo - 0.5) * 1.3 + (vnoise(v * 3.9 + u * 0.09, seed + 6) - 0.5) * 0.7 + (vnoise(v * 8.5 + u * 0.21, seed + 7) - 0.5) * 0.45);
  }

  /** 붓을 뗀 끝: 둥근 머리에 털이 갈라진 홈 */
  function brushOff(v: number): number {
    const cap = G.sh * 0.52;
    const d = (v - 0.5) / 0.6;
    const round = d * d >= 1 ? -cap : -cap * (1 - Math.sqrt(1 - d * d));
    const notch = hash2(Math.floor(v * 9 + 40), seed + 9) > 0.62 ? -cap * 0.3 : 0;
    return round + (v > 0.05 && v < 0.95 ? notch : 0);
  }

  function profIndex(x: number): number {
    const b = B!;
    const i = Math.round(x - b.profX0);
    return i < 0 ? 0 : i >= b.profTop.length ? b.profTop.length - 1 : i;
  }

  /** 획 끝 왼쪽의 자리 (끝의 생김새를 따라). x0 = 왼쪽 끝 (그 왼쪽은 오리지 않고 따로 찍는다) */
  function pathLeftOf(g: G2, x: number, burnt: boolean, x0: number): void {
    const T = B!.stroke;
    g.beginPath();
    g.moveTo(x0, T.y - 2);
    for (let k = 0; k < EDGE_N; k++) {
      const v = V0 + ((V1 - V0) * k) / (EDGE_N - 1);
      g.lineTo(x + (burnt ? burntOff(v, x) : brushOff(v)), G.sy + v * G.sh);
    }
    g.lineTo(x0, T.y + T.h + 2);
    g.closePath();
  }

  /**
   * 잃은 자리의 오림: 두 탄 끝 사이, 위아래 가장자리가 말려 뜯겼다 (곧은 위아래 선이 남지 않게).
   * 뜯긴 깊이는 띠 높이의 0~18%, 자리마다 들쭉날쭉하고 가끔 깊게 파였다
   */
  function pathFrayed(g: G2, xa: number, xb: number, gs: number): void {
    const b = B!;
    const step = Math.max(1.2, 1.6 * G.s);
    const fray = (x: number, side: number): number => {
      const q = Math.floor(x / step);
      const h = hash2(q, seed + 300 + side * 17 + gs * 31);
      const v = vnoise(x / (5 * G.s), seed + 310 + side * 13 + gs * 7);
      return G.sh * (0.03 + 0.11 * v + (h > 0.82 ? 0.08 : 0));
    };
    g.beginPath();
    for (let k = 0; k < EDGE_N; k++) {
      const v = V0 + ((V1 - V0) * k) / (EDGE_N - 1);
      const y = G.sy + v * G.sh;
      if (k === 0) g.moveTo(xa + burntOff(v, xa), y);
      else g.lineTo(xa + burntOff(v, xa), y);
    }
    // 아래 가장자리 (왼쪽 → 오른쪽): 획 아랫선에서 안쪽으로 뜯겼다
    for (let x = xa; x < xb; x += step) g.lineTo(x, b.profBot[profIndex(x)]! - fray(x, 1));
    for (let k = EDGE_N - 1; k >= 0; k--) {
      const v = V0 + ((V1 - V0) * k) / (EDGE_N - 1);
      g.lineTo(xb + burntOff(v, xb), G.sy + v * G.sh);
    }
    // 위 가장자리 (오른쪽 → 왼쪽)
    for (let x = xb; x > xa; x -= step) g.lineTo(x, b.profTop[profIndex(x)]! + fray(x, 0));
    g.closePath();
  }

  /** 탄 끝을 따라 획 몸통 안에서만 긋는 선. jag > 0 이면 서리처럼 모나게 꺾인다 */
  function edgePath(g: G2, x: number, from = 0, to = 1, jag = 0): void {
    const b = B!;
    const i = profIndex(x);
    const yt = b.profTop[i]!;
    const yb = b.profBot[i]!;
    g.beginPath();
    const n = jag > 0 ? 18 : 14;
    for (let k = 0; k <= n; k++) {
      const f = from + ((to - from) * k) / n;
      const y = yt + (yb - yt) * f;
      let px = x + burntOff((y - G.sy) / G.sh, x);
      if (jag > 0) px += (k % 2 === 0 ? -1 : 1) * jag * (0.4 + 0.6 * hash2(k, seed + 31));
      if (k === 0) g.moveTo(px, y);
      else g.lineTo(px, y);
    }
  }

  /**
   * 탄 끝의 그을음: 끝을 따라 서너 조각으로 끊어진 그을린 자국 (조각 사이로 종이·획이 드러난다).
   * 한 줄로 이어 그으면 끝마다 같은 갈고리나 비스듬한 모서리 띠로 읽힌다. 조각마다 굵기와 길이가 다르고 양 끝이 가늘다.
   * 조각의 35% 는 탄 끝 너머(잃은 쪽), 65% 는 남은 획 안쪽. ext = 획 위아래로 넘는 몫
   */
  function charBand(g: G2, x: number, wMin: number, wMax: number, ext: number, sd: number, inner = 0.65): void {
    const b = B!;
    const i = profIndex(x);
    const yt = b.profTop[i]!;
    const yb = b.profBot[i]!;
    const y0 = yt - ext * (yb - yt);
    const y1 = yb + ext * (yb - yt);
    const u = x / G.s;
    const NB = 4;
    const n = 6;
    g.beginPath();
    for (let q = 0; q < NB; q++) {
      // 조각의 위아래 끝 (이웃 조각과 같은 잡음에서 뽑아 어긋나지 않는다), 그 사이의 틈
      const fa = q === 0 ? 0 : (q + (vnoise(q * 3.7 + u * 0.05, seed + sd + 50) - 0.5) * 0.6) / NB;
      const fb = q === NB - 1 ? 1 : (q + 1 + (vnoise((q + 1) * 3.7 + u * 0.05, seed + sd + 50) - 0.5) * 0.6) / NB;
      const gapA = q === 0 ? 0 : 0.025 + 0.07 * vnoise(q * 5.3 + u * 0.08, seed + sd + 60);
      const gapB = q === NB - 1 ? 0 : 0.025 + 0.07 * vnoise((q + 1) * 5.3 + u * 0.08, seed + sd + 60);
      const a = fa + gapA;
      const e = fb - gapB;
      if (e - a < 0.06) continue;
      // 조각마다 굵기가 다르다
      const k = 0.55 + 0.6 * vnoise(q * 2.9 + u * 0.06, seed + sd + 70);
      for (let j = 0; j <= n; j++) {
        const f = a + ((e - a) * j) / n;
        const y = y0 + (y1 - y0) * f;
        const w = k * (wMin + (wMax - wMin) * vnoise(f * 5.3 + u * 0.07, seed + sd)) * Math.pow(Math.sin((Math.PI * j) / n), 0.55);
        const px = x + burntOff((y - G.sy) / G.sh, x) + w * (1 - inner);
        if (j === 0) g.moveTo(px, y);
        else g.lineTo(px, y);
      }
      for (let j = n; j >= 0; j--) {
        const f = a + ((e - a) * j) / n;
        const y = y0 + (y1 - y0) * f;
        const w = k * (wMin + (wMax - wMin) * vnoise(f * 5.3 + u * 0.07, seed + sd)) * Math.pow(Math.sin((Math.PI * j) / n), 0.55);
        g.lineTo(x + burntOff((y - G.sy) / G.sh, x) - w * inner, y);
      }
      g.closePath();
    }
  }

  /**
   * 구운 그림의 x0..x1 (CSS) 만 찍는다. 끝을 기기 픽셀 열에 맞춰 자른다:
   * 이웃한 두 찍기가 같은 자리에서 끊으면 반 픽셀 겹쳐 짙은 세로줄이 서지 않는다
   */
  function blitRange(g: G2, T: Tex, x0: number, x1: number): void {
    const k = T.c.width / T.w;
    const a = Math.max(0, Math.round((x0 - T.x) * k));
    const b = Math.min(T.c.width, Math.round((x1 - T.x) * k));
    if (b <= a) return;
    g.drawImage(T.c, a, 0, b - a, T.c.height, T.x + a / k, T.y, (b - a) / k, T.h);
  }

  /** 구운 그림의 (x0,y0)-(x1,y1) 네모 (CSS) 만 찍는다 */
  function blitRect(g: G2, T: Tex, x0: number, y0: number, x1: number, y1: number): void {
    const a = Math.max(T.x, x0);
    const b = Math.min(T.x + T.w, x1);
    const c = Math.max(T.y, y0);
    const d = Math.min(T.y + T.h, y1);
    if (b - a <= 0.01 || d - c <= 0.01) return;
    const kx = T.c.width / T.w;
    const ky = T.c.height / T.h;
    g.drawImage(T.c, (a - T.x) * kx, (c - T.y) * ky, (b - a) * kx, (d - c) * ky, a, c, b - a, d - c);
  }

  function blit(g: G2, T: Tex): void {
    if (T.w <= 0) return;
    g.drawImage(T.c, T.x, T.y, T.w, T.h);
  }

  // ── 굽기 ──
  function startBake(env: Readonly<BossBarEnv>, glyph: string): Baker {
    const geo = Object.assign(emptyGeo(), Gn);
    stats.bakes++;
    return new Baker(geo, M!, D, env.dpr, seed, glyph, env.fonts.display);
  }

  function adopt(next: Baker): void {
    const ox = G.x;
    const oy = G.y;
    const ow = G.w;
    const oh = G.h;
    const had = bk !== null && ow > 0 && oh > 0;
    Object.assign(G, next.G);
    bk = next;
    B = next.B;
    parts.s = G.s;
    if (had && (ox !== G.x || oy !== G.y || ow !== G.w || oh !== G.h)) {
      // 날리던 것들과 떨어지는 인장도 새 자리로
      const kx = G.w / ow;
      const ky = G.h / oh;
      parts.remap(ox, oy, G.x, G.y, kx, ky);
      fall.x = G.x + (fall.x - ox) * kx;
      fall.y = G.y + (fall.y - oy) * ky;
    }
  }

  function ensure(s: Readonly<BossBarState>, env: Readonly<BossBarEnv>, dt: number): void {
    if (layoutGeo(Gn, env.rect)) still = 0;
    else still += dt;
    const sk = s.skin;
    const skinChanged = s.id !== kId || sk.paper !== kPaper || sk.ink !== kInk || sk.seal !== kSeal || sk.edge !== kEdge;
    if (skinChanged) {
      kId = s.id;
      kPaper = sk.paper;
      kInk = sk.ink;
      kSeal = sk.seal;
      kEdge = sk.edge;
      D = dressOf(s.id);
      M = materialOf(sk, D);
      nameInk = inkAgainst(M.ink, M.paper, NAME_GAP);
      seed = seedOf(`${s.id}|${sk.seal}|${sk.edge}`) % 100000;
    }
    const fresh = model.uid !== s.uid || model.bossId !== s.id || model.clock < 0.05;
    if (bk === null || skinChanged || (fresh && (!sameRect(G, Gn) || env.dpr !== bk.dpr))) {
      // 새로 들어선 우두머리(또는 처음): 펴지는 종이부터 차례로 굽는다. 옛 그림은 버린다
      pend = null;
      adopt(startBake(env, sk.seal));
      fontVer = env.painter.version;
    } else if (!sameRect(G, Gn) || env.dpr !== bk.dpr) {
      // 싸우는 중에 칸이 바뀌었다: 옛 그림을 늘려 쓰다가, 0.2초 멈추면 뒤에서 굽고 다 되면 바꾼다
      const pendStale = pend !== null && (!sameRect(pend.G, Gn) || pend.dpr !== env.dpr);
      if (pendStale) pend = null;
      if (pend === null && (still >= 0.2 || env.dpr !== bk.dpr)) pend = startBake(env, sk.seal);
    } else if (pend !== null) {
      pend = null;
    }
    if (env.painter.version !== fontVer) {
      // 글꼴이 뒤늦게 올라왔다: 글자를 새긴 인장만 다시 굽는다
      fontVer = env.painter.version;
      bk!.refont(env.fonts.display);
      if (pend) pend.refont(env.fonts.display);
    }
  }

  /** 이번 프레임에 그릴 것에 필요한 단계까지 굽고, 남은 것은 한 단계씩 */
  function bakeStep(): void {
    const k = bk!;
    let need = S_PAPER;
    if (model.painted || model.vis > 0) need = S_WET;
    if (model.clock >= TIMING.STAMP_AT - 0.1 || model.deathT >= 0) need = Math.max(need, S_SEAL);
    let ghosts = false;
    for (let i = 0; i < model.ghosts.length; i++) if (model.ghosts[i]!.on) ghosts = true;
    if (ghosts || model.scorch > model.vis + 0.002 || model.evN > 0 || parts.n > 0 || model.mode === MODE_BURN || model.deathT >= 0 || model.mode === MODE_PAINT) need = Math.max(need, S_BITS);
    if (model.crowA > 0 || model.flareT >= 0 || model.deathT >= 0) need = S_HALO;
    const t0 = now();
    const before = k.has(need);
    k.need(need);
    if (before && !k.done) k.step();
    if (pend) {
      pend.step();
      if (pend.done) {
        const p = pend;
        pend = null;
        adopt(p);
      }
    }
    const ms = now() - t0;
    if (ms > 0.5) stats.bakeMs = Math.max(stats.bakeMs, ms);
  }

  // ── 입자 ──
  function emitMaterial(x: number, y: number, power: number, up: number): void {
    const s = G.s;
    const m = M!;
    const r = dice;
    switch (m.edge) {
      case 'ember':
        if (r.next() < 0.55) parts.add(K.SPARK, x, y, r.range(-20, 70) * s * power, -r.range(40, 150) * s * power, r.range(0.22, 0.55), 0, C.HOT2);
        else parts.add(K.ASH, x, y, r.range(-10, 45) * s * power, r.range(-35, 10) * s * up, r.range(0.6, 1.15), r.range(0.55, 1.2) * s, r.next() < 0.5 ? C.P1 : r.next() < 0.5 ? C.P2 : C.P3, r.range(0, 6.3), r.range(-7, 7), r.range(0, 6.3));
        break;
      case 'frost':
        parts.add(K.CHIP, x, y, r.range(-15, 60) * s * power, -r.range(15, 80) * s * power, r.range(0.5, 0.95), r.range(0.9, 1.9) * s, C.P1, r.range(0, 6.3), r.range(-14, 14));
        break;
      case 'ink':
        parts.add(K.DRIP, x, y, r.range(-6, 6) * s, r.range(5, 40) * s * power, r.range(0.5, 0.9), r.range(0.5, 0.95) * s, r.next() < 0.6 ? C.P1 : C.P2, 0, 0, dripFloor(y));
        break;
      case 'feather':
        // 깃은 떠올라 오른쪽 위로 빠져나간다 (빈 종이 위에 오래 앉아 있지 않게: 1초 안에 사라진다)
        parts.add(K.FEATHER, x, y, r.range(15, 65) * s * power, -r.range(25, 60) * s * power * up, r.range(0.6, 0.95), B!.featherLen * r.range(0.7, 1.05), r.next() < 0.5 ? 0 : 1, 0, 0, r.range(0, 6.3), r.range(-0.7, 0.7));
        break;
      case 'gold':
        parts.add(K.LEAF, x, y, r.range(-10, 40) * s * power, -r.range(15, 55) * s * power, r.range(0.55, 0.9), r.range(1.4, 2.5) * s, C.P1, r.range(0, 6.3), r.sign() * r.range(6, 13), r.range(-1, 1), r.next());
        break;
      case 'shadow':
      default:
        // 김: 몇 가닥만, 길고 부드럽게 말려 올라가 1초 안에 흩어진다
        parts.add(K.WISP, x, y, r.range(-4, 20) * s * power, -r.range(14, 34) * s * power * up, r.range(0.5, 0.8), r.range(4.2, 6) * s, C.P1, 0, 0, r.range(0, 6.3));
        break;
    }
  }

  /** 흐르는 먹이 멈추는 높이: 종이 아래 끝 언저리 (조금은 끝에 매달린다). 종이를 떠나 허공으로 떨어지지 않는다 */
  function dripFloor(y: number): number {
    return Math.max(y, G.py + G.ph - 0.6 * G.s + dice.range(-0.8, 1.4) * G.s);
  }

  /** 떨어져 나간 탄 자리 알갱이 하나 */
  function emitCell(x: number, y: number): void {
    const s = G.s;
    const m = M!;
    const r = dice;
    switch (m.edge) {
      case 'ember':
        if (r.next() < 0.12) parts.add(K.SPARK, x, y, r.range(-15, 15) * s, -r.range(30, 90) * s, r.range(0.2, 0.45), 0, C.HOT2);
        else parts.add(K.ASH, x, y, r.range(-14, 14) * s, r.range(-6, 26) * s, r.range(0.7, 1.3), r.range(0.8, 1.6) * s, r.next() < 0.4 ? C.P1 : r.next() < 0.6 ? C.P2 : C.P3, r.range(0, 6.3), r.range(-6, 6), r.range(0, 6.3));
        break;
      case 'frost':
        parts.add(K.CHIP, x, y, r.range(-12, 12) * s, r.range(-10, 20) * s, r.range(0.45, 0.8), r.range(0.8, 1.6) * s, r.next() < 0.7 ? C.P1 : C.P3, r.range(0, 6.3), r.range(-14, 14));
        break;
      case 'ink':
        parts.add(K.DRIP, x, y, 0, r.range(10, 40) * s, r.range(0.45, 0.8), r.range(0.5, 0.95) * s, r.next() < 0.5 ? C.P1 : C.P3, 0, 0, dripFloor(y));
        break;
      default:
        emitMaterial(x, y, 0.7, 1);
        break;
    }
  }

  /** 탄 끝 어딘가 (획 몸통 안) */
  function edgePoint(x: number, out: { x: number; y: number }): void {
    const b = B!;
    const i = profIndex(x);
    const y = b.profTop[i]! + (b.profBot[i]! - b.profTop[i]!) * dice.next();
    out.x = x + burntOff((y - G.sy) / G.sh, x);
    out.y = y;
  }
  const pt = { x: 0, y: 0 };

  let emitAcc = 0;
  let dropAcc = 0;
  let deathAcc = 0;
  /** 부서지는 탄 자리가 날리는 조각의 몫 (초당으로 채운다: 프레임이 잦아도 드물어도 같은 만큼) */
  let cellTok = 0;
  /** 지난 프레임의 붓끝 (CSS x) 과 긋기 */
  let lastTipX = -1;
  let lastPaintT = 0;
  let wasPainting = false;

  /** 지금부터 d 초 뒤 붓끝이 가 있을 자리 (CSS x). 붓은 빠르게 나가다 끝에서 눌러 멈춘다 (model.brushEase) */
  function tipAfter(d: number): number {
    const p = (model.paintT + d) / Math.max(1e-3, model.paintDur);
    return xAt(model.paintFrom + (model.paintTo - model.paintFrom) * brushEase(p));
  }

  /**
   * 붓끝에서 먹방울 하나를 튀긴다. 붓끝이 0.1~0.24초 뒤에야 닿을 만큼 앞에 떨어지게 겨눈다
   * (붓이 빠른 첫머리에는 멀리, 눌러 멈추는 끝에서는 가까이). 인장에는 닿지 않는다
   */
  function flick(xV: number, mid: number): void {
    const s = G.s;
    const T = dice.range(0.035, 0.07);
    const x0 = xV + 0.12 * G.sh;
    const y0 = mid + dice.range(-0.3, 0.3) * G.sh;
    const lim = Math.min(xAt(model.paintTo) + 24 * s, G.sealX - G.sealSize * 0.6);
    let lx = tipAfter(T + dice.range(0.1, 0.24)) + dice.range(3, 12) * s;
    if (lx > lim) lx = lim - dice.range(0, 6) * s;
    if (lx < x0 + 2 * s) return;
    const ly = G.py + G.ph * dice.range(0.1, 0.9);
    const grav = 820 * s;
    const vx = (lx - x0) / T;
    const vy = (ly - y0 - 0.5 * grav * T * T) / T;
    const r = dice.range(0.75, 1.5) * Math.max(1, s * 0.85);
    parts.add(K.DROP, x0, y0, vx, vy, T + 0.05, r, C.DROP, lx, dice.range(0.9, 1.4), ly, T);
  }

  function emitFrame(dt: number, env: Readonly<BossBarEnv>): void {
    const m = M!;
    const s = G.s;
    const b = B!;
    const xV = xAt(model.vis);
    // 타는 동안: 가장자리에서 재료가 떨어진다
    if (model.mode === MODE_BURN || (m.edge === 'ember' && model.heat > 0.25 && model.end === END_BURNT)) {
      const rate = model.mode === MODE_BURN ? (m.edge === 'feather' ? 26 : m.edge === 'shadow' ? 14 : m.edge === 'ink' ? 30 : 80) : 7 * model.heat;
      emitAcc += rate * dt;
      while (emitAcc >= 1) {
        emitAcc -= 1;
        edgePoint(xV, pt);
        if (m.edge === 'ink') pt.y = b.profBot[profIndex(xV)]! - 0.5 * s;
        emitMaterial(pt.x, pt.y, 1, 1);
      }
    } else {
      emitAcc = 0;
    }
    // 붓이 긋는 동안: 붓끝 앞으로 먹이 튀어 종이에 떨어진다. 초당 몇 방울 (붓이 빠를수록, 먹이 많을수록 잦다),
    // 붓끝 앞에 떠 있거나 떨어져 있는 방울은 넷까지
    const painting = model.mode === MODE_PAINT;
    if (painting) {
      const tipV = lastTipX >= 0 && dt > 0 ? Math.max(0, (xV - lastTipX) / dt) : 0;
      // 새로 붓을 대면 첫 방울이 곧 튄다 (짧은 회복에도 한두 방울은 보이게)
      if (!wasPainting || model.paintT < lastPaintT) dropAcc = Math.max(dropAcc, 1.5);
      const fast = Math.min(1, tipV / (0.8 * G.L));
      dropAcc += DROP_RATE * (0.45 + 0.55 * fast) * (1 - 0.5 * dryness(model.vis)) * dt;
      if (dropAcc >= 1) {
        let ahead = 0;
        for (let i = 0; i < parts.n; i++) {
          const k = parts.kind[i];
          if (k === K.DROP || (k === K.SPLAT && parts.x[i]! > xV)) ahead++;
        }
        const i = profIndex(xV);
        const mid = (b.profTop[i]! + b.profBot[i]!) * 0.5;
        while (dropAcc >= 1) {
          dropAcc -= 1;
          if (ahead >= DROPS_AHEAD) continue;
          flick(xV, mid);
          ahead++;
        }
      }
      lastPaintT = model.paintT;
    } else {
      dropAcc = 0;
    }
    wasPainting = painting;
    lastTipX = xV;
    // 부서지는 탄 자리: 이번 프레임에 떨어져 나간 알갱이마다 재료 조각 하나. 조각의 몫은 초당으로 채운다
    const pe = CELL_EMIT[m.edge] ?? 0.3;
    // 흐르는 먹은 오래 남는다: 초당 몇 방울만 (넓게 탄 자리에서 줄줄이 쏟아지지 않게)
    const rate = m.edge === 'ink' ? (model.deathT >= 0 ? 12 : 70) : 2400;
    cellTok = Math.min(rate * 0.12, cellTok + rate * dt);
    for (let gi = 0; gi < model.ghosts.length && cellTok >= 1; gi++) {
      const gh = model.ghosts[gi]!;
      if (!gh.on || gh.crumble < 0) continue;
      const c0 = Math.max(0, gh.crumble0);
      const c1 = gh.crumble;
      if (c1 <= c0) continue;
      const xa = xAt(Math.max(gh.x0, model.vis));
      const xb = xAt(gh.x1);
      if (xb - xa <= 0.3) continue;
      const cs = b.cell;
      const ci0 = Math.max(0, Math.floor((xa - b.cellX0) / cs));
      const ci1 = Math.min(b.cols - 1, Math.ceil((xb - b.cellX0) / cs));
      for (let ci = ci0; ci <= ci1 && cellTok >= 1; ci++) {
        for (let ri = 0; ri < b.rows; ri++) {
          const T = b.cellT[ri * b.cols + ci]!;
          if (T < c0 || T >= c1) continue;
          if (dice.next() > pe) continue;
          emitCell(b.cellX0 + (ci + 0.5) * cs, b.cellY0 + (ri + 0.5) * cs);
          if ((cellTok -= 1) < 1) break;
        }
      }
    }
    // 쓰러질 때: 가운데서 바깥으로 번지는 불길
    const dT = model.deathT - TIMING.DEATH_WAIT;
    const dawn = D.finish === 'dawn';
    if (model.deathT >= 0 && dT >= 0 && dT < TIMING.DEATH_BURN) {
      const R = deathR();
      deathAcc += dt * (env.reduceFlash ? 70 : 110) * (M!.edge === 'shadow' || M!.edge === 'ink' ? 0.6 : 1);
      const cx = G.px + G.pw * 0.5;
      while (deathAcc >= 1) {
        deathAcc -= 1;
        const side = dice.next() < 0.5 ? -1 : 1;
        const y = G.py + G.ph * dice.next();
        const x = cx + side * Math.max(0, R + deathOff(y, side > 0 ? 1 : 0));
        if (x < G.px || x > G.px + G.pw) continue;
        const roll = dice.next();
        // 종잇조각은 어느 가장자리든 날린다. 나머지는 가장자리마다: 불씨는 불꽃과 불티, 서리는 얼음 조각,
        // 먹은 흘러내리는 먹, 깃은 떠오르는 깃, 금은 벗겨지는 금박, 그림자는 김 (불빛이 없다)
        if (roll < 0.16) {
          parts.add(K.BIT, x, y, side * dice.range(10, 50) * s, -dice.range(30, 90) * s, dice.range(0.7, 1.2), dice.range(0.9, 2) * s, C.PAPER, dice.range(0, 6.3), dice.range(-9, 9));
          continue;
        }
        const edge = M!.edge;
        if (edge === 'ember' || dawn) {
          if (roll < 0.45) parts.add(K.FLAME, x, y, side * dice.range(0, 20) * s, -dice.range(20, 60) * s, dice.range(0.25, 0.5), dice.range(2.6, 4.6) * s, dawn ? C.FLAME2 : C.FLAME);
          else if (roll < 0.7) parts.add(K.SPARK, x, y, side * dice.range(0, 60) * s, -dice.range(50, 160) * s, dice.range(0.25, 0.6), 0, C.HOT2);
          else parts.add(K.ASH, x, y, side * dice.range(0, 30) * s, -dice.range(10, 50) * s, dice.range(0.8, 1.4), dice.range(0.6, 1.3) * s, dice.next() < 0.5 ? C.ASH : C.ASH2, dice.range(0, 6.3), dice.range(-6, 6), dice.range(0, 6.3));
        } else if (edge === 'gold') {
          if (roll < 0.62) parts.add(K.LEAF, x, y, side * dice.range(5, 40) * s, -dice.range(15, 60) * s, dice.range(0.6, 1), dice.range(1.4, 2.6) * s, C.P1, dice.range(0, 6.3), dice.sign() * dice.range(6, 13), dice.range(-1, 1), dice.next());
          else parts.add(K.SPARK, x, y, side * dice.range(0, 50) * s, -dice.range(40, 120) * s, dice.range(0.25, 0.5), 0, C.HOT2);
        } else if (edge === 'frost') {
          parts.add(K.CHIP, x, y, side * dice.range(10, 60) * s, -dice.range(20, 90) * s, dice.range(0.5, 0.9), dice.range(1, 2.1) * s, C.P1, dice.range(0, 6.3), dice.range(-14, 14));
        } else if (edge === 'ink') {
          if (roll < 0.5) parts.add(K.DRIP, x, y, side * dice.range(-4, 8) * s, dice.range(5, 30) * s, dice.range(0.6, 1), dice.range(0.6, 1.1) * s, dice.next() < 0.5 ? C.P1 : C.P3, 0, 0, dripFloor(y));
        } else if (edge === 'feather') {
          if (roll < 0.55) parts.add(K.FEATHER, x, y, side * dice.range(15, 55) * s, -dice.range(25, 70) * s, dice.range(0.7, 1.1), B!.featherLen * dice.range(0.7, 1.05), dice.next() < 0.5 ? 0 : 1, 0, 0, dice.range(0, 6.3), dice.range(-0.7, 0.7));
        } else if (roll < 0.42) {
          parts.add(K.WISP, x, y, side * dice.range(0, 20) * s, -dice.range(16, 40) * s, dice.range(0.55, 0.9), dice.range(4.2, 6.2) * s, C.P1, 0, 0, dice.range(0, 6.3));
        }
      }
    }
  }

  function drainEvents(env: Readonly<BossBarEnv>): void {
    const s = G.s;
    for (let e = 0; e < model.evN; e++) {
      const k = model.evK[e]!;
      const a = model.evA[e]!;
      if (k === EV_STAMP) {
        env.sfx('ui_stamp');
        // 도장 둘레로 붉은 먹이 조금 튄다
        for (let i = 0; i < 12; i++) {
          const ang = dice.range(0, 6.283);
          const r = G.sealSize * dice.range(0.5, 0.66);
          parts.add(K.SPECK, G.sealX + Math.cos(ang) * r, G.sealY + Math.sin(ang) * r, Math.cos(ang) * dice.range(20, 70) * s, Math.sin(ang) * dice.range(20, 70) * s, dice.range(0.8, 1.3), dice.range(0.3, 0.6) * s, C.SEAL);
        }
      } else if (k === EV_TICK) {
        if (currentThresholds[a | 0] === undefined) continue;
        const x = tickX[a | 0]!;
        for (let i = 0; i < 4; i++) parts.add(K.SPECK, x + dice.range(-1, 1) * G.tickSize * 0.6, G.tickY + dice.range(-1, 1) * G.tickSize * 0.6, dice.range(-30, 30) * s, dice.range(-30, 30) * s, 0.8, dice.range(0.3, 0.5) * s, C.SEAL);
      } else if (k === EV_BIG) {
        const xV = xAt(model.evB[e]!);
        const n = Math.round(Math.min(34, 8 + a * 90) * (M!.edge === 'shadow' ? 0.4 : 1));
        for (let i = 0; i < n; i++) {
          edgePoint(xV - dice.next() * a * G.L * 0.5, pt);
          emitMaterial(pt.x, pt.y, 1.6, 1.5);
        }
      } else if (k === EV_HIT) {
        // 맞은 순간 불씨 몇 알
        edgePoint(xAt(model.evB[e]!), pt);
        emitMaterial(pt.x, pt.y, 1.2, 1);
      } else if (k === EV_PHASE) {
        if (currentThresholds[a | 0] === undefined) continue;
        const x = tickX[a | 0]!;
        // 갈라진 인장의 붉은 부스러기: 튀어 흩어지는 가루와, 뒤집히며 떨어지는 조각
        const zs = Math.max(1, s);
        for (let i = 0; i < 16; i++) {
          const ang = dice.range(0, 6.283);
          parts.add(K.SPECK, x, G.tickY, Math.cos(ang) * dice.range(50, 140) * s, Math.sin(ang) * dice.range(50, 140) * s, dice.range(0.5, 0.9), dice.range(0.55, 0.85) * zs, C.SEAL);
        }
        for (let i = 0; i < 12; i++) parts.add(K.ASH, x + dice.range(-3, 3) * s, G.tickY + dice.range(-3, 3) * s, dice.range(-60, 60) * s, -dice.range(30, 110) * s, dice.range(0.7, 1.2), dice.range(1.1, 2.1) * zs, C.SEAL, dice.range(0, 6.3), dice.range(-10, 10), dice.range(0, 6.3));
      } else if (k === EV_SEAL_FALL) {
        fall.on = true;
        fall.t = 0;
        fall.x = G.sealX;
        fall.y = G.sealY;
        fall.vx = dice.range(-14, 14) * s;
        fall.vy = -dice.range(14, 30) * s;
        fall.rot = 0;
        fall.vr = dice.sign() * dice.range(1.2, 2.6);
        fall.split = D.finish === 'dawn';
        if (fall.split) {
          // 첫닭: 인장이 두 쪽으로 갈라지며 새벽빛 가루가 튄다
          for (let i = 0; i < 18; i++) {
            const ang = dice.range(0, 6.283);
            parts.add(K.SPARK, G.sealX, G.sealY, Math.cos(ang) * dice.range(40, 140) * s, Math.sin(ang) * dice.range(40, 140) * s - 30 * s, dice.range(0.3, 0.7), 0, C.HOT2);
          }
          for (let i = 0; i < 10; i++) parts.add(K.ASH, G.sealX, G.sealY, dice.range(-70, 70) * s, -dice.range(20, 90) * s, dice.range(0.8, 1.3), dice.range(1.2, 2.2) * s, C.SEAL, dice.range(0, 6.3), dice.range(-9, 9), dice.range(0, 6.3));
        }
      } else if (k === EV_REFILL) {
        // 접힌 동안 돌아온 몫을 편 뒤에 긋기 시작했다: 붓을 대자마자 방울 둘이 새 끝 쪽으로 튄다 (몇 % 만 돌아와도 눈에 걸리게)
        dropAcc = Math.max(dropAcc, 2.5);
      } else if (k === EV_FLARE) {
        // 울음을 터뜨렸다: 종이 위아래 가장자리에서 새벽빛 불티가 튄다
        const n = env.reduceFlash ? 8 : 20;
        for (let i = 0; i < n; i++) {
          const x = G.px + G.pw * dice.next();
          const y = dice.next() < 0.5 ? G.py : G.py + G.ph;
          parts.add(K.SPARK, x, y, dice.range(-30, 30) * s, -dice.range(40, 130) * s, dice.range(0.3, 0.6), 0, C.FLAME2);
        }
      }
    }
    model.evN = 0;
  }

  // ── 쓰러짐의 불길 ──
  function deathR(): number {
    if (model.deathT < TIMING.DEATH_WAIT) return 0;
    const p = clamp01((model.deathT - TIMING.DEATH_WAIT) / TIMING.DEATH_BURN);
    // 마지막 일격과 함께 곧바로 가운데가 터진다 (3s 의 구멍에서 시작해 바깥으로 빨라진다)
    const r0 = 3 * G.s;
    return r0 + (G.pw * 0.5 + 14 * G.s - r0) * Math.pow(p, 1.3);
  }
  function deathOff(y: number, side: number): number {
    const R = deathR();
    return G.sh * 0.75 * ((vnoise(y * (0.09 / G.s) + R * (0.025 / G.s), seed + 40 + side * 7) - 0.5) * 2) + G.sh * 0.3 * (vnoise(y * (0.3 / G.s) + R * (0.05 / G.s), seed + 44 + side * 7) - 0.5) - G.sh * 0.35;
  }
  function deathClip(g: G2): void {
    const R = deathR();
    const cx = G.px + G.pw * 0.5;
    const top = G.y - 8 * G.s;
    const bot = G.py + G.ph + 14 * G.s;
    const far = 40 * G.s;
    const n = 22;
    g.beginPath();
    g.moveTo(G.x - far, top);
    for (let k = 0; k < n; k++) {
      const y = top + ((bot - top) * k) / (n - 1);
      g.lineTo(cx - Math.max(0, R + deathOff(y, 0)), y);
    }
    g.lineTo(G.x - far, bot);
    g.closePath();
    g.moveTo(G.x + G.w + far, top);
    for (let k = 0; k < n; k++) {
      const y = top + ((bot - top) * k) / (n - 1);
      g.lineTo(cx + Math.max(0, R + deathOff(y, 1)), y);
    }
    g.lineTo(G.x + G.w + far, bot);
    g.closePath();
    g.clip();
  }
  function deathFronts(g: G2, env: Readonly<BossBarEnv>): void {
    const R = deathR();
    if (R <= 0) return;
    const cx = G.px + G.pw * 0.5;
    const m = M!;
    const dawnCore = D.finish === 'dawn' ? P.dawn : null;
    const n = 16;
    for (let pass = 0; pass < 3; pass++) {
      g.beginPath();
      for (let side = 0; side < 2; side++) {
        let started = false;
        for (let k = 0; k <= n; k++) {
          const y = G.py - 0.3 * G.s + ((G.ph + 0.6 * G.s) * k) / n;
          const d = Math.max(0, R + deathOff(y, side));
          const x = side === 0 ? cx - d : cx + d;
          if (x < G.px + 1.5 * G.s || x > G.px + G.pw - 1.5 * G.s) {
            started = false;
            continue;
          }
          if (!started) g.moveTo(x, y);
          else g.lineTo(x, y);
          started = true;
        }
      }
      if (pass === 0) {
        g.strokeStyle = m.deathChar;
        g.lineWidth = 3.2 * G.s;
        g.globalAlpha = 0.9;
      } else if (pass === 1) {
        g.strokeStyle = dawnCore ?? m.deathCore;
        g.lineWidth = 1.3 * G.s;
        g.globalAlpha = 1;
      } else {
        g.strokeStyle = m.deathHot;
        g.lineWidth = 0.5 * G.s;
        g.globalAlpha = env.reduceFlash ? 0.5 : 0.9;
      }
      g.lineJoin = 'round';
      g.stroke();
    }
    g.globalAlpha = 1;
    if (!m.deathGlow && D.finish !== 'dawn') return;
    // 불길의 번짐
    g.globalCompositeOperation = 'lighter';
    const z = 9 * G.s;
    for (let side = 0; side < 2; side++) {
      for (let k = 0; k < 4; k++) {
        const y = G.py + G.ph * (0.12 + 0.25 * k);
        const d = Math.max(0, R + deathOff(y, side));
        const x = side === 0 ? cx - d : cx + d;
        if (x < G.px || x > G.px + G.pw) continue;
        g.globalAlpha = (env.reduceFlash ? 0.22 : 0.42) * (0.8 + 0.2 * Math.sin(clock * 23 + k * 2 + side));
        g.drawImage(B!.fireGlow, x - z, y - z, z * 2, z * 2);
      }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  /**
   * 불길이 닿기 전의 종이: 앞자락 바로 바깥이 검게 그을리고(숯 띠), 그 바깥으로 누런 그을음이 번진다.
   * 남은 종이 안에서만 (deathClip 안에서 부른다). 불이 아닌 가장자리는 숯 띠만, 빛깔은 그 재료의 것
   */
  function deathAhead(g: G2): void {
    const R = deathR();
    if (R <= 0) return;
    const m = M!;
    const cx = G.px + G.pw * 0.5;
    const n = 16;
    const band = (d: number): void => {
      g.beginPath();
      for (let side = 0; side < 2; side++) {
        for (let k = 0; k <= n; k++) {
          const y = G.py - 0.5 * G.s + ((G.ph + G.s) * k) / n;
          const x = side === 0 ? cx - Math.max(0, R + deathOff(y, 0)) - d : cx + Math.max(0, R + deathOff(y, 1)) + d;
          if (k === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
      }
    };
    g.lineJoin = 'round';
    if (m.deathScorch !== null) {
      band(4.5 * G.s);
      g.strokeStyle = m.deathScorch;
      g.lineWidth = 9 * G.s;
      g.globalAlpha = 0.45;
      g.stroke();
      band(2.6 * G.s);
      g.lineWidth = 4.5 * G.s;
      g.globalAlpha = 0.5;
      g.stroke();
    }
    band(1.1 * G.s);
    g.strokeStyle = m.deathChar;
    g.lineWidth = 2.6 * G.s;
    g.globalAlpha = 0.85;
    g.stroke();
    g.globalAlpha = 1;
  }

  /** 첫닭이 쓰러질 때: 타서 벌어진 구멍 너머로 새벽빛이 뚫고 나온다 */
  function deathDawn(g: G2, env: Readonly<BossBarEnv>): void {
    const R = deathR();
    if (R <= 0 || D.finish !== 'dawn') return;
    const p = clamp01((model.deathT - TIMING.DEATH_WAIT) / TIMING.DEATH_BURN);
    const cx = G.px + G.pw * 0.5;
    const cy = G.py + G.ph * 0.5;
    const b = B!;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const amp = (env.reduceFlash ? 0.35 : 0.75) * (p < 0.85 ? 1 : (1 - p) / 0.15);
    const w = 2 * R + 24 * G.s;
    const h = G.ph * 2.4;
    g.globalAlpha = amp;
    g.drawImage(b.dawnGlow, cx - w / 2, cy - h / 2, w, h);
    g.globalAlpha = amp * 0.7;
    g.drawImage(b.dawnGlow, cx - w * 0.3, cy - h * 0.25, w * 0.6, h * 0.5);
    g.restore();
  }

  // ── 획 ──
  /** 덧칠하는 붓머리와 젖은 먹: 열마다 짙기가 다르다. 프레임마다 한 번 깎아 두고, 획을 나눠 찍을 때 같은 그림에서 오려 쓴다 */
  const deepMask = new ColumnMask();
  const wetMask = new ColumnMask();
  let deepOn = false;
  let wetOn = false;

  /** 이번 프레임의 덧칠과 젖은 먹을 깎아 둔다. right = 획을 찍는 오른쪽 끝 */
  function prepareLayers(right: number): void {
    const b = B!;
    deepOn = false;
    if (model.reinkT >= 0 && (model.deepTo > 0 || model.deepFrom > 0)) {
      // 덧칠: 붓이 지나간 자리까지 새 짙기. 붓머리는 6u 에 걸쳐 번진다 (칼로 자른 듯 끊기지 않게)
      const p = easeOut3(model.reinkT / TIMING.REINK);
      const hx = G.sx0 + (right - G.sx0) * p;
      const fz = 6 * G.s;
      if (deepMask.begin(b.deep, b.deep.x, right)) {
        for (let i = deepMask.i0; i < deepMask.i1; i++) {
          const t = smoothstep((deepMask.col(i) - hx + fz * 0.5) / fz);
          deepMask.set(i, model.deepTo + (model.deepFrom - model.deepTo) * t);
        }
        deepMask.finish();
        deepOn = true;
      }
    }
    // 젖은 먹: 갓 그은 자리일수록 짙고 번졌다. 열마다 마른 정도를 따라
    wetOn = false;
    let wa = 2;
    let wb = -1;
    for (let si = 0; si < model.sweeps.length; si++) {
      const sw = model.sweeps[si]!;
      if (!sw.on) continue;
      if (sw.from < wa) wa = sw.from;
      const e = Math.min(sw.to, model.vis);
      if (e > wb) wb = e;
    }
    if (wb <= wa) return;
    const xs = wa <= 0.001 ? b.wet.x : xAt(wa);
    const xe = wb >= model.vis - 1e-4 ? right : xAt(wb);
    if (!wetMask.begin(b.wet, xs, xe)) return;
    // 붓이 내려앉은 자리는 0.9H 에 걸쳐 짙어진다 (그 앞의 마른 획과 칼로 자른 듯 끊기지 않게)
    const land = wa > 0.001 ? 0.9 * G.sh : 0;
    const vis = model.vis;
    for (let i = wetMask.i0; i < wetMask.i1; i++) {
      const x = wetMask.col(i);
      const u = Math.min(vis, clamp01((x - G.sx0) / G.L));
      let a = 0.95 * model.wetness(u);
      if (land > 0) a *= smoothstep((x - xs) / land);
      wetMask.set(i, a);
    }
    wetMask.finish();
    wetOn = true;
  }

  /** 획의 겹(본 획 · 덧칠 · 젖은 먹)을 x0..x1 만큼 찍는다 */
  function strokeLayers(g: G2, x0: number, x1: number): void {
    const b = B!;
    blitRange(g, b.stroke, x0, x1);
    if (deepOn) {
      deepMask.blit(g, x0, x1);
    } else if (model.deep > 0) {
      g.globalAlpha = model.deep;
      blitRange(g, b.deep, x0, x1);
      g.globalAlpha = 1;
    }
    if (wetOn) {
      // 젖은 먹은 종이에만 번진다: 종이띠 위아래 끝 너머(이름 쪽지 · 낮은 칸에서 이름 옆에 쓰는 호칭)로 번진 결이 나가지 않게
      g.save();
      g.beginPath();
      g.rect(x0 - G.sh, G.py + 0.4 * G.s, x1 - x0 + 2 * G.sh, G.ph - 0.8 * G.s);
      g.clip();
      wetMask.blit(g, x0, x1);
      g.restore();
    }
    if (b.split !== null) {
      // 반반: 획의 아래 가닥은 다른 빛깔, 두 가닥 사이로 종이가 가늘게 비친다
      const mid = G.sy + G.sh * 0.52;
      g.save();
      g.beginPath();
      g.rect(x0, mid, x1 - x0, G.sh * 1.5);
      g.clip();
      g.globalAlpha = 0.92;
      blitRange(g, b.split, x0, x1);
      g.restore();
      g.globalAlpha = 0.85;
      g.fillStyle = M!.paper;
      const w = Math.max(1, 0.7 * G.s);
      g.fillRect(x0, mid - w * 0.5 + 0.25 * G.s * Math.sin(x0 * 0.02), x1 - x0, w);
      g.globalAlpha = 1;
    }
    // 울음: 뒤에서 빛을 받은 종이 앞의 획은 빛을 막아 그림자가 된다 (빛이 차오른 아래쪽만).
    // 어두운 종이에 밝은 먹(계룡)은 빛을 받은 종이가 먹만큼 밝아져 획이 묻히므로 그림자를 더 짙게 드리운다
    if (model.crowA > 0.005 && b.sil.w > 0) {
      g.save();
      crowClip(g);
      g.globalAlpha = model.crowA * ((M!.dark ? 0.66 : 0.42) + 0.3 * model.crow);
      blitRange(g, b.sil, x0, x1);
      g.restore();
      g.globalAlpha = 1;
    }
  }

  /** 단계 경계의 틈: 획을 가로지르는 가는 종이 빛 (붓을 잠깐 들었다 다시 댄 자리) */
  function thresholdCuts(g: G2, limit: number): void {
    const n = Math.min(MAX_TICKS, currentThresholds.length);
    if (n === 0) return;
    const b = B!;
    const m = M!;
    const s = G.s;
    g.fillStyle = m.paper;
    for (let i = 0; i < n; i++) {
      const x = xAt(currentThresholds[i]!);
      if (x > limit) continue;
      // 경계 인장이 찍힐 때 함께 드러난다
      const pop = model.introDone ? 1 : clamp01((model.clock - TIMING.TICK_AT - i * TIMING.TICK_GAP) / 0.08);
      if (pop <= 0) continue;
      g.globalAlpha = 0.9 * pop;
      g.beginPath();
      const j = profIndex(x);
      const yt = b.profTop[j]! - 0.6 * s;
      const yb = b.profBot[j]! + 0.6 * s;
      const w = Math.max(0.7, 0.75 * s);
      const k = 4;
      g.moveTo(x - w * 0.5, yt);
      for (let q = 1; q <= k; q++) g.lineTo(x - w * 0.5 + (hash2(q, seed + 70 + i) - 0.5) * 0.7 * s, yt + ((yb - yt) * q) / k);
      for (let q = k; q >= 0; q--) g.lineTo(x + w * 0.5 + (hash2(q, seed + 80 + i) - 0.5) * 0.7 * s, yt + ((yb - yt) * q) / k);
      g.closePath();
      g.fill();
    }
    g.globalAlpha = 1;
  }

  function drawStroke(g: G2): void {
    const b = B!;
    const xV = xAt(model.vis);
    const painting = model.mode === MODE_PAINT;
    const burning = model.mode === MODE_BURN;
    if (model.vis <= 0.0005 && !painting) return;
    const natural = model.end === END_NATURAL && !painting && !burning;
    // 다 긋고 붓을 뗀 끝은 0.12초에 걸쳐 털이 갈라진 끝으로 풀린다 (한 프레임에 튀지 않게)
    const easing = natural && model.endT < TIMING.END_EASE;
    const full = b.stroke.x + b.stroke.w;
    if (natural && !easing) {
      prepareLayers(full);
      strokeLayers(g, b.stroke.x, full);
      thresholdCuts(g, full);
      return;
    }
    const burnt = burning || (!natural && !painting && model.end === END_BURNT);
    const clipX = easing ? xAt(1) + 1.35 * G.sh * easeOut3(model.endT / TIMING.END_EASE) : xV;
    const right = clipX + G.sh * 0.75;
    prepareLayers(right);
    // 끝에서 멀리 떨어진 왼쪽은 오리지 않고 찍는다 (오리는 자리를 줄여 래스터를 아낀다).
    // 나누는 자리는 기기 픽셀 열에 맞춘다: 오린 쪽의 왼쪽 끝도 같은 열이라 둘이 겹치지도 벌어지지도 않는다
    const split = Math.max(b.stroke.x, Math.round((clipX - 1.3 * G.sh) * b.dpr) / b.dpr);
    if (split > b.stroke.x) strokeLayers(g, b.stroke.x, split);
    g.save();
    pathLeftOf(g, clipX, burnt, split);
    g.clip();
    strokeLayers(g, split, right);
    g.restore();
    thresholdCuts(g, clipX - 0.5 * G.sh);
    if (painting) {
      // 붓머리: 먹을 머금은 붓이 종이를 누른 자리. 마른 붓 쪽으로 갈수록 먹이 빠져 옅다
      const i = profIndex(xV);
      const mid = (b.profTop[i]! + b.profBot[i]!) * 0.5;
      const a = 0.95 * (1 - 0.85 * dryness(model.vis));
      if (a > 0.02) {
        g.globalAlpha = a;
        g.drawImage(b.blot, xV + 0.06 * G.sh - b.blotW, mid - b.blotH * 0.5, b.blotW, b.blotH);
        g.globalAlpha = 1;
      }
    }
  }

  function drawGhost(g: G2, gh: Ghost, reduce: boolean): void {
    const b = B!;
    const m = M!;
    const xa = xAt(Math.max(gh.x0, model.vis));
    const xb = xAt(gh.x1);
    if (xb - xa < 0.25) return;
    const c = gh.crumble;
    const stage = c < 0 ? 0 : Math.min(GHOST_STAGES - 1, Math.floor(c * GHOST_STAGES));
    const tex = b.ghost[Math.min(stage, b.ghost.length - 1)]!;
    g.save();
    pathFrayed(g, xa, xb, gh.seed);
    g.clip();
    blitRange(g, tex, xa - G.sh, xb + G.sh);
    if (m.edge === 'gold' && c < 0 && b.ghostLit.w > 0) {
      // 두드려 편 금박 위로 빛이 한 번 비스듬히 쓸고 지나간다 (쇠붙이로 읽히게).
      // 금박의 꼴 그대로 밝힌 그림을 비스듬한 띠로 오려 찍는다: 넓고 옅은 띠 안에 좁고 밝은 심
      const p = (gh.age - 0.04) / 0.38;
      if (p > 0 && p < 1) {
        const span = xb - xa + 2.2 * G.sh;
        const bx = xa - 1.1 * G.sh + span * p;
        const amp = (reduce ? 0.4 : 0.9) * Math.sin(Math.PI * p);
        glintBand(g, bx, 0.5 * G.sh, 0.38 * amp);
        glintBand(g, bx, 0.16 * G.sh, amp);
      }
    }
    g.restore();

    if (m.edge === 'ink') {
      // 먹이 다시 젖어 아래로 흘러내린다: 군데군데 몰려서, 길고 짧게, 몇 줄은 합쳐 굵게
      const s = G.s;
      const grow = Math.min(1, gh.age / 0.45);
      const fade = c >= 0 ? 1 - c : 1;
      const cw = 11 * s;
      const k0 = Math.floor((xa - G.sx0) / cw);
      const k1 = Math.ceil((xb - G.sx0) / cw);
      // 흐르는 줄기는 짙은 먹 (물에 풀린 옅은 자리에서 먹이 아래로 몰린다)
      g.fillStyle = m.ghostLo;
      g.globalAlpha = fade;
      g.beginPath();
      for (let k = k0; k <= k1; k++) {
        const h1 = hash2(k, seed + 70);
        if (vnoise(k * 0.55, seed + 73) < 0.38 && h1 < 0.7) continue;
        const x = G.sx0 + (k + 0.15 + 0.7 * hash2(k, seed + 71)) * cw;
        if (x < xa + 0.5 * s || x > xb - 0.5 * s) continue;
        const yb = b.profBot[profIndex(x)]!;
        const wide = h1 > 0.78;
        const w = (wide ? 2.2 : 1) * (0.8 + 0.9 * hash2(k, seed + 72)) * s;
        // 종이 끝을 넘어 허공에 매달리지는 않는다
        const len = Math.min((2 + 8 * Math.pow(hash2(k, seed + 74), 1.5)) * s, G.py + G.ph - 0.7 * s - yb) * grow;
        if (len <= 0.3 * s) continue;
        const r = w * 0.55;
        g.moveTo(x - w * 0.5, yb - 0.8 * s);
        g.lineTo(x + w * 0.5, yb - 0.8 * s);
        g.lineTo(x + w * 0.32, yb + len);
        g.arc(x, yb + len, r, 0, Math.PI);
        g.lineTo(x - w * 0.5, yb - 0.8 * s);
        g.closePath();
      }
      g.fill();
      g.globalAlpha = 1;
    }
  }

  /** 금박 빛줄기 하나: 가운데 x = bx, 폭 bw 의 비스듬한 띠로 오려 밝힌 금박을 찍는다 (이미 획 꼴로 오려 둔 안에서) */
  function glintBand(g: G2, bx: number, bw: number, alpha: number): void {
    const T = B!.ghostLit;
    const lean = 0.35 * G.sh;
    const y0 = T.y;
    const y1 = T.y + T.h;
    const hw = bw * 0.5;
    g.save();
    g.beginPath();
    g.moveTo(bx - hw + lean, y0);
    g.lineTo(bx + hw + lean, y0);
    g.lineTo(bx + hw - lean, y1);
    g.lineTo(bx - hw - lean, y1);
    g.closePath();
    g.clip();
    g.globalAlpha = alpha;
    blitRect(g, T, bx - hw - lean - 1, y0, bx + hw + lean + 1, y1);
    g.restore();
  }

  /** 서리 끝의 이빨 하나 (홀수 자리만 돋는다). ts = 끝이 있는 자리의 칸 번호 */
  function frostTooth(k: number, ts: number, zs: number): number {
    return k % 2 === 1 ? (1.8 + 2 * hash2(k + ts * 13, seed + 33)) * zs : 0.15 * zs;
  }

  function drawEdge(g: G2, env: Readonly<BossBarEnv>): void {
    const m = M!;
    const b = B!;
    const xV = xAt(model.vis);
    const heat = model.heat;
    const s = G.s;
    const flick = env.reduceFlash ? 1 : 0.82 + 0.18 * Math.sin(clock * 37) * Math.sin(clock * 23 + 1);
    // 큰 피해일수록 탄 끝이 넓게 뜯긴다 (model.tear: 15% 넘게 맞으면 그을린 띠가 2.8배)
    const tear = model.tear;
    const tw = 1 + 1.8 * tear;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    if (tear > 0.04 && m.edge !== 'feather') {
      // 크게 뜯긴 자리: 남은 획 끝이 넓게 그을렸다 (15% 넘게 맞으면 1280 화면에서 20px 남짓, 거의 다 획 안쪽으로)
      charBand(g, xV, (2.5 + 5 * tear) * s, (5 + 9 * tear) * s, 0.03, 26, 0.9);
      g.fillStyle = m.char;
      g.globalAlpha = (m.edge === 'shadow' ? 0.22 : 0.36) * Math.min(1, tear * 1.5);
      g.fill();
      g.globalAlpha = 1;
    }
    switch (m.edge) {
      case 'ember': {
        charBand(g, xV, 1.6 * s * tw, 4.4 * s * tw, 0.05, 12);
        g.fillStyle = m.char;
        g.globalAlpha = 0.92;
        g.fill();
        edgePath(g, xV, 0.04, 0.96);
        if (heat > 0.01) {
          // 타 들어가는 띠: 붉은 테 안에 밝은 심
          g.strokeStyle = P.henRust;
          g.lineWidth = 2.3 * s * (1 + 0.35 * model.tear);
          g.globalAlpha = Math.min(1, heat * 1.4) * 0.9;
          g.stroke();
          g.strokeStyle = m.hot;
          g.lineWidth = 1.45 * s;
          g.globalAlpha = heat * flick;
          g.stroke();
          g.strokeStyle = m.hot2;
          g.lineWidth = 0.55 * s;
          g.globalAlpha = heat * heat;
          g.stroke();
        }
        break;
      }
      case 'frost': {
        // 얼어붙은 끝: 남은 획 끝에 흰 서리 더께가 앉고, 잃은 쪽으로 모난 얼음 이빨이 돋았다 (1배에서 2~4px).
        // 이빨의 바깥 테는 짙은 돌판빛이라 옅은 서리 자리 위에서도 보인다. 끝이 움직이면 이빨도 새로 돋는다
        const i = profIndex(xV);
        const yt = b.profTop[i]! - 0.4 * s;
        const yb = b.profBot[i]! + 0.4 * s;
        const zs = Math.max(1, s);
        const nT = 10;
        const ts = Math.floor(xV / (3 * s));
        charBand(g, xV, 1.2 * s * tw, 2.6 * s * tw, 0.02, 14);
        g.fillStyle = m.char;
        g.globalAlpha = 0.95;
        g.fill();
        g.beginPath();
        for (let k = 0; k <= 8; k++) {
          const y = yt + ((yb - yt) * k) / 8;
          const x = xV + burntOff((y - G.sy) / G.sh, xV) - 1.5 * zs;
          if (k === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        for (let k = nT; k >= 0; k--) {
          const y = yt + ((yb - yt) * k) / nT;
          g.lineTo(xV + burntOff((y - G.sy) / G.sh, xV) + frostTooth(k, ts, zs), y);
        }
        g.closePath();
        g.fillStyle = m.hot;
        g.globalAlpha = 0.6 + 0.35 * Math.max(heat, 0.3);
        g.fill();
        g.lineJoin = 'miter';
        g.beginPath();
        for (let k = 0; k <= nT; k++) {
          const y = yt + ((yb - yt) * k) / nT;
          const x = xV + burntOff((y - G.sy) / G.sh, xV) + frostTooth(k, ts, zs);
          if (k === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.strokeStyle = m.ghostLo;
        g.lineWidth = Math.max(1, 0.6 * s);
        g.globalAlpha = 0.95;
        g.stroke();
        g.lineJoin = 'round';
        break;
      }
      case 'ink': {
        charBand(g, xV, 1.3 * s * tw, 3.6 * s * tw, 0.05, 18);
        g.fillStyle = m.wetRim;
        g.globalAlpha = 0.7 + 0.3 * heat;
        g.fill();
        // 번진 먹
        g.beginPath();
        const i = profIndex(xV);
        const yt = b.profTop[i]!;
        const yb = b.profBot[i]!;
        for (let k = 0; k < 5; k++) {
          const y = yt + ((yb - yt) * (k + 0.5)) / 5;
          const x = xV + burntOff((y - G.sy) / G.sh, xV) + (0.6 + 1.2 * hash2(k, seed + 11)) * s;
          const r = (0.6 + 0.9 * hash2(k, seed + 12)) * s;
          g.moveTo(x + r, y);
          g.arc(x, y, r, 0, 6.2832);
        }
        g.fillStyle = m.wet;
        g.globalAlpha = 0.45 + 0.4 * heat;
        g.fill();
        break;
      }
      case 'feather': {
        edgePath(g, xV);
        g.strokeStyle = m.char;
        g.lineWidth = 1.7 * s * (1 + 0.6 * model.tear);
        g.globalAlpha = 0.85;
        g.stroke();
        // 깃가지처럼 풀린 끝
        const i = profIndex(xV);
        const yt = b.profTop[i]!;
        const yb = b.profBot[i]!;
        g.beginPath();
        for (let k = 0; k < 11; k++) {
          const y = yt + ((yb - yt) * (k + 0.5)) / 11;
          const x = xV + burntOff((y - G.sy) / G.sh, xV);
          const len = (1.6 + 2 * hash2(k, seed + 21)) * s * (0.7 + 0.3 * heat) * (1 + 0.5 * model.tear);
          const up = k < 5.5 ? -1 : 1;
          g.moveTo(x, y);
          g.quadraticCurveTo(x + len * 0.6, y, x + len, y + up * len * 0.55);
        }
        g.strokeStyle = m.hot;
        g.lineWidth = Math.max(0.6, 0.42 * s);
        g.globalAlpha = 0.9;
        g.stroke();
        break;
      }
      case 'gold': {
        charBand(g, xV, 1.2 * s * tw, 3 * s * tw, 0.02, 16);
        g.fillStyle = m.char;
        g.globalAlpha = 0.9;
        g.fill();
        edgePath(g, xV);
        g.strokeStyle = m.hot;
        g.lineWidth = 0.95 * s;
        g.globalAlpha = 0.55 + 0.45 * heat;
        g.stroke();
        g.strokeStyle = m.hot2;
        g.lineWidth = 0.4 * s;
        g.globalAlpha = 0.3 + 0.7 * heat;
        g.stroke();
        break;
      }
      case 'shadow':
      default: {
        charBand(g, xV, 1.8 * s * tw, 4.6 * s * tw, 0.08, 20);
        g.fillStyle = m.char;
        g.globalAlpha = 0.5;
        g.fill();
        edgePath(g, xV, 0.02, 0.98);
        g.strokeStyle = m.ghostLo;
        g.lineWidth = 1.4 * s;
        g.globalAlpha = 0.75;
        g.stroke();
        break;
      }
    }
    g.globalAlpha = 1;
    // 빛나는 재료는 끝이 번진다
    if (heat > 0.02 && (m.edge === 'ember' || m.edge === 'gold' || m.edge === 'frost')) {
      g.globalCompositeOperation = 'lighter';
      const i = profIndex(xV);
      const yt = b.profTop[i]!;
      const yb = b.profBot[i]!;
      const z = (m.edge === 'ember' ? 6.5 : 4.5) * s;
      const amt = (env.reduceFlash ? 0.25 : 0.5) * heat * (m.edge === 'frost' ? 0.45 : 1);
      for (let k = 0; k < 4; k++) {
        const y = yt + ((yb - yt) * (k + 0.5)) / 4;
        const x = xV + burntOff((y - G.sy) / G.sh, xV);
        g.globalAlpha = amt * (0.75 + 0.25 * Math.sin(clock * 29 + k * 1.7));
        g.drawImage(b.glow, x - z, y - z, z * 2, z * 2);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
  }

  /** 단계 인장의 등장 (등장 연출 동안 차례로 튀어 나온다) 0..1 */
  function tickPop(i: number): number {
    return model.introDone ? 1 : clamp01((model.clock - TIMING.TICK_AT - i * TIMING.TICK_GAP) / 0.08);
  }

  /**
   * 단계 인장. 늘 제 경계 자리에 선다 (geo.sealSlots):
   *  - 다 찍힌 인장 (一 二 三 亖), 가까이 붙은 다음 경계는 작은 마름모 표만 — 앞선 인장이 갈라져 떨어진 뒤 제자리에 쿵 찍힌다.
   *  - 넘기면: 인장이 1.8배로 튀어 오르며 금이 하얗게 빛나고, 두 쪽이 반 인장씩 벌어져 돌며 종이 아래로 떨어진다.
   *    종이에는 바랜 붉은 자국이 남는다. 번쩍임은 인장 둘레에만.
   * pass 0 = 자국과 작은 표 (종이 위), 1 = 인장과 갈라지는 두 쪽
   */
  function drawTicks(g: G2, thresholds: readonly number[], env: Readonly<BossBarEnv>, pass: number): void {
    const b = B!;
    const n = Math.min(MAX_TICKS, thresholds.length);
    if (n === 0) return;
    const T = G.tickSize;
    const box = b.tickBox;
    const m = M!;
    for (let i = 0; i < n; i++) {
      const pop = tickPop(i);
      if (pop <= 0) continue;
      const cx = tickX[i]!;
      const cy = G.tickY;
      const cr = model.crack[i]!;
      if (pass === 0) {
        if (cr >= 0) {
          // 떨어져 나간 자리의 자국: 두 쪽이 벌어지며 드러난다
          g.globalAlpha = clamp01((cr - 0.06) / 0.3);
          g.drawImage(b.ticksBroken[i]!, cx - box / 2, cy - box / 2, box, box);
          g.globalAlpha = 1;
        } else if (slot[i] === SEAL_PIP) {
          // 작은 표: 경계 자리 종이 끝에 붉은 마름모 (다음 차례를 기다린다)
          const z = 0.2 * T * (1 + 0.5 * (1 - pop));
          g.globalAlpha = pop;
          g.fillStyle = m.seal;
          g.beginPath();
          g.moveTo(cx, cy - T * 0.18 - z);
          g.lineTo(cx + z * 0.8, cy - T * 0.18);
          g.lineTo(cx, cy - T * 0.18 + z);
          g.lineTo(cx - z * 0.8, cy - T * 0.18);
          g.closePath();
          g.fill();
          g.strokeStyle = m.sealBroken;
          g.lineWidth = Math.max(0.8, 0.35 * G.s);
          g.stroke();
          g.globalAlpha = 1;
        }
        continue;
      }
      const xc = tickCut[i]!;
      if (cr < 0 && slot[i] !== SEAL_FULL) continue;
      if (cr < 0 && Math.abs(cx - xc) > 0.12 * T) {
        // 칸 끝에서 안으로 민 인장: 제 경계(획의 틈) 발치까지 가는 붉은 실 한 올
        const j = profIndex(xc);
        g.strokeStyle = m.seal;
        g.lineWidth = Math.max(1, 0.55 * G.s);
        g.globalAlpha = pop * 0.85;
        g.beginPath();
        g.moveTo(xc, b.profBot[j]! + 0.4 * G.s);
        g.lineTo(cx + (xc - cx) * 0.18, cy - T * 0.52);
        g.stroke();
        g.globalAlpha = 1;
      }
      if (cr < 0) {
        // 등장 때 튀어 나오거나, 작은 표에서 인장으로 쿵 찍힌다
        let sc = 1 + 0.5 * (1 - pop);
        let al = pop;
        const ti = tickIn[i]!;
        if (ti >= 0) {
          const p = ti / STAMP_IN;
          sc = 1 + 0.7 * (1 - p) * (1 - p);
          al = Math.sqrt(clamp01(p * 1.6));
        }
        g.globalAlpha = al;
        g.drawImage(b.ticks[i]!, cx - (box * sc) / 2, cy - (box * sc) / 2, box * sc, box * sc);
        g.globalAlpha = 1;
        continue;
      }
      if (cr >= TIMING.CRACK_FX) continue;
      // 갈라지는 중
      const popK = cr < 0.1 ? easeOut3(cr / 0.1) : 1;
      // 튀어 오른 크기에서 제 크기로 줄며 떨어진다: 0.4초 뒤면 접히는 종이 아래로 빠져 있고, 0.8초에 다 사라진다
      const sc = cr < 0.1 ? 1 + 0.8 * popK : 1.8 - 0.8 * smoothstep((cr - 0.1) / 0.3);
      const fly = Math.max(0, cr - 0.1);
      const fade = 1 - smoothstep((cr - 0.4) / 0.4);
      // 인장 둘레만 잠깐 환하다
      const glowA = cr < 0.3 ? (1 - cr / 0.3) * (1 - cr / 0.3) * (env.reduceFlash ? 0.3 : 0.85) : 0;
      if (glowA > 0.01) {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = glowA;
        const z = T * 1.5 * sc;
        g.drawImage(b.dawnGlow, cx - z, cy - z, z * 2, z * 2);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1;
      }
      for (let half = 0; half < 2; half++) {
        const sgn = half === 0 ? -1 : 1;
        const dx = sgn * 0.5 * T * easeOut3(fly / 0.3);
        const dy = -0.3 * T * Math.sin(Math.min(1, fly / 0.25) * Math.PI * 0.5) + 0.5 * 24 * T * fly * fly;
        g.save();
        g.globalAlpha = fade;
        g.translate(cx + dx, cy + dy);
        g.rotate(sgn * 1.2 * fly);
        g.scale(sc, sc);
        halfPath(g, cracks[i]!, T, half);
        g.clip();
        g.drawImage(b.ticks[i]!, -box / 2, -box / 2, box, box);
        g.restore();
      }
      // 갈라진 금이 하얗게 (두 쪽이 벌어지기 전까지)
      const ka = cr < 0.16 ? 1 : 1 - clamp01((cr - 0.16) / 0.12);
      if (ka > 0.01) {
        g.globalAlpha = ka;
        g.strokeStyle = P.dawnHot;
        g.lineWidth = Math.max(1.2, 1.1 * G.s);
        g.lineJoin = 'round';
        g.beginPath();
        const cl = cracks[i]!;
        for (let p = 0; p < 5; p++) {
          const x = cx + cl[p * 2]! * T * sc;
          const y = cy + cl[p * 2 + 1]! * T * sc;
          if (p === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
        g.globalAlpha = 1;
      }
    }
  }

  /** 단계를 넘긴 자리: 경계에서 금이 획 속으로 위로 번져 들어간다 (하얗게 빛났다가 종이빛 틈으로 남는다) */
  function drawStrokeCracks(g: G2, env: Readonly<BossBarEnv>): void {
    const n = Math.min(MAX_TICKS, currentThresholds.length);
    const b = B!;
    const s = G.s;
    for (let i = 0; i < n; i++) {
      const cr = model.crack[i]!;
      if (cr < 0 || cr > 0.75) continue;
      const xc = tickCut[i]!;
      if (xc > xAt(model.vis) + 0.6 * G.sh) continue;
      const j = profIndex(xc);
      const yb = b.profBot[j]! + 0.6 * s;
      const yt = b.profTop[j]! - 0.4 * s;
      const grow = easeOut3(cr / 0.1);
      const fade = cr < 0.35 ? 1 : 1 - (cr - 0.35) / 0.4;
      const yEnd = yb - (yb - yt) * grow;
      const N = 6;
      g.beginPath();
      for (let k = 0; k <= N; k++) {
        const y = yb - ((yb - yt) * k) / N;
        if (y < yEnd) break;
        const x = xc - 0.12 * G.sh + (hash2(k, seed + 400 + i) - 0.5) * 1.8 * s;
        if (k === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
        // 가지: 획 몸통 안쪽(왼쪽)으로 두 번 갈라진다
        if ((k === 2 || k === 4) && y - 0.1 > yEnd) {
          const bl = (0.35 + 0.35 * hash2(k, seed + 410 + i)) * G.sh * grow;
          g.moveTo(x, y);
          g.lineTo(x - bl, y - (0.15 + 0.2 * hash2(k, seed + 420 + i)) * G.sh * (k === 2 ? 1 : -0.6));
          g.moveTo(x, y);
        }
      }
      g.lineJoin = 'miter';
      g.lineCap = 'round';
      g.strokeStyle = M!.paper;
      g.lineWidth = Math.max(1, 1.3 * s);
      g.globalAlpha = fade;
      g.stroke();
      if (cr < 0.3) {
        g.strokeStyle = P.dawnHot;
        g.lineWidth = Math.max(0.8, 0.65 * s);
        g.globalAlpha = (1 - cr / 0.3) * (env.reduceFlash ? 0.5 : 1);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
  }

  // ── 무적: 종이 윗자락이 꺾여 내려온다 ──
  const fold = { on: false, yC: 0, hole: 0, fh: 0, xl: 0, xr: 0 };
  function foldGeom(): void {
    const f = model.fold;
    fold.on = f > 0.001;
    if (!fold.on) return;
    const s = G.s;
    const c = G.ph * FOLD_DEPTH;
    fold.yC = G.py + c;
    fold.xl = G.sx0 - 6 * s;
    fold.xr = G.sx1 + 4 * s;
    // 꺾여 넘어가는 각 (끝에서 살짝 더 넘어갔다 앉는다)
    const e = f >= 1 ? 1 : smoothstep(f) * (1 + 0.08 * Math.sin(Math.PI * f));
    const cosT = Math.cos(Math.PI * Math.min(1.04, e));
    if (cosT >= 0) {
      // 아직 앞면이 보인다: 위쪽 띠가 일어서며 줄어든다
      fold.hole = fold.yC - c * cosT;
      fold.fh = 0;
    } else {
      fold.hole = fold.yC;
      fold.fh = c * -cosT;
    }
  }
  /** 접혀 나간 자리(구멍)를 빼고 그리게 오린다 */
  function foldClip(g: G2): void {
    const top = G.y - 80 * G.s;
    g.beginPath();
    g.rect(G.x - 200, top, G.w + 400, G.h + 200 * G.s);
    g.rect(fold.xl, top, fold.xr - fold.xl, fold.hole - top);
    g.clip('evenodd');
  }
  function foldTrap(g: G2, dx: number, dy: number, d: number): void {
    g.beginPath();
    g.moveTo(fold.xl + dx, fold.yC + dy);
    g.lineTo(fold.xr + dx, fold.yC + dy);
    g.lineTo(fold.xr - d + dx, fold.yC + fold.fh + dy);
    g.lineTo(fold.xl + d + dx, fold.yC + fold.fh + dy);
    g.closePath();
  }
  function drawFold(g: G2): void {
    if (!fold.on) return;
    const b = B!;
    const m = M!;
    const s = G.s;
    const yC = fold.yC;
    const xl = fold.xl;
    const xr = fold.xr;
    // 구멍의 잘린 양옆
    if (fold.hole > G.py + 0.5 * s) {
      g.strokeStyle = m.rim;
      g.lineWidth = Math.max(1, 0.7 * s);
      g.beginPath();
      g.moveTo(xl, G.py);
      g.lineTo(xl, fold.hole);
      g.moveTo(xr, G.py);
      g.lineTo(xr, fold.hole);
      g.stroke();
    }
    const fh = fold.fh;
    if (fh > 0.3) {
      const d = Math.min(fh * 0.9, (xr - xl) * 0.2);
      // 자락이 드리운 그림자: 아랫자락과 비스듬한 양끝 아래로
      g.fillStyle = m.foldShade;
      foldTrap(g, 1.3 * s, 2.8 * s, d);
      g.fill();
      foldTrap(g, 0.5 * s, 1.2 * s, d);
      g.fill();
      foldTrap(g, 0.2 * s, 0.5 * s, d);
      g.fill();
      // 자락: 종이 뒷면 (꺾인 금을 축으로 뒤집힌 윗자락. 얇아서 획이 거꾸로 비친다)
      g.save();
      foldTrap(g, 0, 0, d);
      g.clip();
      const c = G.ph * FOLD_DEPTH;
      g.save();
      g.translate(0, yC);
      g.scale(1, -fh / c);
      g.translate(0, -yC);
      blit(g, b.paper);
      g.globalAlpha = 0.24;
      blitRange(g, b.stroke, b.stroke.x, xAt(model.vis) + G.sh * 0.5);
      g.restore();
      g.globalAlpha = 0.42;
      g.fillStyle = m.back;
      g.fillRect(xl - 1, yC - 1, xr - xl + 2, fh + 2);
      // 꺾인 자리 바로 아래는 휘어 그늘지고, 아랫자락 끝은 빛을 받는다
      g.globalAlpha = 0.32;
      g.fillStyle = m.fibreDark;
      g.fillRect(xl - 1, yC, xr - xl + 2, Math.min(fh, 1.4 * s));
      g.globalAlpha = 0.5;
      g.fillStyle = P.paperLit;
      g.fillRect(xl - 1, yC + fh - Math.min(fh, 1.1 * s), xr - xl + 2, Math.min(fh, 0.7 * s));
      g.globalAlpha = 1;
      g.restore();
      // 테두리, 비스듬한 양끝의 그늘진 금
      g.lineCap = 'round';
      g.strokeStyle = m.rim;
      g.globalAlpha = 0.95;
      g.lineWidth = Math.max(0.8, 0.55 * s);
      foldTrap(g, 0, 0, d);
      g.stroke();
      g.strokeStyle = m.foldShade;
      g.globalAlpha = 1;
      g.lineWidth = Math.max(1, 1.1 * s);
      g.beginPath();
      g.moveTo(xl + 0.6 * s, yC + 0.6 * s);
      g.lineTo(xl + d + 0.5 * s, yC + fh + 0.6 * s);
      g.moveTo(xr - 0.2 * s, yC + 0.6 * s);
      g.lineTo(xr - d + 0.2 * s, yC + fh + 0.6 * s);
      g.stroke();
    }
    // 꺾인 금: 밝게 선 접힘
    g.strokeStyle = P.paperLit;
    g.globalAlpha = 0.8;
    g.lineWidth = Math.max(1, 0.7 * s);
    g.beginPath();
    g.moveTo(xl + 0.5 * s, yC);
    g.lineTo(xr - 0.5 * s, yC);
    g.stroke();
    g.globalAlpha = 1;
    const tie = smoothstep((model.fold - 0.5) / 0.5);
    if (tie > 0.01) drawBindings(g, tie);
  }

  // 묶음: 접힌 부적을 노끈으로 두세 군데 단단히 감아 매듭지었다 (풀기 전에는 아무것도 닿지 않는다).
  // 끈은 짚빛 심에 짙은 테, 꼰 결, 종이에 드리운 그늘. 매듭에서 끈 두 가닥이 종이 아래로 늘어진다
  const CORD = mix(P.ochre, P.henCream, 0.35);
  const CORD_DARK = mix(P.henRust, P.ink, 0.55);
  /** 묶은 자리 (접힌 자락 왼쪽 끝에서의 몫). 고르게 놓지 않는다 */
  const BIND_U = [0.13, 0.5, 0.84];
  /** 꼰 결 하나하나 (끈의 직각에서 0.6 라디안 기울게) */
  function cordTwists(g: G2, x0: number, y0: number, x1: number, y1: number, w: number): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1) return;
    const ux = dx / len;
    const uy = dy / len;
    const step = Math.max(2.4, 2.2 * G.s);
    const nx = -uy * 0.8 + ux * 0.6;
    const ny = ux * 0.8 + uy * 0.6;
    for (let d = step * 0.6; d < len - step * 0.3; d += step) {
      const cx = x0 + ux * d;
      const cy = y0 + uy * d;
      g.moveTo(cx - nx * w * 0.5, cy - ny * w * 0.5);
      g.lineTo(cx + nx * w * 0.5, cy + ny * w * 0.5);
    }
  }
  /** 노끈 한 토막 (x0,y0)→(x1,y1): 종이에 드리운 그늘, 짙은 테, 짚빛 심, 꼰 결 */
  function cordSeg(g: G2, x0: number, y0: number, x1: number, y1: number, w: number): void {
    const s = G.s;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x0 + 0.9 * s, y0 + 1.2 * s);
    g.lineTo(x1 + 0.9 * s, y1 + 1.2 * s);
    g.strokeStyle = M!.foldShade;
    g.lineWidth = w + 0.8 * s;
    g.stroke();
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.strokeStyle = CORD_DARK;
    g.lineWidth = w + 2 * Math.max(0.7, 0.5 * s);
    g.stroke();
    g.strokeStyle = CORD;
    g.lineWidth = w;
    g.stroke();
    g.beginPath();
    cordTwists(g, x0, y0, x1, y1, w);
    g.strokeStyle = CORD_DARK;
    g.lineWidth = Math.max(0.8, 0.45 * s);
    g.stroke();
  }
  /** 늘어진 끈 꼬리 하나 (매듭에서 아래로 휘어 내려간다). 끝은 풀려 두 가닥으로 갈라졌다 */
  function cordTail(g: G2, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w: number): void {
    const s = G.s;
    g.lineCap = 'round';
    for (let pass = 0; pass < 3; pass++) {
      const o = pass === 0 ? 0.8 * s : 0;
      g.beginPath();
      g.moveTo(x0 + o, y0 + o);
      g.quadraticCurveTo(cx + o, cy + o, x1 + o, y1 + o);
      g.strokeStyle = pass === 0 ? M!.foldShade : pass === 1 ? CORD_DARK : CORD;
      g.lineWidth = pass === 0 ? w * 0.9 : pass === 1 ? w * 0.85 + 2 * Math.max(0.6, 0.45 * s) : w * 0.85;
      g.stroke();
    }
    // 풀린 끝
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x1 - 1.1 * s, y1 + 2.2 * s);
    g.moveTo(x1, y1);
    g.lineTo(x1 + 1 * s, y1 + 2 * s);
    g.strokeStyle = CORD_DARK;
    g.lineWidth = Math.max(0.7, 0.45 * s);
    g.stroke();
  }

  /** 접힌 부적을 두세 군데 감아 묶는다. a = 묶이는 정도 0..1 (끈이 조여 앉는다) */
  function drawBindings(g: G2, a: number): void {
    const s = G.s;
    const w = Math.max(2.2, 2.3 * s);
    // 위로는 꺾인 금까지만 감긴다 (그 위는 접혀 나간 구멍)
    const top = fold.yC - 0.8 * s;
    const bot = G.py + G.ph + 0.8 * s;
    const lean = 0.2 * (bot - top);
    const span = fold.xr - fold.xl;
    const drop = (1 - a) * 5 * s;
    const pitch = w + 1.1 * s;
    g.globalAlpha = a;
    for (let k = 0; k < BIND_U.length; k++) {
      let bx = fold.xl + span * (BIND_U[k]! + (hash2(k, seed + 90) - 0.5) * 0.07);
      // 단계 인장 바로 위는 비켜 묶는다 (늘어진 꼬리가 인장을 가리지 않게)
      for (let i = 0; i < currentThresholds.length && i < MAX_TICKS; i++) {
        const tx = tickX[i]!;
        if (Math.abs(bx - tx) < G.tickSize * 1.3) bx = tx + G.tickSize * 1.6;
      }
      const turns = hash2(k, seed + 91) < 0.45 ? 2 : 3;
      // 뒤로 넘어간 자리: 위아래 끝에 짧게 접힌 끈
      g.fillStyle = CORD_DARK;
      for (let t = 0; t < turns; t++) {
        const x = bx + (t - (turns - 1) / 2) * pitch;
        g.fillRect(x - w * 0.6, bot - 0.6 * s - drop, w * 1.2, 1.4 * s);
        g.fillRect(x + lean - w * 0.6, top - 0.8 * s - drop, w * 1.2, 1.4 * s);
      }
      for (let t = 0; t < turns; t++) {
        const x = bx + (t - (turns - 1) / 2) * pitch;
        cordSeg(g, x, bot - drop, x + lean, top - drop, w);
      }
      // 매듭: 감은 끈 위에 앉은 옹이, 두 꼬리가 종이 아래로 늘어진다 (조금씩 흔들린다)
      const kx = bx + lean * 0.62;
      const ky = top + (bot - top) * 0.3 - drop;
      const sway = Math.sin(clock * 2.1 + k * 1.7) * 0.7 * s;
      const len = (9 + 4 * hash2(k, seed + 92)) * s;
      cordTail(g, kx, ky, kx - 4 * s, ky + len * 0.5, kx - 5 * s + sway, bot + len * 0.6 - drop * 0.5, w);
      cordTail(g, kx, ky, kx + 3.5 * s, ky + len * 0.55, kx + 4.5 * s + sway * 0.8, bot + len * 0.4 - drop * 0.5, w);
      g.save();
      g.translate(kx, ky);
      g.rotate(-0.5 + 0.3 * hash2(k, seed + 93));
      g.beginPath();
      g.ellipse(0, 0, w * 1.25, w * 0.95, 0, 0, Math.PI * 2);
      g.fillStyle = CORD;
      g.fill();
      g.strokeStyle = CORD_DARK;
      g.lineWidth = Math.max(0.8, 0.6 * s);
      g.stroke();
      // 옹이를 가로지르는 고리 한 겹
      g.beginPath();
      g.moveTo(-w * 0.9, -w * 0.15);
      g.quadraticCurveTo(0, w * 0.75, w * 0.9, -w * 0.2);
      g.stroke();
      g.restore();
    }
    g.globalAlpha = 1;
  }

  // ── 울음 ──
  // 새벽빛은 종이 뒤에서 아래부터 차오른다. 빛은 종이만 밝히고 먹은 막는다: 획은 빛 앞에서 오히려 짙어 보인다.
  // 0.85 부터 가득 차 가며 숨 쉬듯 일렁이고(윗선이 굵어진다), 다 차면 종이 위아래 가장자리가 함께 탄다
  /** 가득 차 가는 몫 (0.85 → 0.97) */
  function crowHot(): number {
    return smoothstep((model.crow - 0.85) / 0.12);
  }
  /** 새벽빛 윗선의 물결 */
  function crowWave(x: number): number {
    const s = G.s;
    return Math.sin(x * (0.045 / s) + clock * 2.2) * 0.9 * s + Math.sin(x * (0.11 / s) - clock * 1.3) * 0.5 * s;
  }
  /** 빛의 윗선 (0 = 종이 아래 끝 아래, 0.96 에 종이 위 끝) */
  function crowLevel(): number {
    const k = Math.min(1, model.crow / 0.96);
    return G.py + G.ph + 2 * G.s - (G.ph + 2 * G.s) * k;
  }
  function crowPulse(env: Readonly<BossBarEnv>): number {
    return 1 + crowHot() * (env.reduceFlash ? 0.08 : 0.3) * Math.sin(clock * (env.reduceFlash ? 4 : 9));
  }
  function crowClip(g: G2): void {
    const s = G.s;
    const x0 = G.px;
    const x1 = G.px + G.pw;
    const level = crowLevel();
    g.beginPath();
    g.moveTo(x0, G.py + G.ph + 4 * s);
    for (let k = 0; k <= 14; k++) {
      const x = x0 + ((x1 - x0) * k) / 14;
      g.lineTo(x, level + crowWave(x));
    }
    g.lineTo(x1, G.py + G.ph + 4 * s);
    g.closePath();
    g.clip();
  }
  /** pass 0 = 종이 뒤의 번짐, 1 = 종이에 비친 빛 (획 아래), 2 = 새벽의 윗선과 가장자리 (획 위, 종이 안에서만) */
  function drawCrow(g: G2, env: Readonly<BossBarEnv>, pass: number): void {
    const a = model.crowA;
    if (a <= 0.005) return;
    const b = B!;
    const s = G.s;
    const c = model.crow;
    const hot = crowHot();
    const pulse = crowPulse(env);
    const level = crowLevel();
    if (pass === 0) {
      // 번짐은 종이 둘레에서만 보인다: 종이가 덮을 가운데는 찍지 않는다
      const h = b.halo;
      const y0 = level - 4 * s;
      const yT = G.py + 1.5 * s;
      const yB = G.py + G.ph - 1.5 * s;
      const xl = G.px + 4 * s;
      const xr = G.px + G.pw - 4 * s;
      g.globalAlpha = Math.min(1, a * (0.5 + 0.4 * c + 0.3 * hot) * pulse * veil);
      blitRect(g, h, h.x, y0, h.x + h.w, yT);
      blitRect(g, h, h.x, Math.max(y0, yB), h.x + h.w, h.y + h.h);
      blitRect(g, h, h.x, Math.max(y0, yT), xl, yB);
      blitRect(g, h, xr, Math.max(y0, yT), h.x + h.w, yB);
      g.globalAlpha = 1;
      return;
    }
    // 어두운 종이에 밝은 먹: 빛이 세면 획이 종이에 묻힌다. 어두운 종이는 덜 밝힌다
    const dark = M!.dark;
    if (pass === 1) {
      g.save();
      crowClip(g);
      // 빛이 찬 아래쪽 종이는 통째로 새벽빛 한지가 된다 (결이 그림자로 비친다)
      g.globalAlpha = Math.min(1, a * (0.78 + 0.22 * c) * pulse * (dark ? 0.6 : 1) * veil);
      blit(g, b.lit);
      g.restore();
      g.globalAlpha = 1;
      return;
    }
    const x0 = G.px;
    const x1 = G.px + G.pw;
    g.lineCap = 'round';
    // 아랫자락으로 새는 빛
    g.strokeStyle = P.dawnHot;
    g.lineWidth = Math.max(1, 1.25 * s);
    g.globalAlpha = Math.min(1, a * (0.55 + 0.4 * c) * pulse);
    g.beginPath();
    g.moveTo(x0 + 4 * s, G.py + G.ph - 0.4 * s);
    g.lineTo(x1 - 4 * s, G.py + G.ph - 0.4 * s);
    g.stroke();
    // 새벽의 윗선 (종이 안에서만): 부드럽게 번진 빛의 테 (6~10px) 안에 굵은 새벽빛, 밝은 심. 가득 차 갈수록 굵다
    if (level > G.py + 0.8 * s && level < G.py + G.ph - 0.8 * s) {
      g.save();
      g.beginPath();
      g.rect(x0, G.py, x1 - x0, G.ph);
      g.clip();
      g.beginPath();
      for (let k = 0; k <= 16; k++) {
        const x = x0 + 4 * s + ((x1 - x0 - 8 * s) * k) / 16;
        if (k === 0) g.moveTo(x, level + crowWave(x));
        else g.lineTo(x, level + crowWave(x));
      }
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = P.dawn;
      g.lineWidth = (5.5 + 2 * hot) * s;
      g.globalAlpha = Math.min(1, a * 0.2 * pulse);
      g.stroke();
      g.lineWidth = (3 + 1.2 * hot) * s;
      g.globalAlpha = Math.min(1, a * 0.3 * pulse);
      g.stroke();
      // (길은 save 에 들지 않는다: 아래 두 겹도 같은 물결을 긋는다)
      g.restore();
      g.strokeStyle = P.dawn;
      g.lineWidth = Math.max(1.2, (1.7 + 1.1 * hot) * s);
      g.globalAlpha = Math.min(1, a * 0.9 * pulse);
      g.stroke();
      g.strokeStyle = P.dawnHot;
      g.lineWidth = Math.max(0.6, (0.7 + 0.5 * hot) * s);
      g.globalAlpha = Math.min(1, a * pulse);
      g.stroke();
    }
    // 다 찼다: 종이 윗자락도 타오른다 (아랫자락과 함께 테두리가 빛난다)
    const full = smoothstep((c - 0.94) / 0.05);
    if (full > 0.01) {
      g.beginPath();
      g.moveTo(x0 + 4 * s, G.py + 0.6 * s);
      g.lineTo(x1 - 4 * s, G.py + 0.6 * s);
      g.strokeStyle = P.dawn;
      g.lineWidth = Math.max(1.4, 1.8 * s);
      g.globalAlpha = Math.min(1, a * full * 0.8 * pulse);
      g.stroke();
      g.strokeStyle = P.dawnHot;
      g.lineWidth = Math.max(0.8, 0.8 * s);
      g.globalAlpha = Math.min(1, a * full * pulse);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  /** 울음을 터뜨린 순간: 새벽빛이 종이 전체에 번쩍 들었다가, 밝은 띠 하나가 왼쪽에서 오른쪽으로 훑고 지나간다 */
  function drawFlare(g: G2, env: Readonly<BossBarEnv>): void {
    if (model.flareT < 0) return;
    const b = B!;
    const p = model.flareT / TIMING.FLARE;
    const amp = (1 - p) * (1 - p) * (env.reduceFlash ? 0.35 : 1);
    g.globalAlpha = amp * 0.8 * veil;
    blit(g, b.lit);
    g.save();
    g.beginPath();
    g.rect(G.px, G.py - 2 * G.s, G.pw, G.ph + 4 * G.s);
    g.clip();
    g.globalCompositeOperation = 'lighter';
    const bx = G.px - 12 * G.s + (G.pw + 24 * G.s) * easeOut3(Math.min(1, p * 1.5));
    const zw = 16 * G.s;
    const zh = G.ph * 1.6;
    g.globalAlpha = (env.reduceFlash ? 0.35 : 0.9) * (1 - p);
    g.drawImage(b.dawnGlow, bx - zw, G.py + G.ph * 0.5 - zh / 2, zw * 2, zh);
    g.restore();
    g.globalAlpha = 1;
  }

  function drawSeal(g: G2): void {
    const b = B!;
    const box = b.sealBox;
    if (box <= 0) return;
    if (fall.on && fall.split) {
      // 첫닭: 인장이 금을 따라 두 쪽으로 갈라져, 서로 다른 쪽으로 돌며 떨어진다
      const t = fall.t;
      const fade = t < TIMING.SEAL_FALL - 0.3 ? 1 : clamp01((TIMING.SEAL_FALL - t) / 0.3);
      if (fade <= 0) return;
      const S = G.sealSize;
      for (let half = 0; half < 2; half++) {
        const sgn = half === 0 ? -1 : 1;
        g.save();
        g.globalAlpha = fade;
        g.translate(G.sealX + sgn * (6 * G.s + 30 * G.s * t), G.sealY + (fall.y - G.sealY) * (half === 0 ? 0.8 : 1.15));
        g.rotate(sgn * 1.4 * t);
        halfPath(g, sealCrack, S, half);
        g.clip();
        g.drawImage(b.seal, -box / 2, -box / 2, box, box);
        g.restore();
      }
      g.globalAlpha = 1;
      return;
    }
    if (fall.on) {
      const t = fall.t;
      const fade = t < TIMING.SEAL_FALL - 0.3 ? 1 : clamp01((TIMING.SEAL_FALL - t) / 0.3);
      if (fade <= 0) return;
      g.save();
      g.translate(fall.x, fall.y);
      g.rotate(fall.rot);
      g.globalAlpha = fade;
      g.drawImage(b.seal, -box / 2, -box / 2, box, box);
      g.restore();
      g.globalAlpha = 1;
      return;
    }
    const t = model.clock;
    if (t < TIMING.STAMP_AT) return;
    let sc = 1;
    let al = 1;
    let dy = 0;
    if (t < STAMP_HIT) {
      const p = (t - TIMING.STAMP_AT) / TIMING.STAMP_DROP;
      sc = 1 + 0.8 * (1 - p) * (1 - p);
      al = Math.sqrt(clamp01(p));
      dy = -4 * G.s * (1 - p);
    } else if (t < STAMP_HIT + 0.16) {
      const q = (t - STAMP_HIT) / 0.16;
      sc = 1 - 0.08 * Math.sin(q * Math.PI) * (1 - q * 0.5);
    }
    const w = box * sc;
    g.globalAlpha = al;
    g.drawImage(b.seal, G.sealX - w / 2, G.sealY - w / 2 + dy, w, w);
    g.globalAlpha = 1;
  }

  // ── 글 ──
  /** 글 그림을 왼쪽부터 frac 만큼 드러낸다. 드러나는 끝은 4px 에 걸쳐 옅어진다 (글자를 칼로 자른 듯 보이지 않게) */
  function reveal(g: G2, sp: TextSprite, x: number, y: number, frac: number, dpr: number): void {
    const img = sp.img;
    const W = img.width;
    const H = img.height;
    if (frac >= 1) {
      g.drawImage(img, x, y, W / dpr, H / dpr);
      return;
    }
    const edge = Math.max(2, Math.round(4 * dpr));
    const sw = Math.round((W + edge) * frac);
    const hard = Math.min(W, sw - edge);
    const base = g.globalAlpha;
    if (hard > 0) g.drawImage(img, 0, 0, hard, H, x, y, hard / dpr, H / dpr);
    const q = 4;
    for (let k = 0; k < q; k++) {
      const a0 = Math.max(0, hard + Math.round((edge * k) / q));
      const a1 = Math.min(W, hard + Math.round((edge * (k + 1)) / q));
      if (a1 <= a0) continue;
      g.globalAlpha = base * (1 - (k + 0.5) / q);
      g.drawImage(img, a0, 0, a1 - a0, H, x + a0 / dpr, y, (a1 - a0) / dpr, H / dpr);
    }
    g.globalAlpha = base;
  }

  /** 기기 픽셀에 맞춘다 (반 픽셀에 걸친 글은 흐리다) */
  const snap = (v: number, dpr: number): number => Math.round(v * dpr) / dpr;

  /** 이름을 쓴 쪽지의 자리 (drawTab 이 채운다: 종이보다 먼저 그려 아랫자락이 부적 종이에 이어진다) */
  const tab: Box = { x0: 0, x1: 0, y0: 0, y1: 0 };
  const tabGlyph: Box = { x0: 0, x1: 0, y0: 0, y1: 0 };

  function nameSprites(s: Readonly<BossBarState>, env: Readonly<BossBarEnv>): { sp: TextSprite; tp: TextSprite | null } {
    const dpr = env.dpr;
    const nst = nameStyle;
    nst.size = Math.round(G.nameSize * dpr);
    // 이름은 굵은 획보다 가늘어 같은 먹이라도 흐려 보인다: 종이와 더 떼어 쓴다 (반반 · 어미의 쪽지)
    nst.color = nameInk;
    const sp = textOf(nameC, env, s.name, nst);
    if (s.title === '') return { sp, tp: null };
    const st = titleStyle;
    st.size = Math.round(G.titleSize * dpr);
    if (G.titleInline) {
      // 낮은 칸: 호칭도 쪽지 위에 먹으로 (이름 오른쪽에 붙여 쓴다)
      st.color = mix(M!.ink, M!.paper, 0.3);
      st.outline = undefined;
    } else {
      st.color = P.paper;
      st.outline = P.ink;
      // 작은 글은 테두리가 받침을 먹는다: 1~2 기기 픽셀만
      st.outlineWidth = Math.max(1, Math.round(st.size * 0.1));
    }
    return { sp, tp: textOf(titleC, env, s.title, st) };
  }

  /**
   * 이름 쪽지: 부적 머리에 붙은 작은 종이 (같은 종이, 위 끝은 칼로 자르다 조금 비뚤었다). 이름은 그 위에 부적의 먹으로 쓴다.
   * 종이 띠보다 먼저 그린다: 아랫자락이 부적 종이 밑으로 들어가 한 장으로 이어진다
   */
  function drawTab(g: G2, s: Readonly<BossBarState>, env: Readonly<BossBarEnv>): void {
    const p = model.introDone ? 1 : easeOut3((model.clock - TIMING.NAME_AT + 0.08) / (TIMING.NAME_DUR * 0.7));
    if (p <= 0) return;
    const dpr = env.dpr;
    const { sp, tp } = nameSprites(s, env);
    const m = M!;
    const u = G.u;
    nameTab(G, sp.w / dpr, tp !== null && G.titleInline ? 0.6 * G.titleSize + tp.w / dpr : 0, tab, tabGlyph);
    // 보이는 쪽지는 종이띠 윗변까지다. 아랫자락은 종이띠 밑으로 조금 더 들어가 한 장으로 이어진다
    tab.y1 = G.py + 2 * G.s;
    const x1 = tab.x0 + (tab.x1 - tab.x0) * p;
    const cut = 2.2 * u;
    const path = (dx: number, dy: number): void => {
      g.beginPath();
      g.moveTo(tab.x0 + dx, tab.y1 + dy);
      g.lineTo(tab.x0 + dx, tab.y0 + cut + dy);
      g.lineTo(tab.x0 + cut + dx, tab.y0 + dy);
      // 위 끝: 조금 비뚤게 자른 자리
      const n = 6;
      for (let k = 1; k <= n; k++) {
        const x = tab.x0 + cut + ((x1 - tab.x0 - cut) * k) / n;
        g.lineTo(x + dx, tab.y0 + (hash2(k, seed + 500) - 0.5) * 0.9 * G.s + (k === n ? 0.6 * u : 0) + dy);
      }
      g.lineTo(x1 + dx, tab.y1 + dy);
      g.closePath();
    };
    g.globalAlpha = veil;
    path(1.1 * G.s, 1.4 * G.s);
    g.fillStyle = m.shadow;
    g.fill();
    path(0, 0);
    g.fillStyle = m.paper;
    g.fill();
    g.strokeStyle = m.rim;
    g.lineWidth = Math.max(1, 0.7 * G.s);
    g.stroke();
    // 쪽지의 결 몇 가닥
    g.strokeStyle = alpha(m.fibreDark, 0.25);
    g.lineWidth = Math.max(0.6, 0.3 * G.s);
    g.beginPath();
    for (let k = 0; k < 5; k++) {
      const x = tab.x0 + (x1 - tab.x0) * hash2(k, seed + 510);
      const y = tab.y0 + 2 * u + (tab.y1 - tab.y0 - 4 * u) * hash2(k, seed + 511);
      g.moveTo(x, y);
      g.lineTo(x + (2 + 3 * hash2(k, seed + 512)) * G.s, y + (hash2(k, seed + 513) - 0.5) * G.s);
    }
    g.stroke();
    g.globalAlpha = 1;
  }

  function drawNames(g: G2, s: Readonly<BossBarState>, env: Readonly<BossBarEnv>): void {
    const dpr = env.dpr;
    const t = model.clock;
    const { sp, tp } = nameSprites(s, env);
    const p = model.introDone ? 1 : easeOut3((t - TIMING.NAME_AT) / TIMING.NAME_DUR);
    // 붓으로 쓰듯 왼쪽부터 드러난다. 종이가 옅어져도(veil) 이름은 덜 옅어진다: 비친 바닥 위에서도 이름이 읽힌다
    g.globalAlpha = 1 - (1 - veil) * 0.35;
    if (p > 0) reveal(g, sp, snap(G.nameX - sp.ox / dpr, dpr), snap(G.nameY - sp.oy / dpr, dpr), p, dpr);
    g.globalAlpha = 1;
    if (tp === null) return;
    const q = model.introDone ? 1 : clamp01((t - TIMING.TITLE_AT) / TIMING.TITLE_DUR);
    if (q <= 0) return;
    // 호칭은 이름 뒤에 그린다: 받침이 쪽지 위 끝에 걸쳐도 묻히지 않는다 (geo 가 글자끼리는 닿지 않게 띄웠다).
    // 낮은 칸에서는 이름 오른쪽에 붙여 쓴다
    const tx = G.titleInline ? G.nameX + sp.w / dpr + 0.6 * G.titleSize : G.nameX + 0.6 * G.u;
    const y = q >= 1 ? G.titleY : G.titleY + (1 - q) * 2 * G.u;
    g.globalAlpha = q * veil;
    g.drawImage(tp.img, snap(tx - tp.ox / dpr, dpr), snap(y - tp.oy / dpr, dpr), tp.img.width / dpr, tp.img.height / dpr);
    g.globalAlpha = 1;
  }

  function drawBark(g: G2, env: Readonly<BossBarEnv>): void {
    if (model.bark === null || model.barkA <= 0) return;
    const dpr = env.dpr;
    const st = barkStyle;
    st.size = Math.round(G.barkSize * dpr);
    st.outlineWidth = Math.max(2, Math.round(st.size * 0.16));
    const sp = textOf(barkC, env, model.bark, st);
    const p = easeOut3(model.barkT / 0.3);
    const x = snap(G.x + G.w * 0.5 - (sp.w / dpr) * 0.5 - sp.ox / dpr, dpr);
    if (veil < 0.995) {
      // 우두머리가 칸 밑에 든 동안: 대사 뒤에 먹빛 받침 (우두머리 그림 위에서도 읽히게)
      const k = (1 - veil) / (1 - VEIL);
      const w = sp.w / dpr + 12 * G.u;
      const h = G.barkSize * 1.45;
      g.globalAlpha = 0.6 * k * model.barkA;
      g.fillStyle = P.ink;
      g.beginPath();
      g.roundRect(G.x + G.w * 0.5 - w / 2, G.barkY - h * 0.52, w, h, h * 0.3);
      g.fill();
    }
    g.globalAlpha = model.barkA;
    reveal(g, sp, x, snap(G.barkY - sp.oy / dpr, dpr), p, dpr);
    g.globalAlpha = 1;
  }

  // 이름은 쪽지 위에 부적의 먹으로 (빛깔은 그릴 때 정한다). 쪽지가 받쳐 주므로 테두리는 없다
  const nameStyle: TextStyle = { role: 'display', size: 16, weight: 900, color: P.ink };
  const titleStyle: TextStyle = { role: 'read', size: 12, weight: 700, color: P.paper, outline: P.ink };
  const barkStyle: TextStyle = { role: 'read', size: 12, weight: 700, color: P.paperLit, outline: P.ink };

  function draw(g: G2, s: Readonly<BossBarState>, env: Readonly<BossBarEnv>, dtIn: number): void {
    const t0 = now();
    const dt = dtIn > 0 ? (dtIn < 0.1 ? dtIn : 0.1) : 0;
    if (s.uid !== model.uid || s.id !== model.bossId || (model.done && !s.dead)) {
      parts.clear();
      fall.on = false;
      dice.reseed((s.uid * 7919 + 17) >>> 0);
    }
    ensure(s, env, dt);
    const m = M!;
    model.crumbleDur = m.crumbleDur;
    model.hold = m.hold;
    currentThresholds = s.thresholds;
    model.update(s, dt);
    clock += dt;
    if (!model.shown || model.done) {
      parts.clear();
      fall.on = false;
      stats.ms = now() - t0;
      stats.parts = 0;
      return;
    }
    bakeStep();
    env0 = env;
    placeTicks(dt);
    drainEvents(env);
    emitFrame(dt, env);
    parts.update(dt);
    if (fall.on) {
      fall.t += dt;
      fall.vy += 520 * G.s * dt;
      fall.x += fall.vx * dt;
      fall.y += fall.vy * dt;
      fall.rot += fall.vr * dt;
    }

    // 싸움터 위쪽으로 간 우두머리를 가리지 않게 옅어진다 (등장과 쓰러짐은 체력바가 주인공이라 그대로 둔다)
    const under = env.under ?? 0;
    const showcase = model.deathT >= 0 || model.clock < TIMING.INTRO_END;
    if (showcase) veiled = false;
    else if (under > VEIL_ON) veiled = true;
    else if (under < VEIL_OFF) veiled = false;
    const goal = veiled ? VEIL : 1;
    veil = Math.abs(goal - veil) < 0.004 ? goal : veil + (goal - veil) * Math.min(1, dt / VEIL_EASE);
    paint(g, s, env);
    stats.parts = parts.n;
    stats.ms = now() - t0;
  }

  /** 두루마리의 축 (계룡): 옻칠한 검붉은 막대에 금 마구리. x = 축의 가운데 */
  const ROD = mix(P.henBlack, P.glaze, 0.4);
  const ROD_LIT = mix(P.glaze, P.persimmon, 0.3);
  const ROD_CAP = mix(P.ochre, P.dawn, 0.45);
  function drawRod(g: G2, x: number): void {
    const s = G.s;
    const w = 3.4 * s;
    const top = G.py - 3.2 * s;
    const bot = G.py + G.ph + 3.2 * s;
    g.fillStyle = M!.shadow;
    g.fillRect(x - w / 2 + 0.9 * s, top + 1.2 * s, w, bot - top);
    g.fillStyle = ROD;
    g.fillRect(x - w / 2, top, w, bot - top);
    g.fillStyle = ROD_LIT;
    g.fillRect(x - w * 0.22, top, w * 0.18, bot - top);
    g.fillStyle = ROD_CAP;
    for (const y of [top - 1.4 * s, bot - 1 * s]) {
      g.beginPath();
      g.roundRect(x - w * 0.75, y, w * 1.5, 2.4 * s, 0.8 * s);
      g.fill();
    }
    g.strokeStyle = mix(P.henRust, P.ink, 0.5);
    g.lineWidth = Math.max(0.8, 0.4 * s);
    g.beginPath();
    g.roundRect(x - w * 0.75, top - 1.4 * s, w * 1.5, 2.4 * s, 0.8 * s);
    g.roundRect(x - w * 0.75, bot - 1 * s, w * 1.5, 2.4 * s, 0.8 * s);
    g.stroke();
  }

  /** 한 프레임의 그림 (draw 가 셈을 마친 뒤) */
  function paint(g: G2, s: Readonly<BossBarState>, env: Readonly<BossBarEnv>): void {
    const m = M!;
    const b = B!;
    const gs = G.s;
    const dying = model.deathT >= TIMING.DEATH_WAIT;
    const burnedOut = model.deathT >= TIMING.DEATH_WAIT + TIMING.DEATH_BURN;
    const unroll = model.clock < TIMING.UNROLL ? easeOut3(model.clock / TIMING.UNROLL) : 1;
    const shake = (env as EnvShake).shake;
    const jk = typeof shake === 'number' && Number.isFinite(shake) ? Math.max(0, Math.min(1, shake)) : 1;

    g.save();
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    if (!sameRect(G, Gn) && G.w > 0 && G.h > 0) {
      // 창을 끄는 중: 구워 둔 그림을 새 칸에 맞춰 늘린다 (멈추면 새로 굽는다)
      g.translate(Gn.x, Gn.y);
      g.scale(Gn.w / G.w, Gn.h / G.h);
      g.translate(-G.x, -G.y);
    }
    // 움찔함은 기기 픽셀 단위로 (반 픽셀 옮기면 구운 그림이 다시 걸러져 흐려지고 나눠 찍은 이음매가 보인다)
    // 움찔하는 폭은 자리 단위(u)로 잰다: 획이 굵어졌다고 종이가 더 크게 흔들리지는 않는다
    g.translate(Math.round(model.jx * G.u * jk * env.dpr) / env.dpr, Math.round(model.jy * G.u * jk * env.dpr) / env.dpr);
    if (!burnedOut) {
      if (dying) {
        g.save();
        deathClip(g);
      }
      const cxP = G.px + G.pw * 0.5;
      const hw = G.pw * 0.5 * unroll + 0.5 * gs;
      if (unroll < 1) {
        g.save();
        g.beginPath();
        g.rect(cxP - hw, G.y - 20 * gs, hw * 2, G.h + 40 * gs);
        g.clip();
      }
      foldGeom();
      if (fold.on) {
        g.save();
        foldClip(g);
      }
      drawCrow(g, env, 0);
      drawTab(g, s, env);
      if (veil < 0.995) {
        // 옅어진 종이 뒤의 먹빛 받침: 밑에 든 우두머리의 빛깔이 빈 자리로 비쳐 남은 획처럼 읽히지 않게
        const k = (1 - veil) / (1 - VEIL);
        g.globalAlpha = 0.62 * k;
        g.fillStyle = P.ink;
        g.fillRect(G.px + 2 * gs, G.py + 0.8 * gs, G.pw - 4 * gs, G.ph - 1.6 * gs);
      }
      g.globalAlpha = veil;
      blit(g, b.paper);
      g.globalAlpha = 1;
      drawCrow(g, env, 1);
      // 획이 있던 자리의 얼룩 (한 번이라도 그은 곳까지)
      if (model.scorch > model.vis + 0.002) {
        g.globalAlpha = (m.dark ? 0.55 : 0.5) * veil;
        blitRange(g, b.stain, xAt(model.vis) - G.sh * 0.6, xAt(model.scorch) + (model.scorch > 0.99 ? G.sh * 1.4 : 0));
        g.globalAlpha = 1;
      }
      parts.drawUnder(g, m.colors);
      drawStroke(g);
      drawStrokeCracks(g, env);
      parts.drawSplats(g, m.colors);
      for (let gi = 0; gi < model.ghosts.length; gi++) if (model.ghosts[gi]!.on) drawGhost(g, model.ghosts[gi]!, env.reduceFlash);
      if (model.end === END_BURNT && model.mode !== MODE_PAINT && model.vis > 0.0005) drawEdge(g, env);
      drawCrow(g, env, 2);
      drawFlare(g, env);
      if (fold.on) g.restore();
      drawFold(g);
      if (unroll < 1) g.restore();
      if (D.motif === 'scroll') {
        // 두루마리: 펴지는 동안에는 축이 양옆으로 굴러 가고, 다 펴지면 종이 양 끝을 붙든다
        drawRod(g, unroll < 1 ? cxP - hw : G.px);
        drawRod(g, unroll < 1 ? cxP + hw : G.px + G.pw);
      } else if (unroll < 1) {
        // 말려 있던 두 끝: 두루마리가 양옆으로 굴러 가며 가늘어진다 (종이 끝 안쪽에서)
        const rw = (5.5 * Math.sqrt(1 - unroll) + 1) * gs;
        const ry = rw * 0.2;
        const top = G.py - 0.6 * gs;
        const hgt = G.ph + 1.2 * gs;
        for (let side = -1; side <= 1; side += 2) {
          const x = side > 0 ? cxP + hw - rw : cxP - hw;
          // 몸통
          g.fillStyle = m.back;
          g.fillRect(x, top, rw, hgt);
          // 빛 받는 결과 그늘진 결 (평평한 띠 두 줄)
          g.fillStyle = P.paperLit;
          g.globalAlpha = 0.5;
          g.fillRect(x + rw * (side > 0 ? 0.2 : 0.62), top, rw * 0.16, hgt);
          g.fillStyle = m.fibreDark;
          g.globalAlpha = 0.45;
          g.fillRect(x + rw * (side > 0 ? 0.74 : 0.04), top, rw * 0.22, hgt);
          g.globalAlpha = 1;
          // 위아래 마구리: 말린 종이의 소용돌이
          for (let e = 0; e < 2; e++) {
            const cy = e === 0 ? top : top + hgt;
            g.fillStyle = m.paper;
            g.beginPath();
            g.ellipse(x + rw * 0.5, cy, rw * 0.5, ry, 0, 0, Math.PI * 2);
            g.fill();
            g.strokeStyle = m.rim;
            g.lineWidth = 0.35 * gs;
            g.beginPath();
            g.ellipse(x + rw * 0.5, cy, rw * 0.5, ry, 0, 0, Math.PI * 2);
            g.moveTo(x + rw * 0.5 + rw * 0.3, cy);
            g.ellipse(x + rw * 0.5, cy, rw * 0.3, ry * 0.6, 0, 0, Math.PI * 1.6);
            g.stroke();
          }
        }
      }
      if (dying) deathAhead(g);
      if (b.tickBox > 0) {
        drawTicks(g, s.thresholds, env, 0);
        drawTicks(g, s.thresholds, env, 1);
      }
      drawNames(g, s, env);
      if (dying) {
        g.restore();
        deathDawn(g, env);
        deathFronts(g, env);
      }
    }
    drawSeal(g);
    parts.drawOver(g, m.colors, b, env.reduceFlash);
    drawBark(g, env);
    g.restore();
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  return {
    draw,
    get busy() {
      return model.busy;
    },
    reset() {
      model.reset();
      parts.clear();
      fall.on = false;
    },
    destroy() {
      model.reset();
      parts.clear();
      bk = null;
      pend = null;
      B = null;
      M = null;
      kId = '\u0000';
    },
    stats,
  };
}
