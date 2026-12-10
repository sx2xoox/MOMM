/**
 * 부적의 재료: 종이와 먹, 그리고 닳는 가장자리의 성질(불씨·서리·먹·깃털·금가루·그림자).
 * 색은 전부 palette 의 이름 있는 색에서 섞어 만든다. 닭의 것이므로 더운 쪽으로 기울이고,
 * 서리처럼 찬 재료도 잿빛을 섞어 밤손님의 옥빛과 겹치지 않게 한다.
 */
import type { BossBarSkin } from '@/sim/types';
import { alpha, mix, P } from '../../palette';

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
} as const;
export const COLOR_SLOTS = 14;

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
  /** 부서지는 방향: 1 아래로 · -1 위로 · 0 제자리에서 */
  crumbleDir: number;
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

export function materialOf(skin: BossBarSkin): Material {
  const paper = hex(skin.paper, P.paperAged);
  const ink = hex(skin.ink, P.cinnabar);
  const dark = lum(paper) < 0.4;
  const inkLight = lum(ink) > lum(paper);
  const edge = skin.edge;
  const wet = inkLight ? mix(ink, paper, 0.2) : mix(ink, P.ink, 0.3);
  const wetRim = inkLight ? mix(ink, paper, 0.42) : mix(ink, P.ink, 0.5);
  const deep = inkLight ? P.white : P.ink;
  const fibreDark = dark ? mix(paper, P.black, 0.5) : mix(paper, mix(P.ochre, P.ink, 0.28), 0.5);
  const fibreLight = dark ? mix(paper, P.ash, 0.4) : mix(paper, P.paperLit, 0.75);
  const rim = dark ? mix(paper, P.ash, 0.34) : mix(paper, mix(P.ochre, P.ink, 0.15), 0.42);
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
      stain = dark ? mix(paper, P.ash, 0.45) : mix(paper, P.henRust, 0.5);
      p1 = P.ash;
      p2 = P.ashDark;
      p3 = mix(P.ink, P.ash, 0.35);
      break;
    case 'frost':
      ghost = mix(P.ice, P.ashDark, 0.34);
      ghostHi = mix(P.white, P.ice, 0.3);
      ghostLo = mix(P.ice, P.ashDark, 0.7);
      char = mix(P.ice, P.ash, 0.25);
      hot = mix(P.white, P.ice, 0.4);
      hot2 = P.white;
      stain = mix(paper, P.ashDark, dark ? 0.0 : 0.24);
      p1 = mix(P.ice, P.ash, 0.3);
      p2 = mix(P.white, P.ice, 0.25);
      p3 = mix(P.ice, P.ashDark, 0.5);
      crumbleDir = 0;
      crumbleDur = 0.22;
      hold = 0.46;
      break;
    case 'ink':
      ghost = inkLight ? mix(ink, paper, 0.35) : mix(ink, P.ink, 0.55);
      ghostHi = inkLight ? mix(ink, paper, 0.55) : mix(ink, P.ink, 0.25);
      ghostLo = inkLight ? mix(ink, paper, 0.15) : mix(ink, P.ink, 0.75);
      char = wetRim;
      hot = wet;
      hot2 = mix(wet, P.ink, 0.4);
      stain = mix(paper, ink, 0.38);
      p1 = ghost;
      p2 = wet;
      p3 = mix(ink, P.ink, 0.7);
      crumbleDir = 0;
      crumbleDur = 0.4;
      hold = 0.58;
      break;
    case 'feather':
      ghost = mix(ink, P.ink, 0.3);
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
      crumbleDur = 0.34;
      break;
    case 'gold':
      ghost = P.ochre;
      ghostHi = P.gardeniaLit;
      ghostLo = mix(P.ochre, P.ink, 0.38);
      char = mix(P.ochre, P.ink, 0.32);
      hot = P.gardenia;
      hot2 = P.gardeniaLit;
      stain = mix(paper, P.ochre, 0.42);
      p1 = P.gardenia;
      p2 = mix(P.ochre, P.ink, 0.2);
      p3 = P.gardeniaLit;
      crumbleDir = 1;
      crumbleDur = 0.36;
      break;
    case 'shadow':
    default:
      ghost = dark ? mix(P.ash, P.inkSoft, 0.55) : mix(P.ink, ink, 0.18);
      ghostHi = dark ? mix(P.ash, P.ink, 0.25) : mix(P.inkSoft, P.ash, 0.35);
      ghostLo = P.ink;
      char = dark ? mix(P.ash, P.ink, 0.4) : P.inkSoft;
      hot = dark ? mix(P.ash, P.ink, 0.2) : mix(P.inkSoft, P.ash, 0.2);
      hot2 = dark ? P.ash : P.ashDark;
      stain = dark ? mix(paper, P.ash, 0.3) : mix(paper, P.ink, 0.22);
      p1 = dark ? mix(P.ash, P.ink, 0.25) : mix(P.ink, P.ash, 0.18);
      p2 = dark ? mix(P.ash, P.paper, 0.2) : P.inkSoft;
      p3 = dark ? P.ashDark : mix(P.ink, P.ash, 0.4);
      crumbleDir = -1;
      crumbleDur = 0.42;
      break;
  }
  const colors: string[] = new Array<string>(COLOR_SLOTS);
  colors[C.P1] = p1;
  colors[C.P2] = p2;
  colors[C.P3] = p3;
  colors[C.HOT] = hot;
  colors[C.HOT2] = hot2;
  colors[C.WET] = wet;
  colors[C.SEAL] = SEAL_RED;
  colors[C.PAPER] = paper;
  colors[C.PAPER_EDGE] = rim;
  colors[C.CHAR] = scorch;
  colors[C.ASH] = dark ? mix(paper, P.ash, 0.5) : P.ash;
  colors[C.ASH2] = P.ashDark;
  colors[C.FLAME] = P.persimmon;
  colors[C.FLAME2] = P.dawn;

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
    seal: SEAL_RED,
    sealCut: P.paperLit,
    sealBroken: mix(SEAL_RED, P.ashDark, 0.55),
    foldShade: alpha(P.black, dark ? 0.6 : 0.36),
    crumbleDir,
    crumbleDur,
    hold,
    colors,
  };
}
