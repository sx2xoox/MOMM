/**
 * 닭 리그. 적도 우두머리도 전부 이 하나로 그린다.
 *
 *   drawChicken(g, look, pose)
 *
 * 좌표 약속(rigs/api.ts): 원점 = 발이 땅에 닿는 점, +x 오른쪽, -y 위, 단위 = 월드 단위.
 * 늘 오른쪽을 보는 모습으로 그린다 — 왼쪽은 부르는 쪽이 g.scale(-1, 1) 로 뒤집는다(pose.facing 은 읽지 않는다).
 * 그림자(바닥 타원)는 그리지 않는다.
 *
 * look.size 는 "발에서 정수리까지"다. 볏·모자·꼬리는 그 밖으로 나간다(chicken/bounds.ts 의 chickenBounds 참고).
 * 생김새 객체는 바꾸지 않는 것으로 본다(이름표와 씨앗을 객체에 붙여 둔다). 바꾸려면 새 객체를 만든다.
 */
import type { ChickenLook, ChickenPose } from '../look';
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
import { clamp01, hitFlash, resolveColours, resolveLook } from './chicken/rc';
import { kit } from './kit';

export { ANIMS, ANIM_FRAMES, SPAWN_TIME, animFrame, frameTime, walkPeriod } from './chicken/pose';
export { lookHash, lookKey } from './chicken/key';
export { chickenBounds } from './chicken/bounds';
export type { Bounds } from './chicken/bounds';

/** 닭 한 마리를 그린다. pose.t 는 그 동작이 시작된 뒤 흐른 시간(초) */
export function drawChicken(g: G, look: ChickenLook, pose: ChickenPose): void {
  const size = look.size;
  if (!(size > 0)) return;
  const flash = hitFlash(look, pose.anim, clamp01(pose.flash ?? 0));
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
  const place = (): void => {
    if (sunk) g.translate(0, p.sink * 1.12);
    g.translate(0, p.rootY);
    if (p.rot !== 0) g.rotate(p.rot);
    if (p.sx !== 1 || p.sy !== 1) g.scale(p.sx, p.sy);
  };
  // 몸 뒤의 기운은 땅금에서 자르지 않는다(넓은 기운이 곧은 금에서 잘린 판으로 보인다). 묻힌 만큼은 기운 쪽이 옅게 한다
  if (look.aura) {
    g.save();
    place();
    auraBack(rc);
    g.restore();
  }
  g.save();
  if (sunk) {
    g.beginPath();
    g.rect(-6, -6, 12, 6.004);
    g.clip();
  }
  place();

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
