/**
 * 부적의 재료: 종이와 먹, 그리고 닳는 가장자리의 성질(불씨·서리·먹·깃털·금가루·그림자).
 * 색은 전부 palette 의 이름 있는 색에서 섞어 만든다. 닭의 것이므로 더운 쪽으로 기울인다 (DESIGN 6장 색의 뜻):
 *  - 서리는 밤손님의 찬 빛(ice·white)을 쓰지 않는다. 재·닭털 흰빛·종이 흰빛의 서리, 테두리는 짙은 돌판(ashDark)이다.
 *  - 금가루는 주울 것의 치자색(gardenia)을 쓰지 않는다. 황토(ochre)에 새벽빛을 올린 금박, 구김은 닭털 녹빛(henRust)이다.
 * 잃은 자리(ghost)는 남은 획(ink)과 밝기가 GHOST_GAP 넘게 달라야 한다 — 맞은 만큼이 한눈에 읽히게.
 * 먹과 종이는 밝기 차이가 INK_GAP 보다 작으면 먼저 종이를 먹에서 떼어 놓고(밝은 먹 뒤의 종이는 어둡게), 그래도 모자라면 먹을 민다
 * (balance) — 체력이 빈 종이처럼 보이지 않게, 그러면서 먹의 빛깔(감빛·금빛)은 하얗게 바래지 않게.
 */
import type { BossBarSkin } from '@/sim/types';
import { alpha, mix, P } from '../../palette';
import type { Dress } from './dress';

export type EdgeKind = BossBarSkin['edge'];

/** 입자 색 자리 (Particles 가 번호로 찾는다) */
export const C = {
  P1: 0,
  P2: 1,
  P3: 2,
  HOT: 3,
  HOT2: 4,
  WET: 5,
  SEAL: 6,
  PAPER: 7,
  PAPER_EDGE: 8,
  CHAR: 9,
  ASH: 10,
  ASH2: 11,
  FLAME: 12,
  FLAME2: 13,
  /** 붓이 튀긴 먹방울 (젖은 먹보다 조금 더 짙다: 종이에서도 갓 그은 획 위에서도 점으로 보이게) */
  DROP: 14,
} as const;
export const COLOR_SLOTS = 15;

export interface Material {
  edge: EdgeKind;
  /** 종이가 어둡다 (검은 종이에 흰 먹) */
  dark: boolean;
  /** 먹이 종이보다 밝다 */
  inkLight: boolean;
  paper: string;
  ink: string;
  /** 갓 그은 젖은 먹 */
  wet: string;
  /** 젖은 먹이 종이에 번진 가장자리 */
  wetRim: string;
  /** 단계마다 다시 칠하는 짙은 먹 */
  deep: string;
  /** 획이 있던 자리의 얼룩 */
  stain: string;
  /** 잃은 자리 (잠깐 남는 것) */
  ghost: string;
  ghostHi: string;
  ghostLo: string;
  /** 닳는 가장자리 띠 / 뜨거운 속 / 가장 밝은 속 */
  char: string;
  hot: string;
  hot2: string;
  /** 종이 결 (어두운 · 밝은) */
  fibreDark: string;
  fibreLight: string;
  rim: string;
  shadow: string;
  /** 종이 뒷면 (접힌 자리) */
  back: string;
  rule: string;
  /** 인장 */
  seal: string;
  sealCut: string;
  sealBroken: string;
  /** 접힘의 그림자 */
  foldShade: string;
  /** 쓰러질 때 번지는 앞: 그을린 띠 · 앞의 속 · 가장 밝은 심 (불이 아닌 가장자리는 저마다의 빛깔) */
  deathChar: string;
  deathCore: string;
  deathHot: string;
  /** 쓰러질 때의 앞이 빛나는가 (불씨·금박·새벽) */
  deathGlow: boolean;
  /** 앞보다 먼저 종이를 누렇게 그을리는 번짐 (없으면 null: 불이 아닌 가장자리) */
  deathScorch: string | null;
  /** 부서지는 방향: 1 아래로 · -1 위로 · 0 제자리에서 */
  crumbleDir: number;
  /** 부서지는 앞이 방향을 얼마나 따르나 0 (아무 데서나 떨어진다) .. 1 (한 줄로 쓸린다) */
  crumbleBias: number;
  crumbleDur: number;
  hold: number;
  /** 입자 색 (C 의 번호 자리) */
  colors: string[];
}

function lum(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

/** '#rgb' 같은 줄임 꼴이나 이름 색이 와도 섞을 수 있게 '#rrggbb' 로 */
function hex(c: string, fallback: string): string {
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(c)) return `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`.toLowerCase();
  return fallback;
}

export const SEAL_RED = mix(P.cinnabar, P.vermilion, 0.28);

/** 잃은 자리와 남은 획의 밝기 차이가 적어도 이만큼 */
export const GHOST_GAP = 0.12;

/** 먹과 종이의 밝기 차이가 적어도 이만큼 */
export const INK_GAP = 0.42;

/**
 * 종이와 먹을 INK_GAP 만큼 떼어 놓는다. 먼저 종이를 먹에서 먼 쪽으로 민다 (밝은 먹 뒤의 종이는 어둡게: 가마솥의 감빛이
 * 하얗게 바래지 않는다. 짙은 먹 뒤의 종이는 밝게, 다만 종이 빛깔이 남게 35% 까지). 그래도 모자라면 먹을 민다
 */
export function balance(paper0: string, ink0: string): [string, string] {
  const li = lum(ink0);
  let paper = paper0;
  if (Math.abs(li - lum(paper)) >= INK_GAP) return [paper, ink0];
  const inkLight = li > lum(paper0);
  const toward = inkLight ? P.black : P.paperLit;
  const most = inkLight ? 0.8 : 0.35;
  for (let t = 0.05; t <= most + 1e-6 && Math.abs(li - lum(paper)) < INK_GAP; t += 0.05) paper = mix(paper0, toward, t);
  return [paper, inkAgainst(ink0, paper)];
}

/** 이름 쪽지의 글과 종이의 밝기 차이: 가는 글은 굵은 획보다 더 떼어야 읽힌다 */
export const NAME_GAP = 0.55;

/** 먹을 종이에서 gap(기본 INK_GAP) 만큼 떨어지게 (어두운 먹은 더 짙게, 밝은 먹은 더 밝게) */
export function inkAgainst(ink: string, paper: string, gap = INK_GAP): string {
  const lp = lum(paper);
  const light = lum(ink) > lp;
  const toward = light ? P.white : P.ink;
  let out = ink;
  for (let t = 0.05; t <= 0.9 && Math.abs(lum(out) - lp) < gap; t += 0.05) out = mix(ink, toward, t);
  return out;
}

export function lumOf(hexColor: string): number {
  return lum(hexColor);
}

export function materialOf(skin: BossBarSkin, dress?: Dress): Material {
  const [paper, ink] = balance(hex(dress?.paper ?? skin.paper, P.paperAged), hex(dress?.ink ?? skin.ink, P.cinnabar));
  const dark = lum(paper) < 0.4;
  const inkLight = lum(ink) > lum(paper);
  const edge = skin.edge;
  const wet = inkLight ? mix(ink, paper, 0.2) : mix(ink, P.ink, 0.3);
  const wetRim = inkLight ? mix(ink, paper, 0.42) : mix(ink, P.ink, 0.5);
  const deep = inkLight ? P.white : P.ink;
  const fibreDark = dark ? mix(paper, P.black, 0.5) : mix(paper, mix(P.ochre, P.ink, 0.28), 0.5);
  const fibreLight = dark ? mix(paper, P.ash, 0.4) : mix(paper, P.paperLit, 0.75);
  // 검은 종이는 밤 바닥에서 테두리를 잃는다: 가장자리를 잿빛으로 들어 올린다
  const rim = dark ? mix(paper, P.ash, 0.62) : mix(paper, mix(P.ochre, P.ink, 0.15), 0.42);
  const back = dark ? mix(paper, P.ash, 0.12) : mix(paper, P.paperShade, 0.42);

  let ghost: string;
  let ghostHi: string;
  let ghostLo: string;
  let char: string;
  let hot: string;
  let hot2: string;
  let stain: string;
  let p1: string;
  let p2: string;
  let p3: string;
  let crumbleDir = 1;
  let crumbleBias = 0.6;
  let crumbleDur = 0.32;
  let hold = 0.5;
  const scorch = mix(P.ink, P.henRust, 0.32);
  switch (edge) {
    case 'ember':
      ghost = dark ? mix(P.ash, P.ashDark, 0.45) : mix(P.ink, P.henRust, 0.16);
      ghostHi = dark ? P.ash : mix(P.ash, P.ashDark, 0.3);
      ghostLo = P.persimmon;
      char = dark ? mix(P.ash, P.ink, 0.35) : scorch;
      hot = P.persimmon;
      hot2 = P.dawnHot;
      // 밝은 종이의 탄 자국은 옅은 갈색 그을음 (붉은 기가 돌면 남은 체력 한 토막이나 차오를 자리로 읽힌다)
      stain = dark ? mix(paper, P.ash, 0.45) : mix(paper, mix(P.ochre, P.ink, 0.45), 0.24);
      p1 = P.ash;
      p2 = P.ashDark;
      p3 = mix(P.ink, P.ash, 0.35);
      break;
    case 'frost':
      // 얼어붙은 먹: 남은 획(짙은 잿빛)과 한눈에 갈리게 잃은 자리는 희뿌연 서리로 덮인다 (재·닭털 흰빛·종이 흰빛).
      // 짙은 돌판 테두리와 금이 그 둘레를 긋고, 떨어질 때는 희고 모난 얼음 조각으로 아래로 깨져 나간다
      ghost = mix(P.ash, P.henWhite, 0.42);
      ghostHi = mix(P.henWhite, P.paperLit, 0.5);
      ghostLo = mix(P.ashDark, P.ink, 0.55);
      char = mix(P.ashDark, P.ink, 0.45);
      hot = P.henWhite;
      hot2 = P.paperLit;
      stain = mix(paper, P.ashDark, dark ? 0.0 : 0.26);
      p1 = mix(P.ash, P.henWhite, 0.55);
      p2 = mix(P.henWhite, P.paperLit, 0.4);
      p3 = mix(P.ashDark, P.ink, 0.3);
      crumbleDir = 1;
      crumbleBias = 0.3;
      crumbleDur = 0.26;
      hold = 0.46;
      break;
    case 'ink':
      // 잃은 자리는 물에 풀린 옅은 먹 (남은 짙은 획과 밝기가 확 달라야 얼마나 맞았는지 읽힌다).
      // 고인 웅덩이와 흘러내리는 줄기는 짙은 먹 그대로
      ghost = mix(ink, paper, 0.55);
      ghostHi = mix(ink, paper, 0.78);
      ghostLo = inkLight ? mix(ink, paper, 0.1) : mix(ink, P.ink, 0.35);
      char = wetRim;
      hot = wet;
      hot2 = mix(wet, P.ink, 0.4);
      stain = mix(paper, ink, 0.38);
      p1 = ghostLo;
      p2 = wet;
      p3 = mix(ink, P.ink, 0.7);
      crumbleDir = 1;
      crumbleBias = 0.15;
      crumbleDur = 0.4;
      hold = 0.58;
      break;
    case 'feather':
      // 뽑혀 나간 자리는 솜털빛 (남은 획보다 밝다), 그 위로 깃가지와 깃대
      ghost = mix(ink, P.henWhite, 0.28);
      ghostHi = mix(ink, P.henWhite, 0.62);
      ghostLo = mix(ink, P.ink, 0.62);
      char = mix(ink, paper, 0.12);
      hot = mix(ink, P.henWhite, 0.6);
      hot2 = P.henWhite;
      stain = mix(paper, ink, 0.26);
      p1 = ink;
      p2 = mix(ink, P.henWhite, 0.55);
      p3 = mix(ink, P.ink, 0.35);
      crumbleDir = -1;
      crumbleBias = 0.5;
      crumbleDur = 0.34;
      break;
    case 'gold':
      // 두드려 편 금박: 새벽빛이 도는 황토 바탕, 하얗게 바랜 밝은 면(쇠붙이의 반사), 닭털 녹빛(henRust)의 구김. 반짝임은 새벽빛.
      // 치자색(gardenia)은 주울 것의 빛이라 쓰지 않는다
      ghost = mix(P.ochre, P.dawn, 0.18);
      ghostHi = mix(P.ochre, P.paperLit, 0.62);
      ghostLo = mix(P.henRust, P.ink, 0.3);
      char = mix(P.henRust, P.ink, 0.38);
      hot = mix(P.ochre, P.dawn, 0.5);
      hot2 = P.dawnHot;
      stain = mix(paper, P.ochre, 0.3);
      p1 = mix(P.ochre, P.dawn, 0.3);
      p2 = mix(P.henRust, P.ochre, 0.45);
      p3 = P.dawnHot;
      crumbleDir = 1;
      crumbleBias = 0.45;
      crumbleDur = 0.36;
      break;
    case 'shadow':
    default:
      // 검은 종이에서는 잃은 자리가 옅은 재빛이다 (짙은 숯빛이면 검은 종이에 묻혀 크게 맞아도 읽히지 않는다)
      ghost = dark ? mix(P.ash, P.paper, 0.18) : mix(P.ink, ink, 0.18);
      ghostHi = dark ? mix(P.ash, P.paperLit, 0.45) : mix(P.inkSoft, P.ash, 0.35);
      ghostLo = dark ? P.ashDark : P.ink;
      char = dark ? mix(P.ash, P.ink, 0.4) : P.inkSoft;
      hot = dark ? mix(P.ash, P.ink, 0.2) : mix(P.inkSoft, P.ash, 0.2);
      hot2 = dark ? P.ash : P.ashDark;
      stain = dark ? mix(paper, P.ash, 0.3) : mix(paper, P.ink, 0.22);
      // 밝은 종이의 김은 짙은 검은 김(p1)과 흐린 테(p3). 검은 종이의 김은 옅은 잿빛 (검은 종이 위에서 보이게)
      p1 = dark ? mix(P.ash, P.paper, 0.4) : P.inkSoft;
      p2 = dark ? mix(P.ash, P.paper, 0.2) : P.inkSoft;
      p3 = dark ? P.ash : P.ashDark;
      crumbleDir = -1;
      crumbleBias = 0.6;
      crumbleDur = 0.42;
      break;
  }
  // 쓰러질 때의 앞: 불씨는 불, 서리는 얼음, 먹은 젖어 풀리는 먹, 깃은 솜털, 금은 금박, 그림자는 김 (불빛이 없다)
  let deathChar = scorch;
  let deathCore: string = P.persimmon;
  let deathHot: string = P.dawnHot;
  let deathGlow = true;
  let deathScorch: string | null = dark ? null : mix(paper, mix(P.henRust, P.ink, 0.4), 0.42);
  if (edge === 'frost') {
    deathChar = mix(P.ashDark, P.ink, 0.45);
    deathCore = mix(P.henWhite, P.ash, 0.2);
    deathHot = P.paperLit;
    deathGlow = false;
    deathScorch = null;
  } else if (edge === 'ink') {
    deathChar = inkLight ? mix(ink, P.white, 0.3) : mix(ink, P.ink, 0.55);
    deathCore = wet;
    deathHot = wetRim;
    deathGlow = false;
    deathScorch = mix(paper, ink, 0.3);
  } else if (edge === 'feather') {
    deathChar = mix(ink, P.ink, 0.35);
    deathCore = mix(ink, P.henWhite, 0.55);
    deathHot = P.henWhite;
    deathGlow = false;
    deathScorch = null;
  } else if (edge === 'gold') {
    deathChar = mix(P.henRust, P.ink, 0.4);
    deathCore = mix(P.ochre, P.dawn, 0.55);
    deathHot = P.dawnHot;
  } else if (edge === 'shadow') {
    deathChar = dark ? mix(P.ash, P.ink, 0.3) : P.ink;
    deathCore = dark ? P.ash : P.inkSoft;
    deathHot = dark ? mix(P.ash, P.paper, 0.4) : P.ashDark;
    deathGlow = false;
    deathScorch = dark ? null : mix(paper, P.ink, 0.3);
  }
  const colors: string[] = new Array<string>(COLOR_SLOTS);
  colors[C.P1] = p1;
  colors[C.P2] = p2;
  colors[C.P3] = p3;
  colors[C.HOT] = hot;
  colors[C.HOT2] = hot2;
  colors[C.WET] = wet;
  const seal = dress?.seal ?? SEAL_RED;
  colors[C.SEAL] = seal;
  colors[C.PAPER] = paper;
  colors[C.PAPER_EDGE] = rim;
  colors[C.CHAR] = scorch;
  colors[C.ASH] = dark ? mix(paper, P.ash, 0.5) : P.ash;
  colors[C.ASH2] = P.ashDark;
  colors[C.FLAME] = P.persimmon;
  colors[C.FLAME2] = P.dawn;
  colors[C.DROP] = inkLight ? mix(ink, P.white, 0.15) : mix(ink, P.ink, 0.42);

  return {
    edge,
    dark,
    inkLight,
    paper,
    ink,
    wet,
    wetRim,
    deep,
    stain,
    ghost,
    ghostHi,
    ghostLo,
    char,
    hot,
    hot2,
    fibreDark,
    fibreLight,
    rim,
    shadow: alpha(P.black, 0.62),
    back,
    rule: mix(ink, paper, inkLight ? 0.5 : 0.38),
    seal,
    sealCut: dress?.sealCut ?? P.paperLit,
    sealBroken: mix(seal, dark ? P.ash : P.ashDark, 0.5),
    deathChar,
    deathCore,
    deathHot,
    deathGlow,
    deathScorch,
    foldShade: alpha(P.black, dark ? 0.6 : 0.36),
    crumbleDir,
    crumbleBias,
    crumbleDur,
    hold,
    colors,
  };
}
