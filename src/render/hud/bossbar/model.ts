/**
 * 우두머리 체력바의 움직임. 그림 없이 셈만 한다(DOM 을 모른다 — 시험이 이 파일을 그대로 돌린다).
 *
 * 획의 끝(vis)은 체력(target)을 바로 따르지 않는다:
 *  - 줄면 타들어 간다(BURN). 120~220ms 동안 불씨 선이 왼쪽으로 먹어 들어간다.
 *    타는 도중에 또 맞으면 처음부터 다시 타지 않고 같은 불길이 이어서 먹는다.
 *    잃은 자리는 잠깐 검게 남는다(ghost) — 얼마나 크게 맞았는지가 보이게. 그다음 재가 되어 날린다.
 *  - 늘면 붓이 다시 긋는다(PAINT). 앞은 젖은 먹, 지나간 자리는 천천히 마른다.
 *    접힌 동안(무적) 돌아온 몫은 접힌 아래에서 긋지 않고 모아 두었다가, 다 펴지고 한 박자 뒤에
 *    접히기 전의 끝에서 새 끝까지 긋는다(EV_REFILL). 몇 % 만 돌아와도 붓질이 보이게 HELD_MIN 넘게 긋는다.
 * 그 밖의 연출(등장, 단계 전환, 무적의 접힘, 울음 빛, 대사, 쓰러짐)의 박자도 여기서 잰다.
 * 길이 단위: 획 전체 = 1. 흔들림은 설계 단위(s, 그리는 쪽이 픽셀로 바꾼다).
 */
import type { BossBarState } from '../bossSlot';

export const MODE_IDLE = 0;
export const MODE_BURN = 1;
export const MODE_PAINT = 2;

/** 획 끝의 생김새: 처음 그은 그대로 · 붓을 뗀 끝 · 탄 끝 */
export const END_NATURAL = 0;
export const END_BRUSH = 1;
export const END_BURNT = 2;

/** 그리는 쪽에 알리는 일 */
export const EV_HIT = 1;
export const EV_BIG = 2;
export const EV_PHASE = 3;
export const EV_STAMP = 4;
export const EV_TICK = 5;
export const EV_SEAL_FALL = 7;
/** 울음을 터뜨렸다 (새벽빛이 부적을 한 번 훑고 지나간다) */
export const EV_FLARE = 8;
/** 접힌 동안 돌아온 몫을 편 뒤에 긋기 시작한다 (a = 붓이 내려앉는 자리, b = 새 끝) */
export const EV_REFILL = 9;

/** 단계 눈금은 넷까지 (一 二 三 亖) */
export const MAX_TICKS = 4;

/** 박자 (초) */
export const TIMING = {
  UNROLL: 0.35,
  TITLE_AT: 0.16,
  TITLE_DUR: 0.3,
  NAME_AT: 0.24,
  NAME_DUR: 0.42,
  PAINT_AT: 0.58,
  PAINT_DUR: 0.9,
  STAMP_AT: 1.52,
  STAMP_DROP: 0.11,
  TICK_AT: 1.74,
  TICK_GAP: 0.08,
  INTRO_END: 2.05,
  BURN_MIN: 0.12,
  BURN_MAX: 0.22,
  /** 이만큼 안에 또 맞으면 같은 불길로 잇는다 */
  MERGE: 0.3,
  /** 붓을 뗀 끝이 처음 그은 끝(털이 갈라진 꼴)으로 풀리는 시간 */
  END_EASE: 0.12,
  /** 탄 자리가 검게 남는 시간, 그리고 아무리 이어 맞아도 넘지 않는 시간 */
  HOLD: 0.5,
  HOLD_MAX: 1.1,
  CRUMBLE: 0.32,
  WET_LIFE: 0.55,
  HEAT_DECAY: 0.6,
  FLASH: 0.34,
  REINK: 0.42,
  CRACK: 0.42,
  /** 단계 인장이 튀어 오르며 갈라지는 동안: 이것이 보인 뒤에 접기 시작한다 (무적인데 펼쳐 둔 틈을 줄인다) */
  CRACK_POP: 0.14,
  /** 갈라진 두 쪽이 날아 떨어지고 자국만 남기까지 */
  CRACK_FX: 0.95,
  /** 울음을 터뜨린 순간 새벽빛이 부적을 훑고 지나가는 시간 */
  FLARE: 0.6,
  FOLD_IN: 0.22,
  FOLD_OUT: 0.2,
  /** 다 펴진 뒤 모아 둔 회복을 긋기까지 (펴진 획의 옛 끝이 먼저 읽히게) */
  HELD_BEAT: 0.1,
  /** 모아 둔 회복을 긋는 시간: 아무리 적어도 HELD_MIN, 많아도 등장 붓질(PAINT_DUR)만큼 */
  HELD_MIN: 0.55,
  HELD_MAX: 0.9,
  CROW_FADE: 0.28,
  BARK_IN: 0.18,
  BARK_OUT: 0.42,
  /** 쓰러진 뒤 불이 붙기까지: 마지막 일격과 함께 바로 갈라지기 시작한다 */
  DEATH_WAIT: 0.06,
  DEATH_BURN: 1.1,
  SEAL_HANG: 0.14,
  SEAL_FALL: 0.8,
} as const;

/** 쓰러진 뒤 부적이 다 사라지기까지 */
export const DEATH_END = TIMING.DEATH_WAIT + TIMING.DEATH_BURN + TIMING.SEAL_HANG + TIMING.SEAL_FALL + 0.12;
/** 인장이 종이에 닿는 순간 */
export const STAMP_HIT = TIMING.STAMP_AT + TIMING.STAMP_DROP;
/** 이만큼 넘게 깎이면 종이가 움찔한다 */
export const BIG_HIT = 0.04;
/** 단계마다 획이 짙어지는 정도 */
export const DEEP_STEP = 0.14;
/** 한 프레임에 이만큼(체력의 몫) 넘게 깎이면 탄 끝이 가장 넓게 뜯긴다 */
export const TEAR_FULL = 0.15;
/** 뜯긴 넓이가 가장 넓은 채로 머무는 시간, 그 뒤 다 좁아지기까지 */
export const TEAR_HOLD = 0.5;
export const TEAR_FADE = 1.2;

/**
 * 한 프레임에 깎인 몫 → 탄 끝이 뜯긴 넓이의 몫 0..1. 큰 피해일수록 크게 뜯긴다 (작은 피해도 조금은 넓어지게 0.7 제곱).
 * 잇달아 맞는 작은 피해는 저마다 작게 센다: 고르게 좁은 띠로 탄다
 */
export function tearOf(amount: number): number {
  return amount > 0 ? Math.pow(clamp01(amount / TEAR_FULL), 0.7) : 0;
}
/** 막 탄 뒤에 이보다 적게 돌아오면 붓을 들지 않고 모아 둔다 (맞고 차기를 매 프레임 되풀이해도 끝이 떨지 않게) */
export const HEAL_DEADBAND = 0.005;
/** 한 프레임에 셈하는 가장 긴 시간 (숨은 탭에서 돌아왔을 때) */
export const DT_MAX = 0.1;

const EPS = 1e-4;
const GHOSTS = 8;
const EV_CAP = 48;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** 붓이 종이에 닿자마자 빠르게 나가다 끝에서 눌러 멈춘다 */
export function brushEase(p: number): number {
  return 1 - Math.pow(1 - clamp01(p), 1.8);
}
function brushEaseInv(e: number): number {
  return 1 - Math.pow(1 - clamp01(e), 1 / 1.8);
}

export interface Ghost {
  on: boolean;
  /** 왼쪽 끝 (불씨 선 쪽) */
  x0: number;
  /** 오른쪽 끝 (맞기 전의 끝) */
  x1: number;
  age: number;
  /** 마지막으로 이어 맞은 뒤 흐른 시간 */
  since: number;
  /** -1 = 아직 검게 남아 있다, 0..1 = 부서지는 중 */
  crumble: number;
  /** 이 프레임을 시작할 때의 crumble (그 사이에 떨어져 나간 조각을 그리는 쪽이 날린다) */
  crumble0: number;
  /** 지금 타고 있는 불길에 붙어 왼쪽 끝이 따라간다 */
  track: boolean;
  seed: number;
}

/** 획을 다시 긋는 한 번 (젖은 자리가 마르는 박자를 셈한다) */
interface Sweep {
  on: boolean;
  from: number;
  to: number;
  at: number;
  dur: number;
}

export class BarModel {
  uid = -1;
  /** 우두머리 정의의 id (uid 와 함께 열쇠) */
  bossId = '';
  /** 그릴 것이 있는가 */
  shown = false;
  /** 쓰러져 다 타고 없다 */
  done = false;
  /** 등장한 뒤 흐른 시간 */
  clock = 0;

  vis = 0;
  target = 0;
  mode = MODE_IDLE;
  end = END_NATURAL;
  burnLeft = 0;
  /** 불씨의 달아오름 1 → 0 */
  heat = 0;
  /** 탄 끝이 뜯긴 넓이 0..1 (tearOf). 크게 맞으면 넓어졌다가 TEAR_HOLD 뒤 천천히 좁아진다 */
  tear = 0;
  /** tear 가 따라가는 값, 그것을 정한 뒤 흐른 시간 */
  tearGoal = 0;
  tearT = 9;
  paintFrom = 0;
  paintTo = 0;
  paintT = 0;
  paintDur = 1;
  /** 등장의 붓질을 시작했다 */
  painted = false;
  /** 획이 한 번이라도 닿았던 가장 오른쪽 (그 너머는 탄 자국도 없는 빈 종이) */
  scorch = 0;
  /** 끝이 END_NATURAL 이 된 뒤 흐른 시간 (붓 끝 → 털 갈라진 끝으로 풀린다) */
  endT = 9;
  /** 마지막으로 탄 때 */
  burnAt = -9;
  /** 조금 돌아온 것을 모아 두었다 (붓을 아직 들지 않았다) */
  healPending = false;
  /** 접힌 동안 돌아온 것을 모아 두었다 (펴진 뒤에 긋는다) */
  healHeld = false;
  /** 다 펴진 채로 흐른 시간 (접혀 있으면 0) */
  openT = 9;
  readonly sweeps: Sweep[] = [
    { on: false, from: 0, to: 0, at: 0, dur: 1 },
    { on: false, from: 0, to: 0, at: 0, dur: 1 },
  ];
  readonly ghosts: Ghost[] = [];
  private active = -1;
  private ghostSeed = 0;

  joltA = 0;
  joltT = 9;
  private joltSign = 1;
  /** 흔들림 (설계 단위) */
  jx = 0;
  jy = 0;

  phase = 0;
  /** 마지막으로 단계를 넘긴 뒤 흐른 시간 (-1 = 넘긴 적 없음) */
  phaseT = -1;
  flashT = -1;
  reinkT = -1;
  deep = 0;
  deepFrom = 0;
  deepTo = 0;
  /** 단계 인장마다: -1 멀쩡함, 0.. 갈라진 뒤 흐른 시간 */
  readonly crack = new Float32Array(MAX_TICKS);
  ticks = 0;

  /** 무적의 접힘 0..1 */
  fold = 0;
  crow = 0;
  crowA = 0;
  /** 울음을 터뜨린 뒤 흐른 시간 (-1 = 없음) */
  flareT = -1;
  private crowWas = false;
  /** 지난 프레임에 받은 울음 게이지 그대로 (다 찼다가 꺼졌는지 본다: 도중에 끊긴 울음은 터뜨리지 않은 것) */
  private crowRaw = 0;

  bark: string | null = null;
  barkA = 0;
  barkT = 0;

  deathT = -1;

  /** 부서지는 시간과 검게 남는 시간 (가장자리 성질마다 다르다) */
  crumbleDur: number = TIMING.CRUMBLE;
  hold: number = TIMING.HOLD;

  readonly evK = new Int8Array(EV_CAP);
  readonly evA = new Float32Array(EV_CAP);
  readonly evB = new Float32Array(EV_CAP);
  evN = 0;

  constructor() {
    for (let i = 0; i < GHOSTS; i++) this.ghosts.push({ on: false, x0: 0, x1: 0, age: 0, since: 0, crumble: -1, crumble0: -1, track: false, seed: 0 });
    this.crack.fill(-1);
  }

  get busy(): boolean {
    return this.deathT >= 0 && !this.done;
  }

  get introDone(): boolean {
    return this.clock >= TIMING.INTRO_END;
  }

  reset(): void {
    this.uid = -1;
    this.bossId = '';
    this.shown = false;
    this.done = false;
    this.deathT = -1;
    this.evN = 0;
    this.clear();
  }

  private clear(): void {
    this.clock = 0;
    this.vis = 0;
    this.target = 0;
    this.mode = MODE_IDLE;
    this.end = END_NATURAL;
    this.burnLeft = 0;
    this.heat = 0;
    this.tear = this.tearGoal = 0;
    this.tearT = 9;
    this.painted = false;
    this.scorch = 0;
    this.endT = 9;
    this.burnAt = -9;
    this.healPending = false;
    this.healHeld = false;
    this.openT = 9;
    for (const sw of this.sweeps) sw.on = false;
    for (const g of this.ghosts) g.on = false;
    this.active = -1;
    this.joltA = 0;
    this.joltT = 9;
    this.jx = this.jy = 0;
    this.phase = 0;
    this.phaseT = -1;
    this.flashT = -1;
    this.reinkT = -1;
    this.deep = this.deepFrom = this.deepTo = 0;
    this.crack.fill(-1);
    this.ticks = 0;
    this.fold = 0;
    this.crow = 0;
    this.crowA = 0;
    this.flareT = -1;
    this.crowWas = false;
    this.crowRaw = 0;
    this.bark = null;
    this.barkA = 0;
    this.barkT = 0;
  }

  private push(k: number, a = 0, b = 0): void {
    if (this.evN >= EV_CAP) return;
    this.evK[this.evN] = k;
    this.evA[this.evN] = a;
    this.evB[this.evN] = b;
    this.evN++;
  }

  private begin(s: Readonly<BossBarState>): void {
    this.clear();
    this.uid = s.uid;
    this.bossId = s.id;
    this.deathT = -1;
    if (s.dead) {
      // 쓰러진 채로 처음 보았다: 보일 것이 없다
      this.shown = false;
      this.done = true;
      return;
    }
    this.shown = true;
    this.done = false;
    this.target = clamp01(s.hpRatio);
    this.ticks = Math.min(MAX_TICKS, s.thresholds.length);
    this.phase = s.phase;
    for (let i = 0; i < MAX_TICKS; i++) this.crack[i] = i < s.phase ? 99 : -1;
    this.deep = this.deepFrom = this.deepTo = Math.min(3, s.phase) * DEEP_STEP;
  }

  jolt(amount: number): void {
    // 몇 픽셀만: 15% 피해에 4u 남짓, 아무리 커도 4.5u (흔들림 설정은 그리는 쪽이 곱한다)
    const a = Math.min(4.5, 1.2 + 18 * amount);
    const left = this.joltA * Math.exp(-this.joltT / 0.09);
    this.joltA = Math.max(left, a);
    this.joltT = 0;
    this.joltSign = -this.joltSign;
  }

  private openGhost(): void {
    let pick = -1;
    let oldest = -1;
    for (let i = 0; i < GHOSTS; i++) {
      const g = this.ghosts[i]!;
      if (!g.on) {
        pick = i;
        break;
      }
      if (oldest < 0 || g.age > this.ghosts[oldest]!.age) oldest = i;
    }
    if (pick < 0) pick = oldest;
    if (this.active >= 0) this.ghosts[this.active]!.track = false;
    const g = this.ghosts[pick]!;
    g.on = true;
    g.x0 = g.x1 = this.vis;
    g.age = g.since = 0;
    g.crumble = g.crumble0 = -1;
    g.track = true;
    g.seed = ++this.ghostSeed;
    this.active = pick;
  }

  private startPaint(from: number, to: number, dur: number): void {
    // 앞서 그은 자리가 아직 젖어 있으면 그 박자를 남겨 둔다
    const [cur, old] = this.sweeps as [Sweep, Sweep];
    if (cur.on) {
      old.on = cur.on;
      old.from = cur.from;
      old.to = Math.min(cur.to, Math.max(cur.from, this.vis));
      old.at = cur.at;
      old.dur = cur.dur;
    }
    cur.on = true;
    cur.from = from;
    cur.to = to;
    cur.at = this.clock;
    cur.dur = dur;
    this.mode = MODE_PAINT;
    this.paintFrom = from;
    this.paintTo = to;
    this.paintT = 0;
    this.paintDur = dur;
    this.end = END_BRUSH;
    this.healPending = false;
  }

  private damage(hp: number): void {
    // 모아 둔 회복은 아직 보인 적이 없다: 얼마나 맞았는지는 보이는 끝에서 잰다
    const amount = (this.healHeld ? Math.min(this.target, this.vis) : this.target) - hp;
    this.target = hp;
    this.healPending = false;
    // 보이는 끝보다 덜 남았으면 모아 둔 회복은 없던 일이다 (그대로 타 들어간다)
    if (this.healHeld && hp < this.vis - EPS) this.healHeld = false;
    if (this.mode === MODE_PAINT) {
      if (hp >= this.vis) {
        // 붓이 아직 거기까지 가지 않았다: 지금 자리에서 지금 빠르기로 이어 가다 덜 긋고 멈춘다
        // (paintTo 만 바꾸면 남은 길의 비율이 바뀌어 붓끝이 뒤로 튄다)
        if (hp - this.vis <= EPS) {
          this.vis = hp;
          this.finishPaint();
          return;
        }
        const span = this.paintTo - this.paintFrom;
        const p = clamp01(this.paintT / this.paintDur);
        const speed = (span * 1.8 * Math.pow(1 - p, 0.8)) / this.paintDur;
        const dur = speed > 1e-3 ? (1.8 * (hp - this.vis)) / speed : 0.12;
        this.startPaint(this.vis, hp, Math.min(0.85, Math.max(0.06, dur)));
        return;
      }
      this.mode = MODE_IDLE;
      this.sweeps[0]!.to = this.vis;
    }
    if (this.vis <= hp + EPS) return;
    const rem = this.vis - hp;
    const dur = TIMING.BURN_MIN + (TIMING.BURN_MAX - TIMING.BURN_MIN) * clamp01(rem / 0.25);
    this.burnLeft = this.mode === MODE_BURN ? Math.max(this.burnLeft, dur * 0.8) : dur;
    this.mode = MODE_BURN;
    this.end = END_BURNT;
    this.heat = 1;
    this.burnAt = this.clock;
    // 뜯긴 넓이: 지금보다 크게 맞았을 때만 새로 잡는다 (작은 피해가 이어져도 큰 상처의 넓이를 붙잡아 두지 않는다)
    const k = tearOf(amount);
    if (k >= this.tearGoal) {
      this.tearGoal = k;
      this.tearT = 0;
    }
    const a = this.active >= 0 ? this.ghosts[this.active]! : null;
    if (a && a.on && a.track && a.crumble < 0 && a.since < TIMING.MERGE) a.since = 0;
    else this.openGhost();
    this.push(EV_HIT, amount, this.vis);
    if (amount >= BIG_HIT) {
      this.jolt(amount);
      this.push(EV_BIG, amount, this.vis);
    }
  }

  private heal(hp: number): void {
    this.target = hp;
    const gap = hp - this.vis;
    // 타는 중에 조금 돌아왔을 뿐이면 불길이 덜 먹고 멈춘다 (target 이 올라갔으니 저절로)
    if (gap <= EPS) return;
    // 막 탔는데 아주 조금 돌아왔다: 붓을 들지 않고 모아 둔다 (MERGE 가 지나거나 더 모이면 긋는다)
    if (this.mode !== MODE_PAINT && gap < HEAL_DEADBAND && this.clock - this.burnAt < TIMING.MERGE) {
      this.healPending = true;
      return;
    }
    // 접혀 있다: 접힌 아래에서 그으면 아무도 못 본다. 모아 두었다가 펴진 뒤에 긋는다
    // (막 펴져 쉬는 동안 또 차도 같은 한 획에 보탠다: 붓을 두 번 들지 않는다)
    if (this.fold > 0 || this.healHeld) {
      this.healPending = false;
      this.healHeld = true;
      return;
    }
    if (this.active >= 0) {
      this.ghosts[this.active]!.track = false;
      this.active = -1;
    }
    // 붓은 지금 끝에서 다시 출발한다 (긋던 중이면 그 자리에서 이어 긋는다)
    this.startPaint(this.vis, hp, Math.min(0.85, Math.max(0.3, 0.26 + gap * 1.4)));
  }

  /** 지금 이 자리(0..1)의 먹이 얼마나 젖어 있나 0..1 */
  wetness(x: number): number {
    let w = 0;
    for (let i = 0; i < 2; i++) {
      const sw = this.sweeps[i]!;
      if (!sw.on || x < sw.from || x > sw.to || x > this.vis + 1e-6) continue;
      const span = sw.to - sw.from;
      const p = span > EPS ? brushEaseInv((x - sw.from) / span) : 1;
      const age = this.clock - (sw.at + p * sw.dur);
      const v = 1 - age / TIMING.WET_LIFE;
      if (v > w) w = v;
    }
    return clamp01(w);
  }

  private finishPaint(): void {
    this.mode = MODE_IDLE;
    if (this.vis >= 0.995) {
      this.end = END_NATURAL;
      this.endT = 0;
    } else {
      this.end = END_BRUSH;
    }
  }

  update(s: Readonly<BossBarState>, dtIn: number): void {
    // 새 우두머리 (정의가 바뀌었거나 등장 번호가 바뀌었다), 또는 다 타고 없어진 뒤 살아 있는 상태가 다시 왔다
    if (s.uid !== this.uid || s.id !== this.bossId || (this.done && !s.dead)) this.begin(s);
    if (!this.shown || this.done) return;
    const dt = dtIn > 0 ? (dtIn < DT_MAX ? dtIn : DT_MAX) : 0;
    const prev = this.clock;
    this.clock += dt;
    const t = this.clock;
    const T = TIMING;
    // 깨진 값(NaN)은 받지 않는다: 지난 값을 그대로 둔다
    const hp = s.dead ? 0 : Number.isFinite(s.hpRatio) ? clamp01(s.hpRatio) : this.target;

    // ── 등장 ──
    if (!this.painted) {
      this.target = hp;
      if (t >= T.PAINT_AT) {
        this.painted = true;
        this.startPaint(0, hp, T.PAINT_DUR * (0.45 + 0.55 * hp));
      }
    } else if (hp < this.target - EPS) {
      this.damage(hp);
    } else if (hp > this.target + EPS) {
      this.heal(hp);
    } else if (this.healPending && this.mode !== MODE_PAINT && (t - this.burnAt >= T.MERGE || this.target - this.vis >= HEAL_DEADBAND)) {
      this.healPending = false;
      if (this.target > this.vis + EPS) this.heal(this.target);
    }
    if (prev < STAMP_HIT && t >= STAMP_HIT) {
      this.push(EV_STAMP);
      this.jolt(0.07);
    }
    for (let i = 0; i < this.ticks; i++) {
      const at = T.TICK_AT + i * T.TICK_GAP;
      if (prev < at && t >= at) this.push(EV_TICK, i);
    }

    // ── 획의 끝 ──
    if (this.mode === MODE_BURN) {
      this.heat = 1;
      if (this.target >= this.vis - EPS) {
        // 타는 사이에 그만큼 돌아왔다: 불길이 거기서 멈춘다 (끝을 오른쪽으로 되밀지 않는다)
        this.mode = MODE_IDLE;
      } else {
        const k = this.burnLeft > dt ? dt / this.burnLeft : 1;
        this.vis -= (this.vis - this.target) * k;
        this.burnLeft -= dt;
        if (this.burnLeft <= 0 || this.vis - this.target < EPS) {
          this.vis = this.target;
          this.mode = MODE_IDLE;
        }
      }
    } else {
      this.heat = Math.max(0, this.heat - dt / T.HEAT_DECAY);
    }
    this.tearT += dt;
    if (this.tearT > TEAR_HOLD) this.tearGoal = Math.max(0, this.tearGoal - dt / TEAR_FADE);
    // 넓어질 때는 두세 프레임 안에, 좁아질 때는 tearGoal 그대로 (이미 천천히 내린다)
    this.tear = this.tearGoal > this.tear ? this.tear + (this.tearGoal - this.tear) * Math.min(1, dt / 0.02) : this.tearGoal;
    if (this.mode === MODE_PAINT) {
      this.paintT += dt;
      const p = this.paintT / this.paintDur;
      this.vis = this.paintFrom + (this.paintTo - this.paintFrom) * brushEase(p);
      if (p >= 1) {
        this.vis = this.paintTo;
        this.finishPaint();
      }
      if (this.vis > this.scorch) this.scorch = this.vis;
    }
    for (let i = 0; i < 2; i++) {
      const sw = this.sweeps[i]!;
      if (sw.on && t - (sw.at + sw.dur) > T.WET_LIFE + 0.05) sw.on = false;
    }
    this.endT += dt;

    // ── 탄 자리 ──
    for (let i = 0; i < GHOSTS; i++) {
      const g = this.ghosts[i]!;
      if (!g.on) continue;
      g.age += dt;
      g.since += dt;
      g.crumble0 = g.crumble;
      if (g.track && this.vis < g.x0) g.x0 = this.vis;
      const burning = g.track && this.mode === MODE_BURN;
      if (g.crumble < 0 && ((g.since >= this.hold && !burning) || g.age >= T.HOLD_MAX)) {
        g.crumble = 0;
        g.track = false;
        if (this.active === i) {
          this.active = -1;
          // 불길이 아직 먹고 있으면 그다음 자리는 새 탄 자리가 받는다
          if (this.mode === MODE_BURN) this.openGhost();
        }
      }
      if (g.crumble >= 0) {
        g.crumble += dt / this.crumbleDur;
        if (g.crumble >= 1) g.on = false;
      }
      if (g.on && this.vis >= g.x1 - EPS && !g.track) g.on = false;
    }

    // ── 흔들림 ──
    this.joltT += dt;
    if (this.joltT < 0.6) {
      const k = this.joltA * Math.exp(-this.joltT / 0.085);
      this.jx = k * Math.sin(this.joltT * 62) * this.joltSign;
      this.jy = 0.5 * k * Math.sin(this.joltT * 79 + 1.3);
    } else {
      this.jx = this.jy = 0;
    }

    // ── 단계 ──
    if (s.phase !== this.phase) {
      if (s.phase > this.phase && this.introDone) {
        for (let i = this.phase; i < s.phase && i < MAX_TICKS; i++) {
          this.crack[i] = 0;
          this.push(EV_PHASE, i);
        }
        this.flashT = 0;
        this.phaseT = 0;
        this.reinkT = 0;
        this.deepFrom = this.deep;
        this.deepTo = Math.min(3, s.phase) * DEEP_STEP;
        this.jolt(0.06);
      } else {
        for (let i = 0; i < MAX_TICKS; i++) this.crack[i] = i < s.phase ? 99 : -1;
        this.deep = this.deepFrom = this.deepTo = Math.min(3, Math.max(0, s.phase)) * DEEP_STEP;
      }
      this.phase = s.phase;
    }
    if (this.ticks !== Math.min(MAX_TICKS, s.thresholds.length)) this.ticks = Math.min(MAX_TICKS, s.thresholds.length);
    for (let i = 0; i < MAX_TICKS; i++) if (this.crack[i]! >= 0 && this.crack[i]! < 50) this.crack[i]! += dt;
    if (this.phaseT >= 0) this.phaseT += dt;
    if (this.flashT >= 0) {
      this.flashT += dt;
      if (this.flashT > T.FLASH) this.flashT = -1;
    }
    if (this.reinkT >= 0) {
      this.reinkT += dt;
      if (this.reinkT >= T.REINK) {
        this.reinkT = -1;
        this.deep = this.deepTo;
      }
    }

    // ── 무적: 종이가 접힌다 (등장 연출 동안은 다들 아는 일이라 접지 않는다.
    //    단계 인장이 튀어 오르며 갈라지는 것(CRACK_POP)이 먼저 보이고 나서 곧 접는다. 덧칠은 접힌 아래에서 마저 한다) ──
    // 붓이 긋는 동안(단계 전환의 회복)에는 접기 시작하지 않는다 — 다 그은 걸 보이고 접는다. 이미 접혀 있으면 펴지 않는다
    const popping = this.phaseT >= 0 && this.phaseT < T.CRACK_POP;
    const wantRaw = s.invuln && s.introT <= 0 && this.introDone && this.deathT < 0 && !popping;
    const foldWant = wantRaw && (this.fold > 0 || this.mode !== MODE_PAINT) ? 1 : 0;
    if (foldWant > this.fold) this.fold = Math.min(1, this.fold + dt / T.FOLD_IN);
    else if (foldWant < this.fold) this.fold = Math.max(0, this.fold - dt / T.FOLD_OUT);
    this.openT = this.fold > 0 ? 0 : this.openT + dt;
    // 접힌 동안 돌아온 몫: 다 펴지고 한 박자 뒤, 접히기 전의 끝에서 새 끝까지 붓이 긋는다
    if (this.healHeld && this.fold <= 0 && this.openT >= T.HELD_BEAT && this.deathT < 0) {
      this.healHeld = false;
      const gap = this.target - this.vis;
      if (gap > EPS) {
        if (this.active >= 0) {
          this.ghosts[this.active]!.track = false;
          this.active = -1;
        }
        this.push(EV_REFILL, this.vis, this.target);
        this.startPaint(this.vis, this.target, Math.min(T.HELD_MAX, Math.max(T.HELD_MIN, 0.3 + gap * 1.1)));
      }
    }

    // ── 울음 ──
    const crowOn = s.crow !== null && this.deathT < 0;
    // 다 찬 울음이 꺼졌다(또는 한 번에 크게 떨어졌다) = 울음을 터뜨렸다
    if (this.deathT < 0 && !s.dead && this.crowWas && this.crowRaw >= 0.97 && (!crowOn || (s.crow as number) < this.crowRaw - 0.4)) {
      this.flareT = 0;
      this.push(EV_FLARE);
    }
    this.crowWas = crowOn;
    this.crowRaw = crowOn ? (s.crow as number) : 0;
    if (this.flareT >= 0) {
      this.flareT += dt;
      if (this.flareT > T.FLARE) this.flareT = -1;
    }
    if (crowOn) this.crow += ((s.crow as number) - this.crow) * Math.min(1, dt * 12);
    this.crowA = crowOn ? Math.min(1, this.crowA + dt / T.CROW_FADE) : Math.max(0, this.crowA - dt / T.CROW_FADE);
    if (this.crowA <= 0) this.crow = 0;

    // ── 대사 ──
    const b = this.deathT >= 0 ? null : s.bark;
    if (b !== null && b !== '') {
      if (b !== this.bark) {
        this.bark = b;
        this.barkT = 0;
        this.barkA = 0;
      }
      this.barkT += dt;
      this.barkA = Math.min(1, this.barkA + dt / T.BARK_IN);
    } else if (this.bark !== null) {
      this.barkA = Math.max(0, this.barkA - dt / T.BARK_OUT);
      if (this.barkA <= 0) this.bark = null;
    }

    // ── 쓰러짐 ──
    if (s.dead && this.deathT < 0) this.deathT = 0;
    if (this.deathT >= 0) {
      const d0 = this.deathT;
      this.deathT += dt;
      const d1 = this.deathT;
      const fall = T.DEATH_WAIT + T.DEATH_BURN + T.SEAL_HANG;
      if (d0 < fall && d1 >= fall) this.push(EV_SEAL_FALL);
      if (d1 >= DEATH_END) this.done = true;
    }
  }
}
