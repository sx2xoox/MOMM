/**
 * 소품들이 함께 쓰는 색과 도우미.
 *
 * 좌표 약속: 원점 = 발자리(부딪히는 원·네모)의 한가운데. 그림의 밑동은 원점보다 조금 아래까지 내려온다
 * (둥근 것은 반지름의 0.3쯤, 네모난 것은 깊이의 0.35쯤) — 밤손님이 앞에 섰을 때 그림과 사이가 뜨지 않게.
 * `h` 는 원점에서 꼭대기까지, `w` 는 그림의 폭이다. 렌더러가 이 둘로 구운 그림의 크기와 그림자를 잡는다.
 *
 * 읽히는 법: 막는 것(돌·통나무)은 어둡고 묵직하게, 부서지는 것(옹기·짚·알)은 한 톤 밝게 그리고 결을 넣는다.
 * 가만있는 소품은 한 번 구워서 쓰므로 그림은 시간에 따라 변하지 않는다(seed 와 shake 만 본다).
 */
import { P } from '../../palette';
import type { G } from '../api';
import type { DrawKit } from '../kit';

export { tube } from '../creatures/_body';

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const R = {
  // 막는 것
  stone: '#6a7080',
  stoneShade: '#484d5b',
  stoneLit: '#8d94a3',
  moss: '#5c7860',
  wood: '#735f4f',
  woodShade: '#524339',
  woodDark: '#382e2a',
  woodLit: '#97826c',
  iron: '#575d69',
  ironDark: '#363a44',
  ironLit: '#8b93a0',
  // 부서지는 것
  onggi: '#9a6750',
  onggiShade: '#6f4637',
  onggiLit: '#c08c70',
  straw: '#cdb572',
  strawShade: '#9d8751',
  strawLit: '#e6d49a',
  plank: '#ab9474',
  plankShade: '#806c53',
  egg: P.henWhite,
  eggShade: '#cbc0a9',
  // 그 밖
  cord: '#d2cab6',
  paper: P.paperLit,
  birch: '#e3e6e5',
  birchShade: '#aeb5bb',
  birchMark: '#29282b',
  cut: '#c9b996',
  cutShade: '#a08f6d',
} as const;

/** 소품의 먹선 굵기: 키에 따라 */
export const pw = (kit: DrawKit, h: number): number => kit.inkWeight(Math.max(20, Math.min(90, h)));

/** 개체마다 다른 값 0..1. n 으로 여러 값을 뽑는다 */
export const vary = (kit: DrawKit, seed: number, n: number): number => kit.hash2(seed * 31 + 7, n);

/** 맞았을 때의 흔들림: 밑동을 축으로 좌우로 떤다. g.restore() 로 나온다 */
export function begin(g: G, seed: number, shake: number, sturdy = 1): void {
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  if (shake > 0) {
    const s = Math.sin(seed * 12.9 + shake * 38);
    g.translate(s * shake * 2.4 * sturdy, 0);
    g.rotate(s * shake * 0.07 * sturdy);
  }
}

/** 바닥에 붙은 풀 몇 포기나 돌멩이: 밑동이 땅에 묻힌 느낌 */
export function tufts(g: G, kit: DrawKit, seed: number, half: number, y: number, color: string, n = 3): void {
  for (let i = 0; i < n; i++) {
    const x = lerp(-half, half, vary(kit, seed, 40 + i));
    for (let j = -1; j <= 1; j++) {
      kit.stroke(g, [x + j * 1.2, y + 1, x + j * 2.4, y - 3.6 - vary(kit, seed, 50 + i * 3 + j) * 2.4], 1.3, 0.3, { color, smooth: false, seed: seed + i * 5 + j, wobble: 0.2 });
    }
  }
}
