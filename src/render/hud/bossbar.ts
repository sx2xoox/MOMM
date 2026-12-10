/**
 * 우두머리 체력바: 부적 한 장. 누런 종이 띠에 주사(붉은 먹)로 그은 굵은 획이 체력이다.
 * docs/DESIGN.md 6장 "우두머리 체력바"가 이 그림의 약속이다.
 *
 *  - 닳을 때: 획의 오른쪽 끝이 탄다. 불씨 선이 120~220ms 동안 왼쪽으로 먹어 들어가고,
 *    잃은 자리는 0.5초쯤 검게 남았다가(얼마나 맞았는지 보이게) 재가 되어 날린다. 4% 넘게 맞으면 종이가 움찔한다.
 *    잇달아 맞으면 불길이 이어서 먹는다. 가장자리의 성질(skin.edge)마다 타는 꼴이 다르다:
 *    불씨는 빛나는 선과 불티, 서리는 얼었다 얼음 조각으로 떨어지고, 먹은 번져 아래로 흐르고,
 *    깃털은 깃이 되어 떠오르고, 금가루는 금박으로 벗겨지고, 그림자는 김이 되어 위로 흩어진다.
 *  - 차오를 때(등장, 회복): 붓이 왼쪽에서 오른쪽으로 긋는다. 앞은 젖은 먹이 종이에 번지고, 붓끝 앞으로 먹이 튄다.
 *  - 등장: 종이가 가운데서 펴지고(0.35초), 이름이 쓰이고, 획이 그어지고(0.9초), 인장이 쿵 찍힌다(sfx 'ui_stamp').
 *  - 단계 경계: 획 위의 작은 눈금과 띠 아래의 작은 인장(一 二 三). 넘기면 인장이 갈라지고 종이가 한 번 하얗게 번쩍인 뒤
 *    남은 획을 붓이 조금 더 짙게 덧칠한다.
 *  - 무적: 종이 윗자락이 접혀 획을 덮는다. 울음: 종이 뒤에서 새벽빛이 아래부터 차오른다.
 *  - 쓰러질 때: 부적이 가운데부터 타서 없어지고, 인장만 남았다가 마지막에 떨어진다.
 *
 * 그림은 칸 크기·배율·생김새가 바뀔 때만 굽고(bossbar/bake.ts), 프레임마다는 찍고 오리기만 한다.
 */
import { P } from '../palette';
import type { BossBarEnv, BossBarLayer, BossBarState } from './bossSlot';
import type { TextSprite, TextStyle } from './text';
import { bakeAll, BROKEN_DROP, BROKEN_DX, BROKEN_DY, BROKEN_ROT, crackLine, halfPath, type Baked, type Tex } from './bossbar/bake';
import { emptyGeo, layoutGeo } from './bossbar/geo';
import { C, materialOf, type Material } from './bossbar/material';
import {
  BarModel,
  EV_BIG,
  EV_BURN_ALL,
  EV_CRUMBLE,
  EV_HIT,
  EV_PHASE,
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
import { K, Parts } from './bossbar/parts';

type G2 = CanvasRenderingContext2D;

/** 체력바 + 시연장이 읽는 재기 */
export interface BossBarView extends BossBarLayer {
  readonly stats: { ms: number; parts: number; bakes: number };
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut3 = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);
const easeIn2 = (t: number): number => clamp01(t) * clamp01(t);
const backOut = (t: number): number => {
  const x = clamp01(t) - 1;
  return 1 + 2.4 * x * x * x + 1.4 * x * x;
};

/** 불씨 선의 꼭짓점 수 (획의 띠를 위에서 아래로) */
const EDGE_N = 20;
const V0 = -0.62;
const V1 = 1.62;

interface TextCache {
  text: string;
  size: number;
  ver: number;
  sp: TextSprite | null;
}

export function createBossBar(): BossBarView {
  const model = new BarModel();
  const parts = new Parts(420);
  const dice = new Dice(0x5eed);
  const G = emptyGeo();
  let M: Material | null = null;
  let B: Baked | null = null;
  let skinRef: unknown = null;
  let skinId = '';
  let bakedDpr = 0;
  let bakedVer = -1;
  let seed = 1;
  let geoDirty = true;
  const stats = { ms: 0, parts: 0, bakes: 0 };
  const cracks: Float32Array[] = [];
  for (let i = 0; i < MAX_TICKS; i++) {
    const a = new Float32Array(10);
    crackLine(i, a);
    cracks.push(a);
  }

  const nameC: TextCache = { text: '', size: 0, ver: -1, sp: null };
  const titleC: TextCache = { text: '', size: 0, ver: -1, sp: null };
  const barkC: TextCache = { text: '', size: 0, ver: -1, sp: null };

  // 쓰러질 때 떨어지는 인장
  const fall = { on: false, t: 0, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0 };
  // 단계 인장이 갈라질 때 터진 자리
  let clock = 0;

  const now = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);

  function textOf(cache: TextCache, env: Readonly<BossBarEnv>, text: string, style: TextStyle): TextSprite {
    if (cache.sp === null || cache.text !== text || cache.size !== style.size || cache.ver !== env.painter.version) {
      cache.text = text;
      cache.size = style.size;
      cache.ver = env.painter.version;
      cache.sp = env.painter.sprite(text, style);
    }
    return cache.sp;
  }

  // ── 자리 셈 ──
  const xAt = (f: number): number => G.sx0 + f * G.L;

  /** 탄 끝의 들쭉날쭉: v = 획 띠 안의 높이(0 위 … 1 아래), x = 끝의 자리. 끝이 움직이면 꼴도 천천히 바뀐다 */
  function burntOff(v: number, x: number): number {
    const A = G.sh * 0.34;
    return A * ((vnoise(v * 1.7 + x * (0.04 / G.s), seed + 5) - 0.5) * 1.55 + (vnoise(v * 3.9 + x * (0.09 / G.s), seed + 6) - 0.5) * 0.6);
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

  /** 획 끝 왼쪽의 자리 (끝의 생김새를 따라) */
  function pathLeftOf(g: G2, x: number, burnt: boolean): void {
    const T = B!.stroke;
    g.beginPath();
    g.moveTo(T.x - 2, T.y - 2);
    for (let k = 0; k < EDGE_N; k++) {
      const v = V0 + ((V1 - V0) * k) / (EDGE_N - 1);
      g.lineTo(x + (burnt ? burntOff(v, x) : brushOff(v)), G.sy + v * G.sh);
    }
    g.lineTo(T.x - 2, T.y + T.h + 2);
    g.closePath();
  }

  /** 두 탄 끝 사이 */
  function pathBetween(g: G2, xa: number, xb: number): void {
    g.beginPath();
    for (let k = 0; k < EDGE_N; k++) {
      const v = V0 + ((V1 - V0) * k) / (EDGE_N - 1);
      const y = G.sy + v * G.sh;
      if (k === 0) g.moveTo(xa + burntOff(v, xa), y);
      else g.lineTo(xa + burntOff(v, xa), y);
    }
    for (let k = EDGE_N - 1; k >= 0; k--) {
      const v = V0 + ((V1 - V0) * k) / (EDGE_N - 1);
      g.lineTo(xb + burntOff(v, xb), G.sy + v * G.sh);
    }
    g.closePath();
  }

  /** 탄 끝을 따라 획 몸통 안에서만 긋는 선 */
  function edgePath(g: G2, x: number, from = 0, to = 1): void {
    const b = B!;
    const i = profIndex(x);
    const yt = b.profTop[i]!;
    const yb = b.profBot[i]!;
    g.beginPath();
    const n = 14;
    for (let k = 0; k <= n; k++) {
      const f = from + ((to - from) * k) / n;
      const y = yt + (yb - yt) * f;
      const px = x + burntOff((y - G.sy) / G.sh, x);
      if (k === 0) g.moveTo(px, y);
      else g.lineTo(px, y);
    }
  }

  /** 구운 그림의 x0..x1 (CSS) 만 찍는다 */
  function blitRange(g: G2, T: Tex, x0: number, x1: number): void {
    const a = Math.max(T.x, x0);
    const b = Math.min(T.x + T.w, x1);
    if (b - a <= 0.01) return;
    const k = T.c.width / T.w;
    g.drawImage(T.c, (a - T.x) * k, 0, (b - a) * k, T.c.height, a, T.y, b - a, T.h);
  }

  function blit(g: G2, T: Tex): void {
    g.drawImage(T.c, T.x, T.y, T.w, T.h);
  }

  // ── 굽기 ──
  function ensure(s: Readonly<BossBarState>, env: Readonly<BossBarEnv>): void {
    if (layoutGeo(G, env.rect)) geoDirty = true;
    let dirty = geoDirty || B === null;
    if (s.skin !== skinRef || s.id !== skinId) {
      skinRef = s.skin;
      skinId = s.id;
      M = materialOf(s.skin);
      seed = seedOf(`${s.id}|${s.skin.seal}|${s.skin.edge}`) % 100000;
      dirty = true;
    }
    if (env.dpr !== bakedDpr || env.painter.version !== bakedVer) dirty = true;
    if (!dirty) return;
    bakedDpr = env.dpr;
    bakedVer = env.painter.version;
    geoDirty = false;
    B = bakeAll(G, M!, env.dpr, seed, s.skin.seal, env.fonts.display);
    parts.s = G.s;
    stats.bakes++;
  }

  // ── 입자 ──
  function emitMaterial(x: number, y: number, power: number, up: number): void {
    const s = G.s;
    const m = M!;
    const r = dice;
    switch (m.edge) {
      case 'ember':
        if (r.next() < 0.55) parts.add(K.SPARK, x, y, r.range(-20, 70) * s * power, -r.range(40, 150) * s * power, r.range(0.22, 0.55), 0, C.HOT2);
        else parts.add(K.ASH, x, y, r.range(-10, 45) * s * power, r.range(-35, 10) * s * up, r.range(0.6, 1.15), r.range(0.5, 1.15) * s, r.next() < 0.5 ? C.P1 : r.next() < 0.5 ? C.P2 : C.P3, r.range(0, 6.3), r.range(-7, 7), r.range(0, 6.3));
        break;
      case 'frost':
        parts.add(K.CHIP, x, y, r.range(-15, 60) * s * power, -r.range(15, 80) * s * power, r.range(0.5, 0.95), r.range(0.7, 1.7) * s, C.P1, r.range(0, 6.3), r.range(-14, 14));
        break;
      case 'ink':
        parts.add(K.DRIP, x, y, r.range(-6, 6) * s, r.range(5, 40) * s * power, r.range(0.5, 0.9), r.range(0.42, 0.85) * s, r.next() < 0.6 ? C.P1 : C.P2);
        break;
      case 'feather':
        parts.add(K.FEATHER, x, y, r.range(0, 45) * s * power, -r.range(10, 45) * s * power * up, r.range(0.9, 1.5), B!.featherLen * r.range(0.55, 0.95), r.next() < 0.5 ? 0 : 1, 0, 0, r.range(0, 6.3), r.range(-0.7, 0.7));
        break;
      case 'gold':
        parts.add(K.LEAF, x, y, r.range(-10, 45) * s * power, -r.range(20, 70) * s * power, r.range(0.8, 1.4), r.range(0.75, 1.45) * s, C.P1, r.range(0, 6.3), r.range(-11, 11), r.range(-1, 1));
        break;
      case 'shadow':
      default:
        parts.add(K.WISP, x, y, r.range(-6, 26) * s * power, -r.range(8, 32) * s * power * up, r.range(0.7, 1.2), r.range(3, 5.5) * s, C.P1, 0, 0, r.range(0, 6.3));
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
  let crumbleAcc = 0;
  let deathAcc = 0;

  function emitFrame(dt: number, env: Readonly<BossBarEnv>): void {
    const m = M!;
    const s = G.s;
    const xV = xAt(model.vis);
    // 타는 동안: 가장자리에서 재료가 떨어진다
    if (model.mode === MODE_BURN || (m.edge === 'ember' && model.heat > 0.25 && model.end === END_BURNT)) {
      const rate = model.mode === MODE_BURN ? (m.edge === 'feather' ? 26 : m.edge === 'shadow' ? 34 : 80) : 7 * model.heat;
      emitAcc += rate * dt;
      while (emitAcc >= 1) {
        emitAcc -= 1;
        edgePoint(xV, pt);
        if (m.edge === 'ink') {
          const i = profIndex(xV);
          pt.y = B!.profBot[i]! - 0.5 * s;
        }
        emitMaterial(pt.x, pt.y, 1, 1);
      }
    } else {
      emitAcc = 0;
    }
    // 붓이 긋는 동안: 붓끝 앞으로 먹이 튄다
    if (model.mode === MODE_PAINT) {
      const speed = (model.paintTo - model.paintFrom) / Math.max(0.05, model.paintDur);
      dropAcc += (10 + 30 * Math.min(1, speed)) * dt;
      const i = profIndex(xV);
      const mid = (B!.profTop[i]! + B!.profBot[i]!) * 0.5;
      while (dropAcc >= 1) {
        dropAcc -= 1;
        const land = G.py + G.ph * dice.range(0.1, 0.9);
        const big = dice.next() < 0.25;
        parts.add(
          K.DROP,
          xV + G.sh * 0.15,
          mid + dice.range(-0.35, 0.35) * G.sh,
          dice.range(70, 230) * s,
          -dice.range(25, 120) * s,
          1.4,
          (big ? dice.range(0.7, 1.05) : dice.range(0.3, 0.62)) * s,
          C.WET,
          0,
          0,
          land,
          dice.range(0.2, 1),
        );
      }
    } else {
      dropAcc = 0;
    }
    // 부서지는 탄 자리
    crumbleAcc += dt;
    for (let gi = 0; gi < model.ghosts.length; gi++) {
      const gh = model.ghosts[gi]!;
      if (!gh.on || gh.crumble < 0) continue;
      const xa = xAt(Math.max(gh.x0, model.vis));
      const xb = xAt(gh.x1);
      const w = xb - xa;
      if (w <= 0.3) continue;
      const dens = m.edge === 'feather' ? 0.3 : m.edge === 'shadow' ? 0.5 : m.edge === 'ink' ? 0.45 : m.edge === 'frost' ? 1.3 : 1.6;
      let n = (w / s) * dens * dt * (1 / m.crumbleDur) * 1.1;
      while (n > 0) {
        if (n < 1 && dice.next() > n) break;
        n -= 1;
        const x = xa + w * dice.next();
        const i = profIndex(x);
        const yt = B!.profTop[i]!;
        const yb = B!.profBot[i]!;
        const c = gh.crumble;
        const y = m.crumbleDir > 0 ? yt + (yb - yt) * c : m.crumbleDir < 0 ? yb - (yb - yt) * c : yt + (yb - yt) * dice.next();
        if (m.edge === 'ember' && dice.next() < 0.12) parts.add(K.SPARK, x, y, dice.range(-15, 15) * s, -dice.range(30, 90) * s, dice.range(0.2, 0.45), 0, C.HOT2);
        else if (m.edge === 'ember') parts.add(K.ASH, x, y, dice.range(-14, 14) * s, dice.range(-6, 26) * s, dice.range(0.7, 1.3), dice.range(0.5, 1.2) * s, dice.next() < 0.4 ? C.P1 : dice.next() < 0.6 ? C.P2 : C.P3, dice.range(0, 6.3), dice.range(-6, 6), dice.range(0, 6.3));
        else if (m.edge === 'ink') parts.add(K.DRIP, x, yb + dice.range(0, 2) * s, 0, dice.range(20, 60) * s, dice.range(0.45, 0.8), dice.range(0.4, 0.9) * s, dice.next() < 0.5 ? C.P1 : C.P3);
        else emitMaterial(x, y, 0.8, 1);
      }
    }
    // 쓰러질 때: 가운데서 바깥으로 번지는 불길
    const dT = model.deathT - TIMING.DEATH_WAIT;
    if (model.deathT >= 0 && dT >= 0 && dT < TIMING.DEATH_BURN) {
      const R = deathR();
      deathAcc += dt * (env.reduceFlash ? 70 : 110);
      const cx = G.px + G.pw * 0.5;
      while (deathAcc >= 1) {
        deathAcc -= 1;
        const side = dice.next() < 0.5 ? -1 : 1;
        const y = G.py + G.ph * dice.next();
        const x = cx + side * Math.max(0, R + deathOff(y, side > 0 ? 1 : 0));
        if (x < G.px || x > G.px + G.pw) continue;
        const roll = dice.next();
        if (roll < 0.34) parts.add(K.FLAME, x, y, side * dice.range(0, 20) * s, -dice.range(20, 60) * s, dice.range(0.25, 0.5), dice.range(2.6, 4.6) * s, C.FLAME);
        else if (roll < 0.5) parts.add(K.BIT, x, y, side * dice.range(10, 50) * s, -dice.range(30, 90) * s, dice.range(0.7, 1.2), dice.range(0.9, 2) * s, C.PAPER, dice.range(0, 6.3), dice.range(-9, 9));
        else if (roll < 0.72) parts.add(K.SPARK, x, y, side * dice.range(0, 60) * s, -dice.range(50, 160) * s, dice.range(0.25, 0.6), 0, C.HOT2);
        else parts.add(K.ASH, x, y, side * dice.range(0, 30) * s, -dice.range(10, 50) * s, dice.range(0.8, 1.4), dice.range(0.6, 1.3) * s, dice.next() < 0.5 ? C.ASH : C.ASH2, dice.range(0, 6.3), dice.range(-6, 6), dice.range(0, 6.3));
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
          parts.add(K.SPECK, G.sealX + Math.cos(ang) * r, G.sealY + Math.sin(ang) * r, Math.cos(ang) * dice.range(20, 70) * s, Math.sin(ang) * dice.range(20, 70) * s, dice.range(0.8, 1.3), dice.range(0.25, 0.55) * s, C.SEAL);
        }
      } else if (k === EV_TICK) {
        const thr = currentThresholds[a | 0];
        if (thr === undefined) continue;
        const x = xAt(thr);
        for (let i = 0; i < 4; i++) parts.add(K.SPECK, x + dice.range(-1, 1) * G.tickSize * 0.6, G.tickY + dice.range(-1, 1) * G.tickSize * 0.6, dice.range(-30, 30) * s, dice.range(-30, 30) * s, 0.8, dice.range(0.2, 0.4) * s, C.SEAL);
      } else if (k === EV_BIG) {
        const xV = xAt(model.evB[e]!);
        const n = Math.min(34, 8 + Math.round(a * 90));
        for (let i = 0; i < n; i++) {
          edgePoint(xV - dice.next() * a * G.L * 0.5, pt);
          emitMaterial(pt.x, pt.y, 1.6, 1.5);
        }
      } else if (k === EV_HIT) {
        // 맞은 순간 불씨 몇 알
        edgePoint(xAt(model.evB[e]!), pt);
        emitMaterial(pt.x, pt.y, 1.2, 1);
      } else if (k === EV_PHASE) {
        const thr = currentThresholds[a | 0];
        if (thr === undefined) continue;
        const x = xAt(thr);
        for (let i = 0; i < 10; i++) {
          const ang = dice.range(0, 6.283);
          parts.add(K.SPECK, x, G.tickY, Math.cos(ang) * dice.range(30, 90) * s, Math.sin(ang) * dice.range(30, 90) * s, dice.range(0.5, 0.9), dice.range(0.25, 0.5) * s, C.SEAL);
        }
        for (let i = 0; i < 8; i++) parts.add(K.ASH, x + dice.range(-2, 2) * s, G.tickY, dice.range(-30, 30) * s, -dice.range(10, 60) * s, dice.range(0.6, 1), dice.range(0.4, 0.8) * s, C.SEAL, dice.range(0, 6.3), dice.range(-8, 8), dice.range(0, 6.3));
      } else if (k === EV_SEAL_FALL) {
        fall.on = true;
        fall.t = 0;
        fall.x = G.sealX;
        fall.y = G.sealY;
        fall.vx = dice.range(-14, 14) * s;
        fall.vy = -dice.range(14, 30) * s;
        fall.rot = 0;
        fall.vr = dice.sign() * dice.range(1.2, 2.6);
      } else if (k === EV_BURN_ALL || k === EV_CRUMBLE) {
        // 그리는 쪽이 박자만 본다
      }
    }
    model.evN = 0;
  }

  // ── 쓰러짐의 불길 ──
  function deathR(): number {
    const p = clamp01((model.deathT - TIMING.DEATH_WAIT) / TIMING.DEATH_BURN);
    return (G.pw * 0.5 + 14 * G.s) * Math.pow(p, 1.45);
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
        g.strokeStyle = m.colors[C.CHAR]!;
        g.lineWidth = 3.2 * G.s;
        g.globalAlpha = 0.9;
      } else if (pass === 1) {
        g.strokeStyle = P.persimmon;
        g.lineWidth = 1.3 * G.s;
        g.globalAlpha = 1;
      } else {
        g.strokeStyle = P.dawnHot;
        g.lineWidth = 0.5 * G.s;
        g.globalAlpha = env.reduceFlash ? 0.5 : 0.9;
      }
      g.lineJoin = 'round';
      g.stroke();
    }
    g.globalAlpha = 1;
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

  let currentThresholds: readonly number[] = [];

  // ── 그리기 ──
  function drawStroke(g: G2): void {
    const b = B!;
    const m = M!;
    const xV = xAt(model.vis);
    const painting = model.mode === MODE_PAINT;
    const burning = model.mode === MODE_BURN;
    if (model.vis <= 0.0005 && !painting) return;
    const natural = model.end === END_NATURAL && !painting && !burning;
    const burnt = burning || (!painting && model.end === END_BURNT);
    const right = natural ? b.stroke.x + b.stroke.w : xV + G.sh * 0.6;
    if (!natural) {
      g.save();
      pathLeftOf(g, xV, burnt);
      g.clip();
    }
    blitRange(g, b.stroke, b.stroke.x, right);
    // 단계마다 덧칠한 짙은 먹 (덧칠하는 중이면 붓이 지나간 자리까지만 새 짙기)
    if (model.reinkT >= 0) {
      const p = easeOut3(model.reinkT / TIMING.REINK);
      const hx = G.sx0 + (right - G.sx0) * p;
      if (model.deepTo > 0) {
        g.globalAlpha = model.deepTo;
        blitRange(g, b.deep, b.stroke.x, hx);
      }
      if (model.deepFrom > 0) {
        g.globalAlpha = model.deepFrom;
        blitRange(g, b.deep, hx, right);
      }
      g.globalAlpha = 1;
    } else if (model.deep > 0) {
      g.globalAlpha = model.deep;
      blitRange(g, b.deep, b.stroke.x, right);
      g.globalAlpha = 1;
    }
    // 젖은 먹: 갓 그은 자리일수록 짙고 번졌다
    let wa = 2;
    let wb = -1;
    for (let si = 0; si < model.sweeps.length; si++) {
      const sw = model.sweeps[si]!;
      if (!sw.on) continue;
      if (sw.from < wa) wa = sw.from;
      const e = Math.min(sw.to, model.vis);
      if (e > wb) wb = e;
    }
    if (wb > wa) {
      // 젖은 자리만 잘게 나눠 찍는다 (조각이 2px 남짓이라 계단이 보이지 않는다)
      const n = Math.max(6, Math.min(28, Math.ceil(((wb - wa) * G.L) / (2.2 * G.s))));
      for (let i = 0; i < n; i++) {
        const f0 = wa + ((wb - wa) * i) / n;
        const f1 = wa + ((wb - wa) * (i + 1)) / n;
        const w = model.wetness((f0 + f1) * 0.5);
        if (w <= 0.02) continue;
        g.globalAlpha = 0.92 * w;
        blitRange(g, b.wet, i === 0 ? xAt(f0) - G.sh : xAt(f0), i === n - 1 ? right : xAt(f1));
      }
      g.globalAlpha = 1;
    }
    if (!natural) g.restore();
    if (painting) {
      // 붓머리: 먹을 머금은 붓이 종이를 누른 자리
      const i = profIndex(xV);
      const mid = (b.profTop[i]! + b.profBot[i]!) * 0.5;
      const D = b.blotD * (0.9 + 0.12 * Math.sin(clock * 40));
      g.globalAlpha = 0.95;
      g.drawImage(b.blot, xV - D * 0.95, mid - D * 0.4, D * 1.3, D * 0.8);
      g.globalAlpha = 1;
    }
    void m;
  }

  function drawGhost(g: G2, gh: Ghost): void {
    const b = B!;
    const m = M!;
    const xa = xAt(Math.max(gh.x0, model.vis));
    const xb = xAt(gh.x1);
    if (xb - xa < 0.25) return;
    const c = gh.crumble;
    g.save();
    pathBetween(g, xa, xb);
    g.clip();
    if (c >= 0) {
      const e = easeIn2(c) * 0.55 + c * 0.45;
      if (m.crumbleDir !== 0) {
        // 부서지는 선: 위에서 아래로(재·금박) 또는 아래에서 위로(깃털·그림자)
        const top = G.sy - 0.25 * G.sh;
        const span = 1.5 * G.sh;
        const yl = m.crumbleDir > 0 ? top + span * e : top + span * (1 - e);
        g.beginPath();
        const n = 8;
        for (let k = 0; k <= n; k++) {
          const x = xa - G.sh + ((xb - xa + 2 * G.sh) * k) / n;
          const y = yl + (vnoise(x * (0.25 / G.s), seed + gh.seed * 13) - 0.5) * 2.2 * G.s;
          if (k === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        const far = m.crumbleDir > 0 ? G.sy + 3 * G.sh : G.sy - 3 * G.sh;
        g.lineTo(xb + G.sh, far);
        g.lineTo(xa - G.sh, far);
        g.closePath();
        g.clip();
        g.globalAlpha = 1 - 0.35 * c;
      } else {
        g.globalAlpha = 1 - c * c;
      }
    }
    blitRange(g, b.ghost, xa - G.sh, xb + G.sh);
    g.globalAlpha = 1;
    g.restore();

    if (m.edge === 'ink') {
      // 먹이 다시 젖어 아래로 흘러내린다
      const n = Math.max(1, Math.floor((xb - xa) / (4.5 * G.s)));
      const grow = Math.min(1, gh.age / 0.45);
      const fade = c >= 0 ? 1 - c : 1;
      g.strokeStyle = m.ghost;
      g.fillStyle = m.ghost;
      g.lineCap = 'round';
      g.globalAlpha = fade;
      g.beginPath();
      for (let k = 0; k < n; k++) {
        const x = xa + (xb - xa) * ((k + 0.25 + 0.5 * hash2(k, gh.seed + 70)) / n);
        const yb = b.profBot[profIndex(x)]!;
        const len = (2 + 5.5 * hash2(k, gh.seed + 71)) * G.s * grow;
        g.moveTo(x, yb - 0.5 * G.s);
        g.lineTo(x + 0.2 * G.s, yb + len);
      }
      g.lineWidth = 0.9 * G.s;
      g.stroke();
      g.beginPath();
      for (let k = 0; k < n; k++) {
        const x = xa + (xb - xa) * ((k + 0.25 + 0.5 * hash2(k, gh.seed + 70)) / n);
        const yb = b.profBot[profIndex(x)]!;
        const len = (2 + 5.5 * hash2(k, gh.seed + 71)) * G.s * grow;
        const r = (0.65 + 0.35 * hash2(k, gh.seed + 72)) * G.s;
        g.moveTo(x + 0.2 * G.s + r, yb + len);
        g.arc(x + 0.2 * G.s, yb + len, r, 0, 6.2832);
      }
      g.fill();
      g.globalAlpha = 1;
    }
  }

  function drawEdge(g: G2, env: Readonly<BossBarEnv>): void {
    const m = M!;
    const xV = xAt(model.vis);
    const heat = model.heat;
    const s = G.s;
    const flick = env.reduceFlash ? 1 : 0.82 + 0.18 * Math.sin(clock * 37) * Math.sin(clock * 23 + 1);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    switch (m.edge) {
      case 'ember': {
        edgePath(g, xV, -0.04, 1.04);
        g.strokeStyle = m.char;
        g.lineWidth = 3.4 * s;
        g.globalAlpha = 0.92;
        g.stroke();
        if (heat > 0.01) {
          // 타 들어가는 띠: 붉은 테 안에 밝은 심
          g.strokeStyle = P.henRust;
          g.lineWidth = 2.3 * s;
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
        edgePath(g, xV);
        g.strokeStyle = m.char;
        g.lineWidth = 2.3 * s;
        g.globalAlpha = 0.9;
        g.stroke();
        g.strokeStyle = m.hot2;
        g.lineWidth = 0.7 * s;
        g.globalAlpha = 0.45 + 0.55 * heat;
        g.stroke();
        // 서릿발: 끝에서 오른쪽으로 돋은 바늘
        const i = profIndex(xV);
        const yt = B!.profTop[i]!;
        const yb = B!.profBot[i]!;
        g.beginPath();
        for (let k = 0; k < 7; k++) {
          const y = yt + ((yb - yt) * (k + 0.5)) / 7;
          const x = xV + burntOff((y - G.sy) / G.sh, xV);
          const len = (0.8 + 1.6 * hash2(k, seed + Math.floor(xV))) * s;
          g.moveTo(x, y);
          g.lineTo(x + len, y + (hash2(k, seed + 3) - 0.5) * len);
        }
        g.strokeStyle = m.hot;
        g.lineWidth = 0.35 * s;
        g.globalAlpha = 0.85;
        g.stroke();
        break;
      }
      case 'ink': {
        edgePath(g, xV, -0.05, 1.05);
        g.strokeStyle = m.wetRim;
        g.lineWidth = 2.8 * s;
        g.globalAlpha = 0.7 + 0.3 * heat;
        g.stroke();
        // 번진 먹
        g.beginPath();
        const i = profIndex(xV);
        const yt = B!.profTop[i]!;
        const yb = B!.profBot[i]!;
        for (let k = 0; k < 5; k++) {
          const y = yt + ((yb - yt) * (k + 0.5)) / 5;
          const x = xV + burntOff((y - G.sy) / G.sh, xV) + (0.6 + 1.2 * hash2(k, seed + 11)) * s;
          const r = (0.5 + 0.8 * hash2(k, seed + 12)) * s;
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
        g.lineWidth = 1.7 * s;
        g.globalAlpha = 0.85;
        g.stroke();
        // 깃가지처럼 풀린 끝
        const i = profIndex(xV);
        const yt = B!.profTop[i]!;
        const yb = B!.profBot[i]!;
        g.beginPath();
        for (let k = 0; k < 11; k++) {
          const y = yt + ((yb - yt) * (k + 0.5)) / 11;
          const x = xV + burntOff((y - G.sy) / G.sh, xV);
          const len = (1.4 + 1.8 * hash2(k, seed + 21)) * s * (0.7 + 0.3 * heat);
          const up = k < 5.5 ? -1 : 1;
          g.moveTo(x, y);
          g.quadraticCurveTo(x + len * 0.6, y, x + len, y + up * len * 0.55);
        }
        g.strokeStyle = m.hot;
        g.lineWidth = 0.38 * s;
        g.globalAlpha = 0.9;
        g.stroke();
        break;
      }
      case 'gold': {
        edgePath(g, xV);
        g.strokeStyle = m.char;
        g.lineWidth = 2.1 * s;
        g.globalAlpha = 0.9;
        g.stroke();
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
        edgePath(g, xV, -0.08, 1.08);
        g.strokeStyle = m.char;
        g.lineWidth = 3.4 * s;
        g.globalAlpha = 0.5;
        g.stroke();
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
      const yt = B!.profTop[i]!;
      const yb = B!.profBot[i]!;
      const z = (m.edge === 'ember' ? 6.5 : 4.5) * s;
      const amt = (env.reduceFlash ? 0.25 : 0.5) * heat * (m.edge === 'frost' ? 0.6 : 1);
      for (let k = 0; k < 4; k++) {
        const y = yt + ((yb - yt) * (k + 0.5)) / 4;
        const x = xV + burntOff((y - G.sy) / G.sh, xV);
        g.globalAlpha = amt * (0.75 + 0.25 * Math.sin(clock * 29 + k * 1.7));
        g.drawImage(B!.glow, x - z, y - z, z * 2, z * 2);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
  }

  function drawTicks(g: G2, thresholds: readonly number[]): void {
    const b = B!;
    const m = M!;
    const n = Math.min(MAX_TICKS, thresholds.length);
    if (n === 0) return;
    const T = G.tickSize;
    const box = b.tickBox;
    // 종이 위아래 가장자리의 눈금: 붓끝으로 콕 찍은 쐐기 (획은 가리지 않는다)
    const gs = G.s;
    g.fillStyle = m.dark ? P.ash : P.ink;
    for (let i = 0; i < n; i++) {
      const pop = model.introDone ? 1 : clamp01((model.clock - TIMING.TICK_AT - i * TIMING.TICK_GAP) / 0.08);
      if (pop <= 0) continue;
      const x = xAt(thresholds[i]!);
      const yt = G.py + 0.7 * gs;
      const yb = G.py + G.ph - 0.7 * gs;
      const len = Math.max(2.5 * gs, (G.sy - G.py) - 0.2 * gs) * pop;
      g.globalAlpha = m.dark ? 0.8 : 0.72;
      g.beginPath();
      g.moveTo(x - 0.85 * gs, yt);
      g.quadraticCurveTo(x + 0.2 * gs, yt - 0.3 * gs, x + 0.8 * gs, yt + 0.1 * gs);
      g.lineTo(x + 0.1 * gs, yt + len);
      g.closePath();
      g.moveTo(x - 0.8 * gs, yb - 0.1 * gs);
      g.quadraticCurveTo(x - 0.1 * gs, yb + 0.3 * gs, x + 0.85 * gs, yb);
      g.lineTo(x - 0.1 * gs, yb - len);
      g.closePath();
      g.fill();
      g.globalAlpha = 1;
    }
    // 띠 아래의 작은 인장
    for (let i = 0; i < n; i++) {
      const pop = model.introDone ? 1 : clamp01((model.clock - TIMING.TICK_AT - i * TIMING.TICK_GAP) / 0.08);
      if (pop <= 0) continue;
      const cx = xAt(thresholds[i]!);
      const cy = G.tickY;
      const cr = model.crack[i]!;
      if (cr < 0) {
        const sc = 1 + 0.5 * (1 - pop);
        g.globalAlpha = pop;
        g.drawImage(b.ticks[i]!, cx - (box * sc) / 2, cy - (box * sc) / 2, box * sc, box * sc);
        g.globalAlpha = 1;
      } else if (cr >= TIMING.CRACK) {
        g.drawImage(b.ticksBroken[i]!, cx - box / 2, cy - box / 2, box, box);
      } else {
        // 갈라지는 중: 금을 따라 두 쪽이 벌어지고 빛이 바랜다
        const k = easeOut3(cr / TIMING.CRACK);
        for (let half = 0; half < 2; half++) {
          const sgn = half === 0 ? -1 : 1;
          g.save();
          g.translate(cx + sgn * T * BROKEN_DX * k, cy + sgn * T * BROKEN_DY * k + (half === 1 ? T * BROKEN_DROP * k : 0));
          g.rotate(sgn * BROKEN_ROT * k);
          halfPath(g, cracks[i]!, T, half);
          g.clip();
          g.drawImage(b.ticks[i]!, -box / 2, -box / 2, box, box);
          g.restore();
        }
        g.globalAlpha = k;
        g.drawImage(b.ticksBroken[i]!, cx - box / 2, cy - box / 2, box, box);
        // 갈라진 금이 잠깐 하얗게
        g.globalAlpha = 1 - k;
        g.strokeStyle = P.paperLit;
        g.lineWidth = 0.6 * G.s;
        g.beginPath();
        const cl = cracks[i]!;
        for (let p = 0; p < 5; p++) {
          const x = cx + cl[p * 2]! * T;
          const y = cy + cl[p * 2 + 1]! * T;
          if (p === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
        g.globalAlpha = 1;
      }
    }
  }

  // 접힌 자락의 사다리꼴 (프레임마다 새 함수를 만들지 않게 자리만 바꿔 쓴다)
  const fl = { g: null as G2 | null, xl: 0, xr: 0, d: 0, top: 0, bot: 0 };
  function foldTrap(dx: number, dy: number): void {
    const g = fl.g!;
    g.beginPath();
    g.moveTo(fl.xl + dx, fl.top + dy);
    g.lineTo(fl.xr + dx, fl.top + dy);
    g.lineTo(fl.xr - fl.d + dx, fl.bot + dy);
    g.lineTo(fl.xl + fl.d + dx, fl.bot + dy);
    g.closePath();
  }

  function drawFold(g: G2): void {
    const f = model.fold;
    if (f <= 0.001) return;
    const b = B!;
    const m = M!;
    const s = G.s;
    const e = model.fold >= 1 ? 1 : backOut(f);
    fl.g = g;
    const crease = G.py + 0.9 * s;
    const full = G.ph - 2.4 * s;
    const hgt = full * e;
    const xl = G.sx0 - 6 * s;
    const xr = G.sx1 + 5 * s;
    const d = Math.min(hgt * 0.95, (xr - xl) * 0.2);
    const bot = crease + hgt;
    fl.xl = xl;
    fl.xr = xr;
    fl.d = d;
    fl.top = crease;
    fl.bot = bot;
    const trap = foldTrap;
    // 접힌 자락이 드리운 그림자 (비스듬한 양옆과 아랫자락)
    trap(0.9 * s, 1.9 * s);
    g.fillStyle = m.foldShade;
    g.fill();
    trap(0.4 * s, 0.8 * s);
    g.fill();
    // 자락: 종이 뒷면 (앞면의 결이 뒤집혀 비친다)
    g.save();
    trap(0, 0);
    g.clip();
    g.save();
    g.translate(0, crease * 2);
    g.scale(1, -1);
    blit(g, b.paper);
    // 얇은 종이라 뒤로 획이 비친다
    g.globalAlpha = 0.2;
    blitRange(g, b.stroke, b.stroke.x, xAt(model.vis) + G.sh * 0.5);
    g.restore();
    g.globalAlpha = 0.5;
    g.fillStyle = m.back;
    g.fillRect(xl - 1, crease - 1, xr - xl + 2, hgt + 2);
    // 꺾인 자리 바로 아래는 둥글게 휘어 그늘지고, 아랫자락 끝은 빛을 받는다
    g.globalAlpha = 0.3;
    g.fillStyle = m.fibreDark;
    g.fillRect(xl - 1, crease, xr - xl + 2, 1.5 * s);
    g.globalAlpha = 0.45;
    g.fillStyle = P.paperLit;
    g.fillRect(xl - 1, bot - 1.1 * s, xr - xl + 2, 0.7 * s);
    g.globalAlpha = 1;
    g.restore();
    // 접힌 금: 위는 밝게 꺾이고, 비스듬한 양옆은 그늘진 선
    g.lineCap = 'round';
    g.strokeStyle = P.paperLit;
    g.globalAlpha = 0.7;
    g.lineWidth = 0.6 * s;
    g.beginPath();
    g.moveTo(xl + 0.5 * s, crease);
    g.lineTo(xr - 0.5 * s, crease);
    g.stroke();
    g.strokeStyle = m.rim;
    g.globalAlpha = 0.95;
    g.lineWidth = 0.55 * s;
    trap(0, 0);
    g.stroke();
    g.strokeStyle = m.foldShade;
    g.globalAlpha = 1;
    g.lineWidth = 0.9 * s;
    g.beginPath();
    g.moveTo(xl + 0.6 * s, crease + 0.6 * s);
    g.lineTo(xl + d + 0.4 * s, bot + 0.5 * s);
    g.moveTo(xr - 0.2 * s, crease + 0.6 * s);
    g.lineTo(xr - d + 0.2 * s, bot + 0.5 * s);
    g.stroke();
  }

  /** 새벽빛 윗선의 물결 */
  function crowWave(x: number): number {
    const s = G.s;
    return Math.sin(x * (0.045 / s) + clock * 2.2) * 0.9 * s + Math.sin(x * (0.11 / s) - clock * 1.3) * 0.5 * s;
  }

  function drawCrow(g: G2, env: Readonly<BossBarEnv>, back: boolean): void {
    const a = model.crowA;
    if (a <= 0.005) return;
    const b = B!;
    const s = G.s;
    const c = model.crow;
    const hot = c > 0.8 ? (c - 0.8) / 0.2 : 0;
    const pulse = 1 + hot * (env.reduceFlash ? 0.08 : 0.32) * Math.sin(clock * (env.reduceFlash ? 4 : 10));
    const level = G.py + G.ph + 3 * s - (G.ph + 7 * s) * c;
    const wave = crowWave;
    if (back) {
      // 종이 뒤의 번짐: 아래에서부터 차오른다
      g.save();
      g.beginPath();
      g.rect(b.halo.x, level - 4 * s, b.halo.w, b.halo.y + b.halo.h - level + 4 * s);
      g.clip();
      g.globalAlpha = Math.min(1, a * (0.5 + 0.6 * c) * pulse);
      blit(g, b.halo);
      g.restore();
      g.globalAlpha = 1;
      return;
    }
    // 종이에 비친 빛: 물결진 윗선 아래로 종이가 누렇게 밝다
    const x0 = G.px;
    const x1 = G.px + G.pw;
    g.save();
    g.beginPath();
    g.moveTo(x0, G.py + G.ph + 4 * s);
    for (let k = 0; k <= 14; k++) {
      const x = x0 + ((x1 - x0) * k) / 14;
      g.lineTo(x, level + wave(x));
    }
    g.lineTo(x1, G.py + G.ph + 4 * s);
    g.closePath();
    g.clip();
    g.globalAlpha = Math.min(1, a * (0.34 + 0.3 * c) * pulse);
    blit(g, b.lit);
    g.restore();
    // 아랫자락으로 새는 빛
    g.strokeStyle = P.dawnHot;
    g.lineWidth = 0.8 * s;
    g.globalAlpha = a * (0.4 + 0.4 * c) * pulse;
    g.beginPath();
    g.moveTo(x0 + 4 * s, G.py + G.ph - 0.3 * s);
    g.lineTo(x1 - 4 * s, G.py + G.ph - 0.3 * s);
    g.stroke();
    g.globalAlpha = 1;
    // 새벽의 윗선 (종이 안에서만)
    if (level > G.py + 0.8 * s && level < G.py + G.ph - 0.8 * s) {
      g.beginPath();
      for (let k = 0; k <= 14; k++) {
        const x = x0 + 4 * s + ((x1 - x0 - 8 * s) * k) / 14;
        if (k === 0) g.moveTo(x, level + wave(x));
        else g.lineTo(x, level + wave(x));
      }
      g.strokeStyle = P.dawnHot;
      g.lineWidth = 0.8 * s;
      g.globalAlpha = Math.min(1, a * 0.8 * pulse);
      g.stroke();
      g.globalAlpha = 1;
    }
  }

  function drawSeal(g: G2): void {
    const b = B!;
    const box = b.sealBox;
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

  function drawNames(g: G2, s: Readonly<BossBarState>, env: Readonly<BossBarEnv>): void {
    const dpr = env.dpr;
    const t = model.clock;
    const nst = nameStyle;
    nst.size = Math.round(G.nameSize * dpr);
    nst.outlineWidth = Math.max(2, nst.size * 0.16);
    const sp = textOf(nameC, env, s.name, nst);
    if (s.title !== '') {
      const p = model.introDone ? 1 : clamp01((t - TIMING.TITLE_AT) / TIMING.TITLE_DUR);
      if (p > 0) {
        const st = titleStyle;
        st.size = Math.round(G.titleSize * dpr);
        st.outlineWidth = Math.max(2, st.size * 0.2);
        const tp = textOf(titleC, env, s.title, st);
        // 낮은 칸에서는 이름 오른쪽에 붙여 쓴다
        const tx = G.titleInline ? G.nameX + sp.w / dpr + 0.6 * G.titleSize : G.nameX + 0.6 * G.s;
        g.globalAlpha = p;
        g.drawImage(tp.img, tx - tp.ox / dpr, G.titleY - tp.oy / dpr + (1 - p) * 2 * G.s, tp.img.width / dpr, tp.img.height / dpr);
        g.globalAlpha = 1;
      }
    }
    const p = model.introDone ? 1 : easeOut3((t - TIMING.NAME_AT) / TIMING.NAME_DUR);
    if (p <= 0) return;
    // 붓으로 쓰듯 왼쪽부터 드러난다
    const sw = Math.max(1, Math.round((sp.ox * 2 + sp.w) * p));
    g.drawImage(sp.img, 0, 0, Math.min(sp.img.width, sw), sp.img.height, G.nameX - sp.ox / dpr, G.nameY - sp.oy / dpr, Math.min(sp.img.width, sw) / dpr, sp.img.height / dpr);
  }

  function drawBark(g: G2, env: Readonly<BossBarEnv>): void {
    if (model.bark === null || model.barkA <= 0) return;
    const dpr = env.dpr;
    const st = barkStyle;
    st.size = Math.round(G.barkSize * dpr);
    st.outlineWidth = Math.max(2, st.size * 0.2);
    const sp = textOf(barkC, env, model.bark, st);
    const p = easeOut3(model.barkT / 0.3);
    const full = sp.img.width;
    const sw = Math.max(1, Math.round(full * p));
    const x = G.x + G.w * 0.5 - (sp.w / dpr) * 0.5 - sp.ox / dpr;
    g.globalAlpha = model.barkA;
    g.drawImage(sp.img, 0, 0, sw, sp.img.height, x, G.barkY - sp.oy / dpr, sw / dpr, sp.img.height / dpr);
    g.globalAlpha = 1;
  }

  const nameStyle: TextStyle = { role: 'display', size: 16, weight: 900, color: P.paper, outline: P.ink };
  const titleStyle: TextStyle = { role: 'read', size: 10, weight: 700, color: P.paperShade, outline: P.ink };
  const barkStyle: TextStyle = { role: 'read', size: 12, weight: 700, color: P.paperLit, outline: P.ink };

  function draw(g: G2, s: Readonly<BossBarState>, env: Readonly<BossBarEnv>, dtIn: number): void {
    const t0 = now();
    const dt = dtIn > 0 ? (dtIn < 0.1 ? dtIn : 0.1) : 0;
    if (s.uid !== model.uid) {
      parts.clear();
      fall.on = false;
      dice.reseed((s.uid * 7919 + 17) >>> 0);
    }
    ensure(s, env);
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

    const b = B!;
    const gs = G.s;
    const dying = model.deathT >= TIMING.DEATH_WAIT;
    const burnedOut = model.deathT >= TIMING.DEATH_WAIT + TIMING.DEATH_BURN;
    const unroll = model.clock < TIMING.UNROLL ? easeOut3(model.clock / TIMING.UNROLL) : 1;

    g.save();
    g.translate(model.jx * gs, model.jy * gs);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    if (!burnedOut) {
      if (dying) {
        g.save();
        deathClip(g);
      }
      const cxP = G.px + G.pw * 0.5;
      const hw = (G.pw * 0.5 + 4 * gs) * unroll;
      if (unroll < 1) {
        g.save();
        g.beginPath();
        g.rect(cxP - hw, G.y - 20 * gs, hw * 2, G.h + 40 * gs);
        g.clip();
      }
      drawCrow(g, env, true);
      blit(g, b.paper);
      drawCrow(g, env, false);
      // 획이 있던 자리의 얼룩 (한 번이라도 그은 곳까지)
      if (model.scorch > model.vis + 0.002) {
        g.globalAlpha = m.dark ? 0.55 : 0.5;
        blitRange(g, b.stain, xAt(model.vis) - G.sh * 0.6, xAt(model.scorch) + (model.scorch > 0.99 ? G.sh * 1.4 : 0));
        g.globalAlpha = 1;
      }
      parts.drawUnder(g, m.colors);
      drawStroke(g);
      for (let gi = 0; gi < model.ghosts.length; gi++) if (model.ghosts[gi]!.on) drawGhost(g, model.ghosts[gi]!);
      if (model.end === END_BURNT && model.mode !== MODE_PAINT && model.vis > 0.0005) drawEdge(g, env);
      drawFold(g);
      if (model.flashT >= 0) {
        const p = model.flashT / TIMING.FLASH;
        g.globalAlpha = (1 - p) * (1 - p) * (env.reduceFlash ? 0.2 : 0.78);
        blit(g, b.flash);
        g.globalAlpha = 1;
      }
      if (unroll < 1) {
        g.restore();
        // 말려 있던 두 끝: 두루마리가 양옆으로 굴러 가며 가늘어진다
        const rw = (5.5 * Math.sqrt(1 - unroll) + 1) * gs;
        const ry = rw * 0.2;
        const top = G.py - 0.6 * gs;
        const hgt = G.ph + 1.2 * gs;
        for (let side = -1; side <= 1; side += 2) {
          const x = cxP + side * hw - rw * 0.5;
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
      drawTicks(g, s.thresholds);
      drawNames(g, s, env);
      if (dying) {
        g.restore();
        deathFronts(g, env);
      }
    }
    drawSeal(g);
    parts.drawOver(g, m.colors, b, env.reduceFlash);
    drawBark(g, env);
    g.restore();
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    stats.parts = parts.n;
    stats.ms = now() - t0;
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
      B = null;
      M = null;
      skinRef = null;
      skinId = '';
    },
    stats,
  };
}
