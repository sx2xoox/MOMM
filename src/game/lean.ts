/**
 * 우두머리 싸움의 시선. 그림(renderer.setFocus)에 넘길 "볼 자리"를 프레임마다 정한다. DOM 을 모른다(시험이 Node 에서 돈다).
 *
 *  기울기   우두머리와 싸우는 동안 시선을 우두머리 쪽으로 기울여, 몸(발에서 볏까지)이 위의 체력바 · 아래의 재주 줄 밑에
 *           깔리지 않게 한다. 밤손님은 늘 화면 안쪽 넉넉한 자리에 둔다: 가장자리에서 가로 25%, HUD 가 덮는 띠에서
 *           세로 12% 를 비워 두고 그 안에서만 기운다. 기울기는 천천히 붙고 천천히 풀린다.
 *  등장     우두머리 쪽지 동안은 우두머리와 밤손님을 한 화면에 담는다(introFrame). 쪽지가 닫히면 천천히 돌아온다.
 *  쓰러짐   마지막 한 방이 들어가면(체력 0, 몸은 아직 있다) 같은 담기로 천천히 옮겨 가 쓰러지는 연출을 보이고,
 *           몸이 걷히면 천천히 돌아온다. 쓰러지는 동안은 밤손님이 다치지 않는다.
 *
 * 함께하기의 기기마다 제 밤손님(localPlayer)을 두고 따로 정한다. 손님의 복제본도 체력 · 생김새를 받으므로 같은 셈이 된다.
 * 시선을 넘기는 동안 그림의 카메라는 조준 쪽으로 앞서 보지 않으므로, 앞서 보기를 여기서 같은 값으로 셈해 넣는다.
 */
import { clamp, damp } from '@/core/math';
import { LEAD_MAX } from '@/render/camera';
import type { Enemy, WorldView } from '@/sim/types';

/** 조준 쪽으로 앞서 보는 몫과 따라붙는 빠르기 (render/camera.ts 의 앞서 보기와 같은 값) */
const LEAD_SHARE = 0.24;
const LEAD_RATE = 4.5;
/** 기울기가 붙고 풀리는 빠르기 (초당). 1/2.4 초쯤에 2/3 가 붙는다 */
const LEAN_RATE = 2.4;
/** 쓰러짐을 보러 옮겨 가는 시간 · 쪽지나 쓰러짐 뒤에 돌아오는 시간 (초) */
export const DEATH_EASE_IN = 0.6;
export const EASE_BACK = 0.7;
/** 움직임 줄이기(흔들림 0 · 기기의 움직임 줄이기): 기울기 · 옮겨 가기를 이만큼 느리게 */
const CALM_SLOW = 0.5;
/** 밤손님을 둘 자리: 가로는 화면 가장자리에서 이 몫, 세로는 HUD 띠 안쪽으로 이 몫 */
const KEEP_X = 0.25;
const KEEP_Y = 0.12;
/** 옆 가장자리에서 우두머리 몸을 비켜 두는 너비 (월드 단위) */
export const PAD_X = 60;

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Spot {
  x: number;
  y: number;
}

export interface LeanView {
  viewW: number;
  viewH: number;
  /** 위(우두머리 체력바와 그 아래 글) · 아래(재주 · 연장 줄)를 HUD 가 덮는 높이 (월드 단위) */
  pads: readonly [number, number];
}

/** 이 싸움의 우두머리 (쓰러지는 중이어도 몸이 있으면). 없으면 null */
export function fightBoss(w: WorldView): Enemy | null {
  const id = w.combat.bossId;
  if (id >= 0) {
    const e = w.getEnemy(id);
    if (e !== null && !e.dead && e.boss !== null) return e;
  }
  for (const e of w.enemies) if (e.boss !== null && !e.dead) return e;
  return null;
}

/** 우두머리의 몸이 차지하는 네모 (발 자리 기준, 볏 · 관까지). 기운(aura)은 넣지 않는다 */
export function bodyBox(e: Enemy, x: number, y: number): Box {
  const s = e.def.look.size * (e.scale > 0 ? e.scale : 1);
  const half = Math.max(e.radius * 1.1, s * 0.62);
  return { x0: x - half, y0: y - Math.max(e.radius * 2.2, s * 1.22), x1: x + half, y1: y + Math.max(12, s * 0.1) };
}

/**
 * 한 축의 기울기. 바라는 중심 n 을, 몸 [b0, b1] 이 띠(화면 - pad0 - pad1) 안에 들도록 가장 조금 옮긴다.
 * 몸이 띠보다 크면 head 쪽 끝(앞끝 b0)을 띠 앞끝에 붙인다(위 축에서는 머리가 보인다).
 * 그 뒤 밤손님 [m0, m1] 이 keep0 · keep1 안쪽에 남도록 묶는다. 묶을 수 없으면 n 그대로.
 */
export function leanAxis(n: number, b0: number, b1: number, m0: number, m1: number, view: number, pad0: number, pad1: number, keep0: number, keep1: number, headFirst: boolean): number {
  const half = view / 2;
  const lo = b1 - half + pad1;
  const hi = b0 + half - pad0;
  const want = lo <= hi ? clamp(n, lo, hi) : headFirst ? hi : (lo + hi) / 2;
  const L = m1 - half + keep1;
  const U = m0 + half - keep0;
  if (L > U) return n;
  return clamp(want, L, U);
}

/** 밤손님 [m0, m1] 을 넉넉한 자리에 두는 중심의 범위 (가로 · 세로) */
function keepRange(m0: number, m1: number, view: number, keep0: number, keep1: number): [number, number] {
  const half = view / 2;
  return [m1 - half + keep1, m0 + half - keep0];
}

/**
 * 우두머리 등장 · 쓰러짐 때 볼 자리: 우두머리의 몸과 밤손님이 한 화면에 들면 둘을 함께 담는 가운데.
 * 너무 멀면 우두머리를 온몸이 보이게 두고, 거기서 밤손님 쪽으로 최대한 당겨 본다.
 */
export function frameBoth(b: Box, p: Spot | null, v: LeanView): Spot {
  const [padTop, padBottom] = v.pads;
  if (p === null) return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 - (padTop - padBottom) / 2 };
  const px0 = p.x - 40;
  const px1 = p.x + 40;
  const py0 = p.y - 50;
  const py1 = p.y + 25;
  const fit = (b0: number, b1: number, m0: number, m1: number, view: number, pad0: number, pad1: number): number => {
    const lo = Math.min(b0, m0);
    const hi = Math.max(b1, m1);
    const room = view - pad0 - pad1;
    if (hi - lo <= room) return (lo + hi) / 2 - (pad0 - pad1) / 2;
    // 밤손님이 뒤(아래 · 오른쪽)에 있으면 우두머리 앞끝을 띠 앞끝에, 앞에 있으면 우두머리 뒤끝을 띠 뒤끝에
    return m0 >= b0 ? b0 - pad0 + view / 2 : b1 + pad1 - view / 2;
  };
  return { x: fit(b.x0, b.x1, px0, px1, v.viewW, PAD_X, PAD_X), y: fit(b.y0, b.y1, py0, py1, v.viewH, padTop, padBottom) };
}

/** 한 프레임의 시선 셈에 드는 것 */
export interface LeanInput {
  world: WorldView;
  /** 틱 사이 보간 (0..1) */
  alpha: number;
  /** 실제로 흐른 시간 (초) */
  dt: number;
  view: LeanView;
  /** 우두머리 쪽지가 떠 있다 */
  intro: boolean;
  /** 움직임을 줄인다 (흔들림 0 · 기기 설정) */
  calm: boolean;
}

/**
 * 시선 감독. 프레임마다 update 를 부르고, 돌려받은 자리를 renderer.setFocus(자리, 1) 로 넘긴다.
 * null 이면 우두머리 싸움이 아니다: 그림의 카메라가 하던 대로 밤손님을 따라간다(setFocus(null)).
 */
export class LeanDirector {
  private leadX = 0;
  private leadY = 0;
  private leanX = 0;
  private leanY = 0;
  private spot: Spot | null = null;
  private mix = 0;
  private active = false;

  /** 판이 바뀌었을 때 (새 싸움터) */
  reset(): void {
    this.leadX = 0;
    this.leadY = 0;
    this.leanX = 0;
    this.leanY = 0;
    this.spot = null;
    this.mix = 0;
    this.active = false;
  }

  /** 지금 쓰러짐 · 등장 쪽으로 옮겨 간 정도 (0..1, 부드럽게 한 값). 시험용 */
  get focusMix(): number {
    const m = this.mix;
    return m * m * (3 - 2 * m);
  }

  update(inp: LeanInput): Spot | null {
    const { world: w, alpha, view: v } = inp;
    const slow = inp.calm ? CALM_SLOW : 1;
    const dt = Math.max(0, inp.dt);
    const boss = fightBoss(w);
    const lp = w.players.length > 0 ? w.localPlayer() : null;
    if (boss === null && this.mix <= 0) {
      this.active = false;
      return null;
    }
    let p: Spot | null = null;
    if (lp) p = { x: lp.px + (lp.x - lp.px) * alpha, y: lp.py + (lp.y - lp.py) * alpha };

    // 앞서 보기: 그림의 카메라가 하는 것과 같은 값. 시선을 막 넘겨받았으면 그 자리에서 시작한다
    const aimOn = lp !== null && lp.alive && !lp.downed;
    const lead = aimOn ? Math.min(LEAD_MAX, Math.max(0, lp.aimDist) * LEAD_SHARE) : 0;
    const lx = aimOn ? Math.cos(lp.aim) * lead : 0;
    const ly = aimOn ? Math.sin(lp.aim) * lead : 0;
    if (!this.active) {
      this.leadX = lx;
      this.leadY = ly;
      this.leanX = 0;
      this.leanY = 0;
      this.active = true;
    } else {
      this.leadX = damp(this.leadX, lx, LEAD_RATE, dt);
      this.leadY = damp(this.leadY, ly, LEAD_RATE, dt);
    }
    const nx = (p?.x ?? 0) + this.leadX;
    const ny = (p?.y ?? 0) + this.leadY;

    // 기울기: 살아 있는 우두머리와 싸우는 동안, 밤손님이 서 있을 때만
    let tx = 0;
    let ty = 0;
    const box = boss !== null ? bodyBox(boss, boss.px + (boss.x - boss.px) * alpha, boss.py + (boss.y - boss.py) * alpha) : null;
    const [padTop, padBottom] = v.pads;
    const keepX = v.viewW * KEEP_X;
    const keepT = padTop + v.viewH * KEEP_Y;
    const keepB = padBottom + v.viewH * KEEP_Y;
    if (box !== null && p !== null && aimOn && boss!.hp > 0 && !inp.intro) {
      tx = leanAxis(nx, box.x0, box.x1, p.x - 30, p.x + 30, v.viewW, PAD_X, PAD_X, keepX, keepX, false) - nx;
      ty = leanAxis(ny, box.y0, box.y1, p.y - 50, p.y + 20, v.viewH, padTop, padBottom, keepT, keepB, true) - ny;
    }
    this.leanX = damp(this.leanX, tx, LEAN_RATE * slow, dt);
    this.leanY = damp(this.leanY, ty, LEAN_RATE * slow, dt);
    let cx = nx + this.leanX;
    let cy = ny + this.leanY;
    if (p !== null && aimOn) {
      // 기울기가 풀리거나 붙는 도중에도 밤손님은 넉넉한 자리 밖으로 나가지 않는다
      const [xl, xu] = keepRange(p.x - 30, p.x + 30, v.viewW, keepX, keepX);
      const [yl, yu] = keepRange(p.y - 50, p.y + 20, v.viewH, keepT, keepB);
      if (xl <= xu) cx = clamp(cx, xl, xu);
      if (yl <= yu) cy = clamp(cy, yl, yu);
    }

    // 등장 · 쓰러짐: 우두머리와 밤손님을 함께 담는 자리로 옮겨 간다
    const dying = boss !== null && boss.hp <= 0;
    if (box !== null && (inp.intro || dying)) {
      this.spot = frameBoth(box, p, v);
      this.mix = inp.intro ? 1 : Math.min(1, this.mix + (dt * slow) / DEATH_EASE_IN);
    } else if (this.mix > 0) {
      this.mix = Math.max(0, this.mix - (dt * slow) / EASE_BACK);
    }
    if (this.mix > 0 && this.spot !== null) {
      const k = this.focusMix;
      cx += (this.spot.x - cx) * k;
      cy += (this.spot.y - cy) * k;
    }
    return { x: cx, y: cy };
  }
}
