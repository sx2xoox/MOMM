/**
 * 동작 → 자세. 순수한 계산만 있다(캔버스 없음) — 굽는 쪽과 바로 그리는 쪽이 같은 자세를 쓴다.
 *
 * 자세의 단위: 길이는 look.size 를 1 로 본 값, 각도는 rad.
 * 화면 좌표(y 가 아래)에서 양의 회전은 시계 방향 = 오른쪽을 보는 닭이 앞으로 숙이는 쪽이다.
 */
import type { Anim, ChickenBody, ChickenLook } from '../../look';
import { bossLookMark } from '@/sim/boss';

const TAU = Math.PI * 2;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (t: number): number => {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
};
const outCubic = (t: number): number => 1 - (1 - clamp01(t)) ** 3;
const outBack = (t: number): number => {
  const u = clamp01(t) - 1;
  return 1 + 2.4 * u * u * u + 1.4 * u * u;
};
const frac = (v: number): number => v - Math.floor(v);

/** 동작별 구운 장 수 */
export const ANIM_FRAMES: Readonly<Record<Anim, number>> = {
  idle: 4,
  walk: 8,
  windup: 3,
  attack: 3,
  crow: 4,
  stun: 4,
  hurt: 2,
  spawn: 5,
  fly: 4,
  burrow: 4,
};

export const ANIMS: readonly Anim[] = ['idle', 'walk', 'windup', 'attack', 'crow', 'stun', 'hurt', 'spawn', 'fly', 'burrow'];

/** 등장 연출 길이(초) */
export const SPAWN_TIME = 0.6;

/** 가만히 있을 때의 장 순서. 한 칸 0.2초. 0 숨 들이쉼 · 1 내쉼 · 2 고개 까딱 · 3 눈 깜박 */
const IDLE_STEPS = [0, 1, 1, 0, 0, 1, 2, 2, 2, 0, 3, 0] as const;
const IDLE_STEP = 0.2;
const IDLE_LOOP = IDLE_STEPS.length * IDLE_STEP;

/** 걷기 한 바퀴(두 걸음)에 걸리는 시간. 뒤뚱거릴수록, 클수록 느리다 */
export function walkPeriod(look: ChickenLook): number {
  const gait = look.gait ?? 0.5;
  const big = Math.min(1.9, Math.max(0.78, Math.pow(look.size / 30, 0.32)));
  return lerp(0.72, 0.36, gait) * big;
}

/**
 * 쓰러진 우두머리(엔진의 표시 'down')의 자세는 되풀이하지 않고 한 번 흘러가 멈춘다: 장 번호가 시간에 따라 늘기만 한다.
 * 동작마다 장이 바뀌는 시각(초)과 그 장을 구울 대표 시각
 */
const DOWN_STEPS: Partial<Record<Anim, { at: readonly number[]; t: readonly number[] }>> = {
  stun: { at: [0.12, 0.28, 0.46], t: [0.06, 0.2, 0.36, 0.62] },
  fly: { at: [0.1, 0.22, 0.34], t: [0.05, 0.16, 0.28, 0.44] },
  burrow: { at: [0.2, 0.42, 0.7], t: [0.1, 0.3, 0.56, 0.95] },
  hurt: { at: [0.22], t: [0.12, 0.5] },
};
/** 품고 앉은 몸(다리 있는 몸의 down 'spawn'): 앉기 두 장 → 앉은 채 → 가라앉기 세 장 */
const DOWN_SIT_STEPS = { at: [0.18, 1.3, 1.62, 1.95], t: [0.15, 0.6, 1.45, 1.78, 2.2] } as const;
/** 품고 앉은 몸이 가라앉기 시작하는 때(초)와 가라앉는 데 드는 시간. 누운 몸의 가라앉기(burrow)와 같은 길이다 */
export const SIT_SINK_AT = 1.2;
export const SINK_TIME = 0.95;

/** 쓰러진 우두머리의 몸인가(엔진이 붙인 표시). 이때만 눕는 자세 · 품는 자세 · 가라앉는 자세를 쓴다 */
export const isDown = (look: ChickenLook): boolean => bossLookMark(look) === 'down';

function downSteps(look: ChickenLook, anim: Anim): { at: readonly number[]; t: readonly number[] } | undefined {
  if (anim === 'spawn') return legless(look.body) ? undefined : DOWN_SIT_STEPS;
  return DOWN_STEPS[anim];
}

/**
 * 쓰러진 몸이 땅에 잠긴 정도(0..1, 매끈하게). 누운 몸의 burrow 와 품고 앉은 몸(다리 있는 몸의 spawn)이 SIT_SINK_AT 뒤에 잠기는 것.
 * 덧그림이 땅에 놓은 것(둥지 · 떨군 솔 · 꽂힌 칼 · 새는 빛)을 몸과 함께 옅게 할 때 쓴다
 */
export function downSink(look: ChickenLook, anim: Anim, t: number): number {
  if (!isDown(look)) return 0;
  if (anim === 'burrow') return smooth(t / SINK_TIME);
  if (anim === 'spawn' && !legless(look.body)) return smooth((t - SIT_SINK_AT) / SINK_TIME);
  return 0;
}

/** 지금 보여 줄 장 번호 */
export function animFrame(look: ChickenLook, anim: Anim, t: number): number {
  const s = t > 0 ? t : 0;
  const down = isDown(look) ? downSteps(look, anim) : undefined;
  if (down !== undefined) {
    let k = 0;
    while (k < down.at.length && s >= down.at[k]!) k++;
    return k;
  }
  switch (anim) {
    case 'idle':
      return IDLE_STEPS[Math.floor(frac(s / IDLE_LOOP) * IDLE_STEPS.length) % IDLE_STEPS.length]!;
    case 'walk':
      return Math.floor(frac(s / walkPeriod(look)) * 8) % 8;
    case 'windup':
      return s < 0.06 ? 0 : 1 + (Math.floor((s - 0.06) / 0.08) % 2);
    case 'attack':
      return s < 0.08 ? 0 : s < 0.2 ? 1 : 2;
    case 'crow':
      return Math.floor(s / 0.07) % 4;
    case 'stun':
      return Math.floor(s / 0.2) % 4;
    case 'hurt':
      return s < 0.07 ? 0 : 1;
    case 'spawn':
      return Math.min(4, Math.floor(s / 0.12));
    case 'fly':
      return Math.floor(s / 0.08) % 4;
    case 'burrow':
      return s < 0.12 ? 0 : s < 0.3 ? 1 : 2 + (Math.floor((s - 0.3) / 0.22) % 2);
  }
}

/** 그 장을 구울 때 쓰는 대표 시각 */
export function frameTime(look: ChickenLook, anim: Anim, frame: number): number {
  const down = isDown(look) ? downSteps(look, anim) : undefined;
  if (down !== undefined) return down.t[Math.max(0, Math.min(down.t.length - 1, frame))]!;
  switch (anim) {
    case 'idle':
      return [0, 0.4, 1.5, 2.08][frame] ?? 0;
    case 'walk':
      return (frame / 8) * walkPeriod(look);
    case 'windup':
      return [0.03, 0.1, 0.18][frame] ?? 0.1;
    case 'attack':
      return [0.05, 0.13, 0.3][frame] ?? 0.3;
    case 'crow':
      return 0.3 + frame * 0.07;
    case 'stun':
      return frame * 0.2;
    case 'hurt':
      return [0.03, 0.13][frame] ?? 0.13;
    case 'spawn':
      return [0.03, 0.15, 0.27, 0.39, 0.57][frame] ?? 0.57;
    case 'fly':
      return frame * 0.08;
    case 'burrow':
      return [0.06, 0.2, 0.41, 0.63][frame] ?? 0.41;
  }
}

export type EyeState = 'open' | 'blink' | 'cross' | 'wide' | 'narrow' | 'wince';

export interface Pose {
  anim: Anim;
  /** 흐른 시간(초). 불꽃·넋 꼬리처럼 저절로 움직이는 것에 쓴다 */
  t: number;
  /** 온몸을 들어 올린다(음수 = 위) */
  rootY: number;
  /** 발을 축으로 온몸을 돌린다 */
  rot: number;
  /** 발을 축으로 온몸을 늘이고 줄인다 */
  sx: number;
  sy: number;
  /** 땅에 묻힌 정도 0..1 */
  sink: number;
  /** 흙이 튀는 정도 0..1 */
  dirt: number;
  /** 좌우 떨림 */
  shake: number;
  bodyX: number;
  bodyY: number;
  /** 몸 기울기. 양수 = 앞으로 숙인다 */
  pitch: number;
  headX: number;
  headY: number;
  /** 양수 = 부리가 아래로 */
  headRot: number;
  /** 부리 벌림 0..1 */
  beak: number;
  /** 볏이 서는 정도(1 = 평소) */
  comb: number;
  /** 꼬리 들기(rad) */
  tail: number;
  /** -0.4 축 늘어짐 · 0 접음 · 1 활짝 */
  wing: number;
  /** 걸음 위상 0..1, 서 있으면 -1 */
  walk: number;
  stride: number;
  /** 다리 벌림 */
  splay: number;
  /** 웅크림 0..1 */
  crouch: number;
  /** 다리 접어 올림 0..1 */
  tuck: number;
  eye: EyeState;
  /** 멱(턱볏) 부풀기(1 = 평소) */
  wattle: number;
  /** 모이주머니 부풀기 0..1 */
  puff: number;
  /** 긴장 표시 0..1 (전조) */
  alert: number;
  /** 울음 세기 0..1 */
  cry: number;
  /** 등장 방식 진행도: 떨어지는 중이면 1 → 0 */
  drop: number;
  /** 목깃 세우기 0..1. 싸우려는 닭은 목깃을 편다 */
  ruff: number;
}

export function restPose(anim: Anim, t: number): Pose {
  return {
    anim,
    t,
    rootY: 0,
    rot: 0,
    sx: 1,
    sy: 1,
    sink: 0,
    dirt: 0,
    shake: 0,
    bodyX: 0,
    bodyY: 0,
    pitch: 0,
    headX: 0,
    headY: 0,
    headRot: 0,
    beak: 0,
    comb: 1,
    tail: 0,
    wing: 0,
    walk: -1,
    stride: 0,
    splay: 0,
    crouch: 0,
    tuck: 0,
    eye: 'open',
    wattle: 1,
    puff: 0,
    alert: 0,
    cry: 0,
    drop: 0,
    ruff: 0,
  };
}

/** 등장하는 법이 몸에 따라 다르다 */
export type SpawnStyle = 'emerge' | 'drop' | 'fade' | 'still';
export function spawnStyle(body: ChickenBody): SpawnStyle {
  if (body === 'ghost') return 'fade';
  if (body === 'egg' || body === 'head') return 'drop';
  return 'emerge';
}

/** 우두머리만 한 알(이 크기부터). 떨어져 나오지 않는다: 우두머리의 spawn 은 등장이 아니라 쓰러진 뒤 모습이다 */
export const BIG_EGG = 110;

/** 생김새 전체로 본 등장법: 큰 알은 제자리에서 떤다(무정란이 쓰러질 때 · 해알이 드러날 때) */
export function spawnStyleOf(look: Pick<ChickenLook, 'body' | 'size'>): SpawnStyle {
  if (look.body === 'egg' && look.size >= BIG_EGG) return 'still';
  return spawnStyle(look.body);
}

/** 떠 있는 몸인가(다리가 없다) */
export const hovers = (body: ChickenBody): boolean => body === 'ghost' || body === 'head';

/** 다리 없이 그리는 몸(알 · 머리 · 넋 · 뱀): 눕는 자세를 몸통을 숙이는 것으로만 푼다 */
const legless = (body: ChickenBody): boolean => body === 'egg' || body === 'head' || body === 'ghost' || body === 'serpent';

/**
 * 쓰러진 우두머리의 자세(isDown). 기절의 X 눈과 흔들림 대신, 한 번 무너져 그대로 있는다.
 *  stun    엎드려 눕는다: 다리를 접고 땅에 배를 대고, 머리를 앞으로 떨어뜨리고, 날개가 늘어진다. 눈을 감는다
 *  fly     누운 채 날개를 한 번 폈다 접는다(첫닭)
 *  spawn   품는다: 다리를 접고 깃을 부풀려 날개를 내려 덮으며 앉는다(어미). SIT_SINK_AT 뒤에는 앉은 그대로 땅에 잠긴다.
 *          알 몸은 원래의 'still' 그대로
 *  hurt    기댄다 · 숙인다: 무릎을 굽히고 몸을 앞으로 숙여 고개를 떨군다(오골이 꽂은 칼에 기대기, 문하생의 절)
 *  burrow  누운 몸이 천천히 땅(재 · 깃 무더기)에 가라앉는다. 흙은 튀지 않는다
 * 그 밖의 동작(울음)은 살아 있을 때와 같다
 */
function downPose(look: ChickenLook, anim: Anim, t: number, p: Pose): boolean {
  const odd = legless(look.body);
  const lie = (k: number): void => {
    if (odd) {
      p.crouch = k;
      p.pitch = 0.2 * k;
      p.headY = 0.16 * k;
      p.headRot = 0.5 * k;
      p.sy = 1 - 0.08 * k;
      p.sx = 1 + 0.05 * k;
    } else {
      p.crouch = k;
      p.tuck = k;
      p.sink = 0.11 * k;
      p.pitch = 0.42 * k;
      p.rot = 0.1 * k;
      p.bodyX = 0.03 * k;
      p.headX = 0.15 * k;
      p.headY = 0.3 * k;
      p.headRot = 0.95 * k;
      p.sy = 1 - 0.07 * k;
      p.sx = 1 + 0.06 * k;
    }
    p.wing = -0.4 * k;
    p.tail = -0.45 * k;
    p.comb = 1 - 0.4 * k;
    p.beak = 0.12 * k;
    p.eye = k < 0.35 ? 'wince' : 'blink';
  };
  switch (anim) {
    case 'stun': {
      // 무너지는 동안 한 번 크게 기울었다가 바닥에 닿아 조금 튄다
      const k = smooth(t / 0.5);
      lie(k);
      if (!odd) p.rot += 0.08 * Math.sin(Math.PI * clamp01(t / 0.5));
      return true;
    }
    case 'fly': {
      lie(1);
      const open = Math.sin(Math.PI * clamp01(t / 0.44));
      p.wing = lerp(-0.4, 1, open);
      p.headY = lerp(p.headY, p.headY * 0.4, open);
      p.headRot = lerp(p.headRot, p.headRot * 0.4, open);
      p.eye = open > 0.3 ? 'narrow' : 'blink';
      return true;
    }
    case 'burrow': {
      lie(1);
      const k = smooth(t / SINK_TIME);
      p.sink += (0.86 - p.sink) * k;
      return true;
    }
    case 'hurt': {
      // 무릎을 굽혀 앞으로 숙이고 고개를 떨군다. 다리 없는 몸은 몸통만 숙인다
      const k = smooth(t / 0.45);
      p.crouch = (odd ? 0.3 : 0.5) * k;
      p.pitch = 0.34 * k;
      p.sink = odd ? 0 : 0.05 * k;
      p.bodyX = 0.04 * k;
      p.headX = 0.1 * k;
      p.headY = 0.2 * k;
      p.headRot = 0.7 * k;
      p.wing = -0.2 * k;
      p.tail = -0.25 * k;
      p.comb = 1 - 0.25 * k;
      p.eye = k < 0.4 ? 'wince' : 'blink';
      return true;
    }
    case 'spawn': {
      if (odd) return false;
      const k = smooth(t / 0.45);
      p.crouch = k;
      p.tuck = k;
      p.sink = 0.11 * k + (0.86 - 0.11) * smooth((t - SIT_SINK_AT) / SINK_TIME);
      p.pitch = 0.08 * k;
      p.puff = 0.6 * k;
      p.ruff = 0.3 * k;
      p.wing = 0.32 * k;
      p.tail = -0.15 * k;
      p.headY = 0.05 * k;
      p.headRot = 0.18 * k;
      p.sx = 1 + 0.05 * k;
      p.sy = 1 - 0.04 * k;
      p.eye = t < 0.3 ? 'open' : 'blink';
      return true;
    }
    default:
      return false;
  }
}

export function poseOf(look: ChickenLook, anim: Anim, time: number, charge?: number): Pose {
  const t = time > 0 ? time : 0;
  const p = restPose(anim, t);
  const gait = look.gait ?? 0.5;
  if (isDown(look) && downPose(look, anim, t, p)) return p;

  switch (anim) {
    case 'idle': {
      const u = t % IDLE_LOOP;
      const jerk = smooth((u - 1.2) / 0.05) * (1 - smooth((u - 1.76) / 0.05));
      // 고개를 까딱하는 동안은 숨을 멈춘다
      const breath = (0.5 - 0.5 * Math.cos((u / 0.8) * TAU)) * (1 - jerk);
      p.sy = 1 - 0.022 * breath;
      p.sx = 1 + 0.012 * breath;
      p.headY = 0.012 * breath + 0.02 * jerk;
      p.headX = 0.045 * jerk;
      p.headRot = 0.26 * jerk;
      p.tail = -0.05 * breath + 0.12 * jerk;
      p.wattle = 1;
      if (u >= 2.0 && u < 2.17) p.eye = 'blink';
      break;
    }

    case 'walk': {
      const ph = frac(t / walkPeriod(look));
      p.walk = ph;
      p.stride = 1;
      const waddle = 1 - gait;
      // 디딜 때 몸이 내려앉는다(한 바퀴에 두 번)
      p.bodyY = (0.014 + 0.016 * waddle) * Math.cos(ph * 2 * TAU);
      p.rot = 0.075 * waddle * Math.sin(ph * TAU);
      p.pitch = 0.1 * gait;
      // 닭은 머리부터 간다: 머리가 제자리에 버티다가 한 걸음마다 앞으로 튄다
      const s = frac(ph * 2 + 0.2);
      const amp = lerp(0.12, 0.075, gait);
      p.headX = s < 0.72 ? amp * (0.5 - s / 0.72) : amp * (-0.5 + outCubic((s - 0.72) / 0.28));
      p.headY = 0.012 * Math.sin(s * TAU);
      p.headRot = 0.05 * Math.sin(s * TAU);
      p.tail = 0.09 * Math.sin(ph * 2 * TAU + 1.2);
      p.wing = 0.03 * waddle * Math.sin(ph * 2 * TAU);
      break;
    }

    case 'windup': {
      // 덤비기 전의 닭: 가슴을 낮추고 꽁지를 치켜들고, 목깃을 펴고 머리를 뒤로 당긴다
      const k = outBack(t / 0.09);
      const hold = t > 0.06 ? 1 : 0;
      const tremble = hold * Math.sign(Math.sin(((t - 0.06) / 0.16) * TAU) || 1);
      p.crouch = 0.85 * k;
      p.bodyX = -0.07 * k;
      p.pitch = 0.3 * k;
      p.sy = 1 - 0.07 * k;
      p.sx = 1 + 0.07 * k;
      p.headX = -0.2 * k;
      p.headY = 0.02 * k;
      p.headRot = 0.12 * k;
      p.comb = 1 + 0.7 * k;
      p.tail = 0.5 * k;
      p.wing = 0.27 * k;
      p.splay = 0.5 * k;
      p.ruff = clamp01(k);
      p.eye = 'narrow';
      p.alert = clamp01(k);
      p.shake = 0.014 * tremble;
      p.wattle = 1 + 0.15 * k;
      break;
    }

    case 'attack': {
      // 내지르고(0.05) → 찍고(0.13) → 돌아온다(0.36)
      const a = smooth(t / 0.05);
      const b = smooth((t - 0.07) / 0.06);
      const c = smooth((t - 0.17) / 0.19);
      const out = a * (1 - c);
      p.walk = 0.56;
      p.stride = 1.25 * out;
      p.bodyX = lerp(0.21, 0.15, b) * out;
      p.pitch = lerp(0.24, 0.3, b) * out;
      p.sx = 1 + 0.14 * out * (1 - b * 0.5);
      p.sy = 1 - 0.1 * out * (1 - b * 0.5);
      p.headX = lerp(0.2, 0.25, b) * out;
      p.headY = lerp(0.06, 0.2, b) * out;
      p.headRot = lerp(0.3, 0.62, b) * out;
      p.beak = 0.75 * a * (1 - b);
      p.comb = 1 + 0.2 * out;
      p.tail = -0.38 * out;
      p.wing = 0.4 * out;
      p.eye = c < 0.5 ? 'narrow' : 'open';
      break;
    }

    case 'crow': {
      const c = clamp01(charge ?? 0.6);
      const k = outCubic(t / 0.2);
      p.cry = c * k;
      p.pitch = -(0.28 + 0.14 * c) * k;
      p.bodyY = -0.02 * k;
      p.headX = -0.1 * k;
      p.headY = -(0.05 + 0.05 * c) * k;
      p.headRot = -(0.72 + 0.4 * c) * k;
      p.beak = (0.7 + 0.3 * c) * k;
      p.wattle = 1 + (0.45 + 0.75 * c) * k;
      p.puff = (0.45 + 0.55 * c) * k;
      p.comb = 1 + (0.3 + 0.25 * c) * k;
      p.tail = 0.38 * k;
      p.wing = (0.1 + 0.12 * c) * k;
      p.ruff = 0.55 * c * k;
      p.eye = c > 0.75 ? 'wide' : 'open';
      // 온몸이 떤다. 0.07초마다 한 번씩 자리가 바뀐다
      const q = Math.floor(t / 0.07) % 4;
      const amp = (0.006 + 0.016 * c) * k;
      p.shake = amp * [1, -0.6, 0.7, -1][q]!;
      p.sy = 1 + amp * 1.6 * [0.6, -0.4, 1, -0.2][q]!;
      break;
    }

    case 'stun': {
      const w = (t / 0.8) * TAU;
      p.rot = 0.11 * Math.sin(w);
      p.splay = 0.6;
      p.crouch = 0.25;
      p.headY = 0.07;
      p.headX = 0.035 * Math.sin(w + 1.1);
      p.headRot = 0.34 * Math.sin(w * 2 + 0.6) + 0.15;
      p.beak = 0.3;
      p.wing = -0.35;
      p.comb = 0.72;
      p.tail = -0.3;
      p.eye = 'cross';
      break;
    }

    case 'hurt': {
      const hit = 1 - smooth((t - 0.04) / 0.05);
      const back = smooth((t - 0.05) / 0.05) * (1 - smooth((t - 0.14) / 0.14));
      p.sx = 1 + 0.24 * hit - 0.08 * back;
      p.sy = 1 - 0.27 * hit + 0.1 * back;
      p.rot = -0.17 * hit - 0.05 * back;
      p.rootY = -0.04 * back;
      p.headX = -0.09 * hit;
      p.headY = 0.05 * hit;
      p.headRot = -0.25 * hit;
      p.beak = 0.55 * hit + 0.15 * back;
      p.comb = 1 - 0.3 * hit;
      p.wing = 0.35 * hit + 0.15 * back;
      p.tail = 0.3 * hit;
      p.eye = hit > 0.5 ? 'wince' : back > 0.2 ? 'wide' : 'open';
      break;
    }

    case 'spawn': {
      const style = spawnStyleOf(look);
      if (style === 'emerge') {
        // 흙을 뚫고(0.3) → 튀어 오르고(0.15) → 내려앉는다(0.15)
        const up = outCubic(t / 0.28);
        const hop = t > 0.28 && t < 0.44 ? Math.sin(((t - 0.28) / 0.16) * Math.PI) : 0;
        const land = smooth((t - 0.42) / 0.05) * (1 - smooth((t - 0.48) / 0.1));
        p.sink = 1 - up;
        p.dirt = Math.max(1 - smooth((t - 0.2) / 0.22), 0);
        p.rootY = -0.15 * hop;
        p.sy = 1 + 0.12 * hop - 0.13 * land;
        p.sx = 1 - 0.07 * hop + 0.1 * land;
        p.wing = 0.75 * hop + 0.2 * land;
        p.comb = 1 + 0.25 * hop;
        p.tail = 0.3 * hop;
        p.shake = t < 0.28 ? 0.01 * Math.sin(t * 90) : 0;
        p.eye = t < 0.3 ? 'wide' : 'open';
        p.crouch = 0.5 * land;
      } else if (style === 'drop') {
        // 위에서 떨어져(0.3) → 납작해졌다가(0.1) → 선다
        const fall = clamp01(t / 0.3);
        const land = smooth((t - 0.29) / 0.03) * (1 - smooth((t - 0.36) / 0.14));
        const rebound = t > 0.42 && t < 0.56 ? Math.sin(((t - 0.42) / 0.14) * Math.PI) : 0;
        p.drop = 1 - fall * fall;
        p.rootY = -1.5 * p.drop - 0.05 * rebound;
        p.sy = 1 + 0.16 * (1 - fall) * (t < 0.3 ? 1 : 0) - 0.26 * land + 0.05 * rebound;
        p.sx = 1 - 0.1 * (1 - fall) * (t < 0.3 ? 1 : 0) + 0.22 * land - 0.03 * rebound;
        p.dirt = land * 0.6;
        p.tuck = t < 0.34 ? 1 : 1 - smooth((t - 0.34) / 0.08);
        p.eye = t < 0.4 ? 'wide' : 'open';
      } else if (style === 'still') {
        // 제자리에서 한 번 움찔하고 가만히 앉는다
        const k = 1 - smooth(t / 0.4);
        p.shake = 0.008 * k * Math.sin(t * 70);
        p.sy = 1 - 0.03 * k;
        p.sx = 1 + 0.02 * k;
      } else {
        // 넋은 가는 연기에서 피어오른다
        const k = outCubic(t / 0.45);
        p.sx = lerp(0.25, 1, k);
        p.sy = lerp(1.5, 1, k);
        p.rootY = 0.25 * (1 - k);
        p.eye = t < 0.35 ? 'blink' : 'open';
      }
      break;
    }

    case 'fly': {
      const w = (t / 0.32) * TAU;
      p.rootY = -0.34 + 0.035 * Math.sin(w + 0.9);
      p.pitch = 0.16;
      p.wing = 0.55 + 0.62 * Math.cos(w);
      p.tuck = 1;
      p.tail = -0.35 + 0.06 * Math.sin(w);
      p.headX = 0.07;
      p.headY = 0.02;
      p.comb = 0.9;
      break;
    }

    case 'burrow': {
      const dig = smooth(t / 0.34);
      const under = t > 0.3 ? 1 : 0;
      const wig = under * Math.sin(((t - 0.3) / 0.44) * TAU);
      p.sink = 0.78 * dig;
      p.pitch = 0.32 * dig * (1 - dig) * 4 * 0.5;
      p.dirt = under ? 0.25 + 0.15 * wig : 1;
      p.shake = under ? 0.012 * wig : 0.014 * Math.sin(t * 80);
      p.rot = under ? 0.05 * wig : 0;
      p.wing = 0.3 * (1 - dig) * Math.abs(Math.sin(t * 40));
      p.eye = 'narrow';
      p.tail = 0.3 * dig;
      p.comb = 1.1;
      break;
    }
  }
  return p;
}
