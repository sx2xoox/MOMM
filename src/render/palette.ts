/**
 * 이름 있는 색. 화면(CSS)과 캔버스가 같은 값을 쓴다.
 * 색의 뜻은 docs/DESIGN.md 6장을 따른다: 더운 색 = 닭, 찬 색 = 밤손님, 치자색 = 주울 것.
 */
export const P = {
  // 먹과 밤
  ink: '#15110f', // 먹
  inkSoft: '#2a2420', // 묽은 먹
  night: '#0f1524', // 밤 바탕
  nightDeep: '#080b14',
  indigo: '#1d2b4a', // 쪽빛
  indigoLit: '#34507f',
  ash: '#8a8478', // 재
  ashDark: '#57524a',

  // 종이
  paper: '#e9dfc8', // 소색
  paperLit: '#f5eedd',
  paperAged: '#d6c59c', // 누런 종이
  paperShade: '#b9a67d',

  // 닭의 것 (더운 색)
  vermilion: '#e2472b', // 주홍
  cinnabar: '#b3261c', // 주사
  persimmon: '#f08232', // 감색
  dawn: '#ffd27a', // 거짓 새벽의 빛
  dawnHot: '#fff1c4',

  // 밤손님의 것 (찬 색)
  jade: '#5ad6b4', // 옥
  celadon: '#aee9d6', // 청자
  wisp: '#7fe9ff', // 도깨비불
  ice: '#d4ecff',
  moon: '#e9efff',
  violet: '#b9a8ff', // 벼락의 흰 보라
  venom: '#86dc9c', // 독의 연두
  shade: '#7f7ad9', // 그림자

  // 주울 것
  gardenia: '#f2bd3b', // 치자
  gardeniaLit: '#ffe08a',
  ochre: '#c08a3e', // 황토

  // 닭의 몸
  henWhite: '#f3ead8',
  henCream: '#e6d3a8',
  henBrown: '#b5713a',
  henRust: '#a3482a',
  henBlack: '#2a2522',
  henGrey: '#9d978b',
  chick: '#f3d25e',
  comb: '#d93a2b',
  beak: '#e9a23b',
  leg: '#d99a3a',
  bone: '#e8e0cc',
  batter: '#d9a24a', // 튀김옷
  glaze: '#a8321f', // 양념

  white: '#fbf7ee',
  black: '#0b0908',
} as const;

export type PaletteName = keyof typeof P;

/** 기운별 대표색 (밤손님 쪽 연출) */
export const ELEMENT_COLOR = {
  phys: P.celadon,
  fire: P.wisp,
  frost: P.ice,
  shock: P.violet,
  poison: P.venom,
  shadow: P.shade,
  moon: P.moon,
  wind: P.jade,
} as const;

/** 패의 기운별 색 (패 바탕·띠) */
export const SUIT_COLOR = {
  fire: P.wisp,
  frost: P.ice,
  shock: P.violet,
  poison: P.venom,
  shadow: P.shade,
  moon: P.moon,
  wind: P.jade,
  luck: P.gardenia,
} as const;

/** '#rrggbb' → 'rgba(r,g,b,a)' */
export function alpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** 두 색을 섞는다. t = 0 이면 a, 1 이면 b */
export function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const r = Math.round(((x >> 16) & 255) * (1 - t) + ((y >> 16) & 255) * t);
  const g = Math.round(((x >> 8) & 255) * (1 - t) + ((y >> 8) & 255) * t);
  const bl = Math.round((x & 255) * (1 - t) + (y & 255) * t);
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}

/** 그림자 면의 색: 먹 쪽으로 조금 */
export const shadeOf = (c: string, amount = 0.28): string => mix(c, P.ink, amount);
/** 밝은 면의 색: 종이 쪽으로 조금 */
export const lightOf = (c: string, amount = 0.3): string => mix(c, P.paperLit, amount);
