/**
 * 닭 리그 안에서 돌려 쓰는 것들: 그리는 동안의 문맥(Rc), 색, 장신구가 붙는 자리(Anchors).
 */
import type {
  Anim,
  BeakStyle,
  ChickenBody,
  ChickenExtra,
  ChickenLook,
  CombStyle,
  EyeStyle,
  FeatherPattern,
  TailStyle,
} from '../../look';
import { P } from '../../palette';
import type { G } from '../api';
import { kit } from '../kit';
import type { Pose } from './pose';
import { isBossLook, isCompanionLook } from '@/sim/boss';

export interface Colours {
  body: string;
  shade: string;
  wing: string;
  wingShade: string;
  tail: string;
  tailShade: string;
  comb: string;
  combShade: string;
  beak: string;
  beakShade: string;
  leg: string;
  legFar: string;
  eye: string;
  eyeWhite: string;
  outline: string;
  mark: string;
  /** 입속 */
  mouth: string;
  /** 몸이 어두워서 그림자 대신 밝은 면을 쓰는가 */
  dark: boolean;
}

/** 몸마다 다른 기본 부품 */
interface Defaults {
  comb: CombStyle;
  tail: TailStyle;
  eye: EyeStyle;
  beak: BeakStyle;
  wattle: boolean;
}

const DEFAULTS: Record<ChickenBody, Defaults> = {
  hen: { comb: 'single', tail: 'fan', eye: 'dot', beak: 'short', wattle: true },
  rooster: { comb: 'single', tail: 'sickle', eye: 'angry', beak: 'short', wattle: true },
  chick: { comb: 'none', tail: 'none', eye: 'dot', beak: 'short', wattle: false },
  egg: { comb: 'none', tail: 'none', eye: 'none', beak: 'none', wattle: false },
  roast: { comb: 'none', tail: 'none', eye: 'none', beak: 'none', wattle: false },
  bone: { comb: 'none', tail: 'bone', eye: 'hollow', beak: 'short', wattle: false },
  ghost: { comb: 'single', tail: 'none', eye: 'hollow', beak: 'short', wattle: false },
  feet: { comb: 'none', tail: 'none', eye: 'none', beak: 'none', wattle: false },
  head: { comb: 'single', tail: 'none', eye: 'crazed', beak: 'short', wattle: true },
  fat: { comb: 'rose', tail: 'stub', eye: 'sleepy', beak: 'short', wattle: true },
  tall: { comb: 'single', tail: 'stub', eye: 'angry', beak: 'hook', wattle: false },
  serpent: { comb: 'crown', tail: 'sickle', eye: 'angry', beak: 'hook', wattle: true },
};

export interface Resolved {
  body: ChickenBody;
  size: number;
  comb: CombStyle;
  tail: TailStyle;
  eye: EyeStyle;
  beak: BeakStyle;
  wattle: boolean;
  pattern: FeatherPattern;
  extras: readonly ChickenExtra[];
  gait: number;
}

export function resolveLook(look: ChickenLook): Resolved {
  const d = DEFAULTS[look.body];
  return {
    body: look.body,
    size: look.size,
    comb: look.comb ?? d.comb,
    tail: look.tail ?? d.tail,
    eye: look.eye ?? d.eye,
    beak: look.beak ?? d.beak,
    wattle: look.wattle ?? d.wattle,
    pattern: look.pattern ?? 'solid',
    extras: look.extras ?? [],
    gait: look.gait ?? 0.5,
  };
}

/**
 * 어두운 몸: 그림자 대신 달빛 받는 면(위쪽 띠)을 둔다. 선은 다른 닭처럼 먹으로 긋는다.
 * 예전에는 밝은 잿빛 선을 둘렀는데, 제 크기(1배)에서는 선이 몸보다 넓어 가는 몸('tall')이 잿빛 유령으로 보였다.
 * 실루엣은 먹선 안쪽의 달빛 띠와 볏·부리·다리의 더운 색으로 읽힌다
 */
const DARK_BODY = 0.05;
/** 어두운 몸의 무늬(얼룩·비늘)에 섞는 재의 양: 무늬가 보일 만큼만, 몸이 잿빛이 되지 않을 만큼 */
const DARK_MARK_ASH = 0.3;

/** 우두머리가 맞았을 때 흰빛을 섞는 양의 끝. 쉬지 않고 맞는 몸이라 온몸을 희게 하면 자세 · 덧그림 · 단계 모습이 지워진다 */
export const BOSS_FLASH = 0.3;
/** 곁닭(짝 · 마디 · 곁알 · 뚜껑잡이)이 맞았을 때. 우두머리의 일부라 우두머리와 같은 옅은 흰빛(먹선은 그대로) */
export const COMPANION_FLASH = BOSS_FLASH;
/** 이보다 옅은 번쩍임은 먹선을 희게 하지 않는다: 몸만 밝아지고 테두리는 그대로 */
const OUTLINE_FLASH = 0.6;

/**
 * 맞은 번쩍임(0..1)을 몸에 얼마나 섞을까. 보통 닭은 그대로(흰 실루엣). 우두머리와 곁닭은 옅은 흰빛만.
 * 둘 다 전조(windup)와 울음(crow) 동안은 섞지 않는다: 밤손님이 그 자세를 읽어야 하는 때다(맞은 것은 숫자와 체력 띠가 알린다).
 * 그림 창고는 1 을 돌려받는 닭만 구운 장을 하얗게 덮어 번쩍임 장을 만든다(그 밖의 닭은 리그로 다시 그린다)
 */
export function hitFlash(look: ChickenLook, anim: Anim, flash: number): number {
  if (!(flash > 0)) return 0;
  const boss = isBossLook(look);
  if (!boss && !isCompanionLook(look)) return flash;
  if (anim === 'windup' || anim === 'crow') return 0;
  return flash * (boss ? BOSS_FLASH : COMPANION_FLASH);
}

export function resolveColours(look: ChickenLook, flash: number): Colours {
  const pal = look.palette;
  const tone = flash > 0 ? (c: string): string => kit.mix(c, P.white, flash) : (c: string): string => c;
  const body = pal.body;
  const dark = kit.lum(body) < DARK_BODY;
  const shade = pal.shade ?? (dark ? kit.mix(body, P.ash, 0.3) : kit.darken(body, 0.24));
  const wing = pal.wing ?? (dark ? kit.mix(body, P.ash, 0.16) : kit.mix(body, kit.darken(body, 0.5), 0.3));
  const tail = pal.tail ?? wing;
  const comb = pal.comb ?? P.comb;
  const beak = pal.beak ?? P.beak;
  const leg = pal.leg ?? P.leg;
  const outline = pal.outline ?? P.ink;
  return {
    body: tone(body),
    shade: tone(shade),
    wing: tone(wing),
    wingShade: tone(kit.lum(wing) < DARK_BODY ? kit.mix(wing, P.ash, 0.25) : kit.darken(wing, 0.26)),
    tail: tone(tail),
    tailShade: tone(kit.lum(tail) < DARK_BODY ? kit.mix(tail, P.ash, 0.25) : kit.darken(tail, 0.28)),
    comb: tone(comb),
    combShade: tone(kit.darken(comb, 0.3)),
    beak: tone(beak),
    beakShade: tone(kit.darken(beak, 0.3)),
    leg: tone(leg),
    legFar: tone(kit.darken(leg, 0.38)),
    eye: tone(pal.eye ?? P.ink),
    eyeWhite: tone(P.white),
    outline: flash >= OUTLINE_FLASH ? tone(outline) : outline,
    mark: tone(pal.mark ?? (dark ? kit.mix(body, P.ash, DARK_MARK_ASH) : kit.darken(body, 0.5))),
    mouth: tone('#5a1712'),
    dark,
  };
}

/** 그리는 동안의 문맥. 좌표 단위는 look.size = 1 */
export interface Rc {
  g: G;
  look: ChickenLook;
  r: Resolved;
  pose: Pose;
  col: Colours;
  /** 먹선 굵기(size = 1 기준) */
  w: number;
  /** 생김새에서 나온 씨앗: 같은 닭은 늘 같은 떨림 */
  seed: number;
  /** 피격 번쩍임 0..1. 색을 직접 고르는 곳에서 tone() 으로 쓴다 */
  flash: number;
  tone(c: string): string;
}

export interface HeadGeo {
  x: number;
  y: number;
  r: number;
  /** 부리 방향(0 = 오른쪽, 양수 = 아래로) */
  rot: number;
}

/** 장신구가 붙는 자리 */
export interface Anchors {
  /** 머리. 머리 없는 몸은 머리가 있었을 자리(목 그루터기, 정강이 끝) */
  head: HeadGeo;
  /** 얼굴이 있는가(눈가리개·탈·부적이 붙을 수 있는가) */
  face: boolean;
  /** 목 가운데. ang = 머리 쪽 방향, w = 목 굵기 */
  neck: { x: number; y: number; ang: number; w: number };
  /** 가슴 앞 */
  chest: { x: number; y: number };
  /** 등 위. ang = 등이 바라보는 쪽(보통 위·뒤) */
  back: { x: number; y: number; ang: number };
  /** 몸통 중심과 반지름, 기울기 */
  body: { x: number; y: number; rx: number; ry: number; rot: number };
  /** 날개 뿌리 */
  wing: { x: number; y: number; ang: number; len: number };
  /** 꽁지 */
  rump: { x: number; y: number; ang: number };
  /** 발목(가까운 쪽, 먼 쪽). 다리가 없으면 빈 배열 */
  ankles: { x: number; y: number; fx: number; fy: number }[];
  /** 맨 꼭대기(초, 후광) */
  top: { x: number; y: number };
}

export type ExtraLayer = 'back' | 'body' | 'head' | 'front';
export type ExtraPainter = (layer: ExtraLayer, a: Anchors) => void;

// ── 작은 도우미 ───────────────────────────────────────────────────
export const TAU = Math.PI * 2;
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** 머리 좌표(r = 1, x 앞, y 아래) → 그림 좌표 */
export function headPts(h: HeadGeo, local: readonly number[]): number[] {
  return kit.place(local, h.x, h.y, h.rot, h.r, h.r);
}

export function headPt(h: HeadGeo, lx: number, ly: number): [number, number] {
  const c = Math.cos(h.rot);
  const s = Math.sin(h.rot);
  return [h.x + (lx * c - ly * s) * h.r, h.y + (lx * s + ly * c) * h.r];
}

/** 장신구 크기 배율: amount 0..1 → 0.75..1.25 */
export const amountScale = (e: ChickenExtra): number => 0.75 + 0.5 * clamp01(e.amount ?? 0.5);
