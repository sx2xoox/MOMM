/**
 * 우두머리 싸움의 시선. 그림(renderer.setFocus)에 넘길 "볼 자리"를 프레임마다 정한다. DOM 을 모른다(시험이 Node 에서 돈다).
 *
 *  기울기   우두머리와 싸우는 동안 시선을 우두머리 쪽으로 기울여, 몸(발에서 볏까지)이 위의 체력바 · 아래의 재주 줄 밑에
 *           깔리지 않게 한다. 밤손님은 늘 화면 안쪽 넉넉한 자리에 둔다: 가장자리에서 가로 25%, HUD 가 덮는 띠에서
 *           세로 12% 를 비워 두고 그 안에서만 기운다. 기울기는 천천히 붙고 천천히 풀린다.
 *  전조     우두머리가 전조(windup) · 울음 · 돌진 전조 · 틈(stun)에 들면 그 몸이 화면에 들어야 한다(끊을 울음, 피할 공격,
 *           칠 틈). 그동안은 밤손님 자리를 가로 10% · 세로 3.5% 까지 좁혀 더 기울고 더 빨리 붙는다. 풀릴 때는 천천히.
 *           단계가 바뀌어 우두머리가 단계 들어서기(무적)를 하는 동안(PHASE_SHOW 초까지)도 그렇다: 싸움터와 몸짓이 바뀌는 때다.
 *  위 여유  우두머리가 싸움터 위 벽에 붙어 서면 머리가 체력바 밑에 든다. 카메라가 싸움터 밖으로 내주는 위 여유
 *           (topRoom)를 그 몸이 드는 만큼 더 늘린다(game.ts 가 Camera.setInsets 로 넘긴다). 늘 때는 빨리, 줄 때는 천천히.
 *  등장     우두머리 쪽지 동안은 우두머리와 밤손님을 한 화면에 담는다(introFrame). 쪽지가 닫히면 천천히 돌아온다.
 *           기울기는 쪽지 동안 미리 붙여 두고, 넓히기는 돌아오는 걸음에 맞춰 붙인다(돌아오다 지나치지 않게).
 *  쓰러짐   마지막 한 방이 들어가면(체력 0, 몸은 아직 있다) 같은 담기로 천천히 옮겨 가 쓰러지는 연출을 보이고,
 *           몸이 걷히면 천천히 돌아온다. 쓰러지는 동안은 밤손님이 다치지 않는다.
 *  넓히기   기울여도 우두머리 머리 위(체력바 밑)와 밤손님 발밑(아래 HUD 띠 안쪽 12%)을 함께 담을 수 없으면, 화면을
 *           조금 물려 더 넓게 본다(Spot.fit, FIT_MIN 까지). 키 큰 우두머리(무정란 · 어미)가 위 벽에 붙어 설 때다.
 *           HUD 는 화면 크기 그대로다. 등장 쪽지 동안은 넓히지 않는다. 넓힐 때는 조금 빨리, 돌아올 때는 천천히.
 *
 * 함께하기의 기기마다 제 밤손님(localPlayer)을 두고 따로 정한다. 손님의 복제본도 체력 · 생김새를 받으므로 같은 셈이 된다.
 * 시선을 넘기는 동안 그림의 카메라는 조준 쪽으로 앞서 보지 않으므로, 앞서 보기를 여기서 같은 값으로 셈해 넣는다.
 */
import { clamp, damp } from '@/core/math';
import { FIT_MIN, HUD_CLEAR, LEAD_MAX } from '@/render/camera';
import { bossLookMark } from '@/sim/boss';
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
/** 전조 동안 밤손님을 둘 자리 (KEEP_X · KEEP_Y 대신) */
export const KEEP_X_TELL = 0.1;
export const KEEP_Y_TELL = 0.035;
/** 전조에 붙는 빠르기 · 풀리는 빠르기 (초당) · 전조 동안의 기울기 빠르기 */
const TELL_ON = 7;
/** 단계가 바뀐 뒤 들어서기(무적)를 전조처럼 보이는 가장 긴 시간 (초) */
export const PHASE_SHOW = 2.5;
const TELL_OFF = 1.1;
const LEAN_RATE_TELL = 5;
/** 위 여유가 느는 빠르기 · 주는 빠르기 (초당). 머리 위로 더 비워 두는 너비 (월드 단위) */
const ROOM_ON = 8;
const ROOM_OFF = 1.6;
const ROOM_HEAD = 12;
/** 둘이 한 화면에 들지 않을 때 쓰러지는 몸을 띠 끝에서 띄우는 몫(띠에 남는 자리 가운데) */
const FAR_SHIFT = 0.55;
/** 넓히는 빠르기 · 돌아오는 빠르기 (초당) */
const FIT_ON = 1.5;
const FIT_OFF = 0.55;

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Spot {
  x: number;
  y: number;
  /** 보기 넓히기 (FIT_MIN..1). 없으면 1. 시선 감독이 내는 자리에만 붙는다 */
  fit?: number;
}

export interface LeanView {
  viewW: number;
  viewH: number;
  /** 위(우두머리 체력바와 그 아래 글) · 아래(재주 · 연장 줄)를 HUD 가 덮는 높이 (월드 단위) */
  pads: readonly [number, number];
}

/**
 * 살아 있는 우두머리가 몸을 보여야 하는 때인가: 전조(windup) · 울음(crow, 끊을 울음) · 돌진 전조(표시 charge) · 틈(stun).
 * 밤손님이 그 몸을 읽고 끊거나 피하거나 쳐야 하는 때다
 */
export function bossTell(e: Enemy): boolean {
  if (e.hp <= 0) return false;
  const a = e.anim;
  return a === 'windup' || a === 'crow' || a === 'stun' || e.crow > 0 || bossLookMark(e.def.look) === 'charge';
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
    // 다 담을 수 없으면 우두머리를 띠 가운데에서 밤손님 쪽으로 남는 자리의 FAR_SHIFT 만큼만 민다:
    // 몸이 HUD 띠 끝에 바짝 붙지 않고, 밤손님 쪽으로 조금 열려 있다
    const mid = (b0 + b1) / 2 - (pad0 - pad1) / 2;
    const slack = Math.max(0, (room - (b1 - b0)) / 2) * FAR_SHIFT;
    return (m0 + m1) / 2 >= (b0 + b1) / 2 ? mid + slack : mid - slack;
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
  /**
   * 위 여유를 더 받지 않을 때 카메라가 볼 수 있는 가장 위(월드 y, 보이는 띠의 위끝). 주면 topRoom 을 셈한다.
   * game.ts: -(싸움터 높이 / 2) - max(ARENA_MARGIN, HUD 위 inset + HUD_CLEAR)
   */
  viewTop?: number;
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
  private tell = 0;
  private room = 0;
  private fitK = 1;
  /** 등장 쪽지가 닫히고 담기에서 돌아오는 중이다 */
  private afterIntro = false;
  /** 단계 바뀜 보기: 지켜보는 우두머리 · 그 단계 · 남은 시간 (손님 기기도 같게 셈하도록 단계 번호만 본다) */
  private phaseBoss = -1;
  private phaseSeen = 0;
  private phaseShow = 0;

  /** 판이 바뀌었을 때 (새 싸움터) */
  reset(): void {
    this.leadX = 0;
    this.leadY = 0;
    this.leanX = 0;
    this.leanY = 0;
    this.spot = null;
    this.mix = 0;
    this.active = false;
    this.tell = 0;
    this.room = 0;
    this.fitK = 1;
    this.afterIntro = false;
    this.phaseBoss = -1;
    this.phaseSeen = 0;
    this.phaseShow = 0;
  }

  /** 지금 낸 보기 넓히기 (FIT_MIN..1) */
  get fit(): number {
    return this.fitK;
  }

  /**
   * 넓혀야 할 만큼. 우두머리 머리 위(ROOM_HEAD) 부터 밤손님 발밑까지가, 위 HUD 띠와 아래 넉넉한 자리(HUD 띠 + 12%)를
   * 뺀 띠에 들어가는 배율. LeanView 는 지금 넓히기(fitK)를 건 카메라의 값이므로 넓히지 않은 값으로 되돌려 셈한다
   */
  private fitNeed(box: Box, p: Spot, v: LeanView, arenaH: number): number {
    const [padTop, padBottom] = v.pads;
    const f0 = this.fitK;
    const room = (v.viewH - padTop - padBottom - v.viewH * KEEP_Y) * f0;
    const span = p.y + 20 - (box.y0 - ROOM_HEAD);
    if (span <= room || room <= 0) return 1;
    // 카메라는 싸움터 밖(HUD 비켜 두기와 위 여유 너머)을 보이지 않는다: 띠가 그보다 넓어지게는 물리지 않는다
    const band = (v.viewH - padTop - padBottom) * f0;
    const wnd = arenaH + 2 * HUD_CLEAR + this.room;
    return clamp(Math.max(room / span, band / Math.max(1, wnd)), FIT_MIN, 1);
  }

  /** 카메라가 싸움터 위로 더 내줄 너비 (월드 단위, 0 이상). LeanInput.viewTop 을 줄 때만 0 이 아니다 */
  get topRoom(): number {
    return this.room;
  }

  /** 지금 전조 쪽으로 좁힌 정도 (0..1). 시험용 */
  get tellMix(): number {
    return this.tell;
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
    if (boss === null && this.mix <= 0 && this.fitK >= 1) {
      this.active = false;
      this.tell = 0;
      this.room = inp.viewTop === undefined ? 0 : damp(this.room, 0, ROOM_OFF * slow, dt);
      if (this.room < 0.5) this.room = 0;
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
    // 전조 · 울음 · 틈 동안은 밤손님 자리를 좁혀 더 기운다. 붙을 때는 빨리, 풀릴 때는 천천히(자리가 넓어지며 부드럽게 돌아온다)
    this.phaseShow = Math.max(0, this.phaseShow - dt);
    if (boss !== null && boss.boss !== null) {
      const ph = boss.boss.phase;
      if (boss.id !== this.phaseBoss) {
        this.phaseBoss = boss.id;
        this.phaseSeen = ph;
        this.phaseShow = 0;
      } else if (ph !== this.phaseSeen) {
        this.phaseSeen = ph;
        this.phaseShow = PHASE_SHOW;
      }
    }
    const entering = boss !== null && this.phaseShow > 0 && boss.boss?.invuln === true;
    const tellOn = boss !== null && !inp.intro && (bossTell(boss) || entering);
    this.tell = damp(this.tell, tellOn ? 1 : 0, (tellOn ? TELL_ON : TELL_OFF) * slow, dt);
    const tk = this.tell;
    const keepX = v.viewW * (KEEP_X + (KEEP_X_TELL - KEEP_X) * tk);
    const keepY = v.viewH * (KEEP_Y + (KEEP_Y_TELL - KEEP_Y) * tk);
    const keepT = padTop + keepY;
    const keepB = padBottom + keepY;
    if (box !== null && p !== null && aimOn && boss!.hp > 0) {
      tx = leanAxis(nx, box.x0, box.x1, p.x - 30, p.x + 30, v.viewW, PAD_X, PAD_X, keepX, keepX, false) - nx;
      ty = leanAxis(ny, box.y0, box.y1, p.y - 50, p.y + 20, v.viewH, padTop, padBottom, keepT, keepB, true) - ny;
    }
    if (inp.intro || (this.afterIntro && this.mix > 0)) {
      // 쪽지 동안은 담기가 덮어 기울기가 보이지 않는다: 미리 다 붙여 두고, 쪽지가 닫혀 돌아오는 동안도(넓히기가 붙으며 자리가
      // 옮는다) 그대로 붙여 둔다. 담기에서 기운 자리로 곧게 돌아오고, 기울기가 뒤늦게 붙는 동안 시선이 밤손님 쪽으로
      // 지나쳤다가 우두머리가 체력바 밑으로 들어가는 일이 없다
      this.leanX = tx;
      this.leanY = ty;
    } else {
      const rate = (LEAN_RATE + (LEAN_RATE_TELL - LEAN_RATE) * tk) * slow;
      this.leanX = damp(this.leanX, tx, rate, dt);
      this.leanY = damp(this.leanY, ty, rate, dt);
    }

    // 위 여유: 우두머리 몸(머리 위 ROOM_HEAD 까지)이 위 HUD 띠 밑으로 들어가지 않게 카메라가 더 올라갈 수 있는 너비
    if (inp.viewTop !== undefined) {
      const need = box !== null ? Math.max(0, inp.viewTop - (box.y0 - ROOM_HEAD - padTop)) : 0;
      this.room = need > this.room ? damp(this.room, need, ROOM_ON, dt) : damp(this.room, need, ROOM_OFF * slow, dt);
      if (this.room < 0.5 && need === 0) this.room = 0;
    }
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

    // 넓히기: 등장 쪽지 동안은 하지 않는다. 쓰러지는 동안은 담기가 둘을 함께 담도록 그대로 셈하고, 몸이 걷히면 돌아온다
    if (inp.intro) {
      this.fitK = 1;
      this.afterIntro = true;
    } else if (box === null) {
      // 몸이 걷혔다: 담기가 돌아오는 시간(EASE_BACK) 안에 같이 돌아온다
      this.fitK = Math.min(1, this.fitK + ((1 - FIT_MIN) * dt * slow) / EASE_BACK);
    } else {
      const want = p !== null ? this.fitNeed(box, p, v, w.arena.h) : 1;
      this.fitK = damp(this.fitK, want, (want < this.fitK ? FIT_ON : FIT_OFF) * slow, dt);
      // 쪽지가 닫힌 뒤 돌아오는 동안은 넓히기도 담기와 같은 걸음으로 붙는다(돌아온 때 다 붙어 있다)
      if (this.afterIntro && this.mix > 0 && want < 1) this.fitK = Math.min(this.fitK, 1 + (want - 1) * (1 - this.focusMix));
      if (want >= 1 && this.fitK > 0.998) this.fitK = 1;
    }
    if (!inp.intro && (this.mix <= 0 || dying)) this.afterIntro = false;
    return { x: cx, y: cy, fit: this.fitK };
  }
}
