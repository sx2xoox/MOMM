/**
 * 손에 든 연장들이 함께 쓰는 색과 작은 도우미.
 * 좌표 약속: 원점 = 손, +x = 조준 방향, -y 위. 왼쪽을 겨눌 때는 렌더러가 위아래를 뒤집어 준다.
 * 연장은 길이 10~30 으로 작다 — 먹선은 몸보다 가늘게, 부품은 두세 덩어리로만.
 */
import { P } from '../../palette';
import type { G } from '../api';
import type { DrawKit } from '../kit';

export { tube } from '../creatures/_body';

export const TAU = Math.PI * 2;
/** 연장의 먹선 굵기 */
export const HW = 1.45;

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 밤손님의 살림살이 색. 더운 색은 닭의 것이라 나무도 쇠도 식혀서 쓴다 */
export const T = {
  wood: '#8f7b66',
  woodShade: '#6b5a4a',
  woodDark: '#4a3f38',
  bamboo: '#a3aa86',
  bambooShade: '#788062',
  iron: '#808a9a',
  ironLit: '#b4bcc8',
  ironDark: '#474e5b',
  bronze: '#9c9068',
  bronzeLit: '#c6ba8e',
  bronzeShade: '#6f6648',
  patina: '#6fa697',
  patinaShade: '#4c7b70',
  paper: P.paperLit,
  paperShade: P.paperShade,
  cord: '#d2cab6',
  cloth: P.indigoLit,
  clothShade: P.indigo,
  straw: '#b9a873',
  strawShade: '#8d7d52',
  stone: '#8b909a',
  stoneShade: '#5f6470',
  clay: '#3b3a40',
  clayLit: '#5c5b63',
} as const;

/** 반동으로 튀는 양: 쏜 순간 크고 금세 잦아든다 */
export const kick = (recoil: number): number => recoil * recoil;

/** 깜빡이는 불빛의 크기 0.75..1.15. 씨앗마다 다르게 떤다 */
export function flicker(kit: DrawKit, t: number, seed: number): number {
  return 0.95 + 0.14 * kit.noise(t * 9, seed) + 0.06 * kit.noise(t * 23, seed + 7);
}

/** 푸른 불꽃 하나(도깨비불). (x, y) = 밑동, h = 키. 먹 테두리 없이 빛 두 겹 + 흰 심 */
export function coolFlame(g: G, kit: DrawKit, x: number, y: number, h: number, t: number, seed: number, outer: string = P.wisp, inner: string = P.white): void {
  const f = flicker(kit, t, seed);
  const lean = kit.noise(t * 5, seed + 3) * h * 0.16;
  const hh = h * f;
  const w = h * 0.42;
  g.fillStyle = outer;
  g.fill(kit.blob([x, y + w * 0.5, x + w, y - hh * 0.18, x + w * 0.5 + lean * 0.5, y - hh * 0.62, x + lean, y - hh, x - w * 0.55 + lean * 0.5, y - hh * 0.55, x - w, y - hh * 0.15], 0.6));
  g.fillStyle = inner;
  g.fill(kit.blob([x, y + w * 0.25, x + w * 0.5, y - hh * 0.12, x + lean * 0.4, y - hh * 0.55, x - w * 0.5, y - hh * 0.12], 0.6));
}

/** 반짝임 하나: 네 갈래 별 */
export function spark(g: G, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y - r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.quadraticCurveTo(x, y, x, y + r);
  g.quadraticCurveTo(x, y, x - r, y);
  g.quadraticCurveTo(x, y, x, y - r);
  g.fill();
}
