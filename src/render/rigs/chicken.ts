/**
 * 닭 리그. 적도 우두머리도 전부 이 하나로 그린다.
 *
 *   drawChicken(g, look, pose)
 *
 * 좌표 약속(rigs/api.ts): 원점 = 발이 땅에 닿는 점, +x 오른쪽, -y 위, 단위 = 월드 단위.
 * 늘 오른쪽을 보는 모습으로 그린다 — 왼쪽은 부르는 쪽이 g.scale(-1, 1) 로 뒤집는다(pose.facing 은 읽지 않는다).
 * 그림자(바닥 타원)는 그리지 않는다.
 *
 * look.size 는 "발에서 정수리까지"다. 볏·모자·꼬리는 그 밖으로 나간다(chickenBounds 참고).
 * 생김새 객체는 바꾸지 않는 것으로 본다(이름표와 씨앗을 객체에 붙여 둔다). 바꾸려면 새 객체를 만든다.
 */
import type { Anim, ChickenLook, ChickenPose } from '../look';
import { P } from '../palette';
import type { G } from './api';
import { auraBack, auraFront } from './chicken/aura';
import { drawBird, isBird } from './chicken/bird';
import { paintExtras } from './chicken/extras';
import { lookHash } from './chicken/key';
import { drawOdd } from './chicken/odd';
import { dirt } from './chicken/parts';
import { poseOf, spawnStyle } from './chicken/pose';
import type { Anchors, ExtraLayer, Rc } from './chicken/rc';
import { clamp01, resolveColours, resolveLook } from './chicken/rc';
import { kit } from './kit';

export { ANIMS, ANIM_FRAMES, SPAWN_TIME, animFrame, frameTime, walkPeriod } from './chicken/pose';
export { lookHash, lookKey } from './chicken/key';

/** 닭 한 마리를 그린다. pose.t 는 그 동작이 시작된 뒤 흐른 시간(초) */
export function drawChicken(g: G, look: ChickenLook, pose: ChickenPose): void {
  const size = look.size;
  if (!(size > 0)) return;
  const flash = clamp01(pose.flash ?? 0);
  const r = resolveLook(look);
  const p = poseOf(look, pose.anim, pose.t, pose.charge);
  const rc: Rc = {
    g,
    look,
    r,
    pose: p,
    col: resolveColours(look, flash),
    w: kit.inkWeight(size) / size,
    seed: lookHash(look) & 0xffff,
    flash,
    tone: flash > 0 ? (c) => kit.mix(c, P.white, flash) : (c) => c,
  };

  g.save();
  g.scale(size, size);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  if (p.shake !== 0) g.translate(p.shake, 0);

  // 땅에 묻힌 만큼 아래로 내리고 땅금에서 자른다
  const sunk = p.sink > 0.002;
  g.save();
  if (sunk) {
    g.beginPath();
    g.rect(-6, -6, 12, 6.004);
    g.clip();
    g.translate(0, p.sink * 1.12);
  }
  g.translate(0, p.rootY);
  if (p.rot !== 0) g.rotate(p.rot);
  if (p.sx !== 1 || p.sy !== 1) g.scale(p.sx, p.sy);

  auraBack(rc);
  const extras = (layer: ExtraLayer, a: Anchors): void => paintExtras(rc, layer, a);
  const anchors = isBird(r.body) ? drawBird(rc, extras) : drawOdd(rc, extras);
  if (p.alert > 0.05) alertMarks(rc, anchors);
  auraFront(rc);
  g.restore();

  if (p.dirt > 0.01 && spawnStyle(r.body) !== 'fade') dirt(rc, p.dirt, groundWidth(look));
  g.restore();
}

/** 전조: 머리 위로 튀는 짧은 획 셋. 어두운 바닥에서도 "곧 온다"가 읽히게 더운 색으로 */
function alertMarks(rc: Rc, a: Anchors): void {
  const { g, pose } = rc;
  const k = clamp01(pose.alert);
  const cx = a.top.x + 0.02;
  // 선 볏 위로 올린다
  const crest = rc.r.comb === 'none' ? 0 : a.head.r * 0.75 * pose.comb;
  const cy = a.top.y - 0.14 - 0.08 * k - crest;
  const pop = 0.75 + 0.25 * Math.sign(Math.sin(pose.t * 39 + 0.5) || 1);
  const color = rc.tone(P.dawn);
  const rim = rc.tone(P.cinnabar);
  const angs = [-2.25, -1.57, -0.9];
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < 3; i++) {
      const ang = angs[i]!;
      const r0 = 0.05;
      const r1 = (i === 1 ? 0.2 : 0.16) * k * pop;
      const line = [cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0, cx + Math.cos(ang) * (r0 + r1), cy + Math.sin(ang) * (r0 + r1)];
      const width = pass === 0 ? 0.05 + rc.w * 1.2 : 0.05;
      kit.stroke(g, line, width, width * 0.45, { color: pass === 0 ? rim : color, smooth: false, seed: rc.seed + i, wobble: 0.15 });
    }
  }
}

/** 발밑 흙무더기의 폭(size = 1 기준) */
function groundWidth(look: ChickenLook): number {
  switch (look.body) {
    case 'fat':
      return 0.5;
    case 'chick':
    case 'tall':
    case 'feet':
      return 0.3;
    case 'serpent':
      return 0.46;
    default:
      return 0.38;
  }
}

export interface Bounds {
  /** 원점(발) 기준 네모: 왼쪽·위·오른쪽·아래 (월드 단위) */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * 이 생김새·동작의 그림이 벗어나지 않는 넉넉한 네모(월드 단위, 원점 = 발).
 * 굽는 쪽은 이만한 캔버스에 그린 뒤 빈 가장자리를 잘라 낸다. 오른쪽을 보는 기준.
 */
export function chickenBounds(look: ChickenLook, anim?: Anim): Bounds {
  const s = look.size;
  // size = 1 기준
  let left = 0.72;
  let right = 0.82;
  let up = 1.5;
  let down = 0.16;
  switch (look.body) {
    case 'fat':
      left = 0.86;
      right = 0.92;
      break;
    case 'chick':
      left = 0.55;
      right = 0.72;
      up = 1.3;
      break;
    case 'tall':
      left = 0.66;
      right = 0.72;
      up = 1.5;
      break;
    case 'serpent':
      left = 1.75;
      right = 1.0;
      up = 1.55;
      break;
    case 'feet':
      left = 0.6;
      right = 0.75;
      up = 1.3;
      break;
    case 'head':
    case 'ghost':
      left = 0.9;
      right = 0.9;
      up = 1.55;
      break;
    default:
      break;
  }
  const r = resolveLook(look);
  if (r.tail === 'sickle') left = Math.max(left, 1.02);
  if (r.tail === 'long') left = Math.max(left, look.body === 'serpent' ? 2.5 : 1.42);
  if (r.tail === 'flame') left = Math.max(left, look.body === 'serpent' ? 2.1 : 1.0);
  if (r.tail === 'fan' || r.tail === 'bone') left = Math.max(left, 0.9);
  if (r.beak === 'long' || r.beak === 'saw') right += 0.3;
  if (r.comb === 'spike' || r.comb === 'flame' || r.comb === 'crown') up += 0.12;
  for (const e of r.extras) {
    const k = 0.75 + 0.5 * clamp01(e.amount ?? 0.5);
    switch (e.kind) {
      case 'skewer':
        right = Math.max(right, 0.9 + 0.75 * k);
        left = Math.max(left, 0.95);
        break;
      case 'gat':
      case 'satgat':
        up = Math.max(up, 1.5 + 0.25 * k);
        right = Math.max(right, 1.0);
        break;
      case 'candle':
      case 'halo':
      case 'crownGold':
      case 'horn':
        up = Math.max(up, 1.62 + 0.2 * k);
        break;
      case 'lidShield':
        right = Math.max(right, 1.05);
        break;
      case 'chain':
        left = Math.max(left, 1.3);
        break;
      case 'bomb':
      case 'drum':
        left = Math.max(left, 0.95);
        up = Math.max(up, 1.55);
        break;
      case 'wingBlade':
        left = Math.max(left, 1.1);
        up = Math.max(up, 1.6);
        break;
      case 'bandana':
      case 'scarf':
      case 'blindfold':
        left = Math.max(left, 1.0);
        break;
      case 'secondHead':
        right = Math.max(right, 1.05);
        up = Math.max(up, 1.6);
        break;
      default:
        break;
    }
  }
  if (look.aura) {
    left += 0.3;
    right += 0.3;
    up += 0.34;
    down += 0.08;
  }
  // 동작이 더 내미는 만큼
  if (anim === undefined || anim === 'attack') right += 0.42;
  if (anim === undefined || anim === 'fly') {
    up += 0.42;
    left += 0.1;
  }
  if (anim === undefined || anim === 'crow' || anim === 'windup' || anim === 'hurt' || anim === 'stun') {
    left += 0.16;
    up += 0.14;
    right += 0.1;
  }
  if (anim === undefined || anim === 'spawn') {
    up += spawnStyle(look.body) === 'drop' ? 1.6 : 0.5;
    left += 0.3;
    right += 0.3;
  }
  if (anim === undefined || anim === 'burrow') {
    left += 0.25;
    right += 0.25;
  }
  return { x0: -left * s, y0: -up * s, x1: right * s, y1: down * s };
}
