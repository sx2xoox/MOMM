/**
 * 연출들이 같이 쓰는 손버릇. 여기 것은 부를 때마다 새로 만드는 것이 없다
 * (주문서를 하나 두고 값만 바꿔 쓴다 — 한 판에 수천 번 불린다).
 */
import type { Color } from '../look';
import { mix, P } from '../palette';
import { secondTone, type BurstSpec } from '../particles';
import type { FxApi } from './registry';

export type Range = [number, number];

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

const plumes = new Map<Color, readonly Color[]>();

/** 한 마리의 깃 색: 몸빛 둘에 그늘진 깃 하나 (색이 늘면 구워 둘 깃털 판도 는다) */
export function plumage(body: Color): readonly Color[] {
  let t = plumes.get(body);
  if (!t) {
    if (plumes.size > 200) plumes.clear();
    t = [body, body, secondTone(body, 0.36)];
    plumes.set(body, t);
  }
  return t;
}

const fSpeed: Range = [0, 0];
const fSize: Range = [0, 0];
const fUp: Range = [0, 0];
const fZ: Range = [0, 0];
const FEATHERS_ALL: BurstSpec = { speed: fSpeed, size: fSize, up: fUp, z: fZ };
const FEATHERS_DIR: BurstSpec = { speed: fSpeed, size: fSize, up: fUp, z: fZ, angle: 0, spread: 1.7 };

/**
 * 깃털이 터져 나온다. scale = 닭의 크기 배율, force = 세기.
 * dir 을 주면 그쪽으로 쏠린다(맞은 방향으로 날린다).
 */
export function feathers(fx: FxApi, x: number, y: number, n: number, body: Color, scale = 1, force = 1, dir?: number): void {
  const k = Math.sqrt(clamp(scale, 0.4, 6));
  fSpeed[0] = 90 * force;
  fSpeed[1] = 300 * force * k;
  // 닭 몸길이의 절반쯤: 작으면 밤 바닥에서 부스러기로밖에 안 보인다
  fSize[0] = Math.min(28, 14 * k);
  fSize[1] = Math.min(40, 22 * k);
  fUp[0] = 70;
  fUp[1] = 210 * force * k;
  fZ[0] = 5 * k;
  fZ[1] = 20 * k;
  const spec = dir === undefined ? FEATHERS_ALL : FEATHERS_DIR;
  spec.scatter = 6 * k;
  spec.color = plumage(body);
  if (dir !== undefined) spec.angle = dir;
  fx.burst('feather', x, y, n, spec);
}

const pSpeed: Range = [0, 0];
const pSize: Range = [0, 0];
const PUFF: BurstSpec = { speed: pSpeed, size: pSize, life: [0.24, 0.42] };

/** 흙먼지: 밤 바닥에서 튀지 않는 누런 잿빛 */
export const DUST: Color = mix(P.paperShade, P.ashDark, 0.45);

/** 먼지 뭉치 몇 덩이 */
export function puff(fx: FxApi, x: number, y: number, n: number, scale = 1, color: Color = DUST): void {
  const k = Math.sqrt(clamp(scale, 0.3, 8));
  pSpeed[0] = 14 * k;
  pSpeed[1] = 62 * k;
  pSize[0] = 3.6 * k;
  pSize[1] = 6.4 * k;
  PUFF.scatter = 5 * k;
  fx.burst('dust', x, y, n, PUFF, color);
}

const iSpeed: Range = [0, 0];
const iUp: Range = [0, 0];
const INK: BurstSpec = { speed: iSpeed, up: iUp, z: [4, 12] };

/** 먹이 튄다: 바닥 자국 하나와 날아가 떨어지는 먹방울 */
export function splat(fx: FxApi, x: number, y: number, size: number, drops: number, color: Color = P.ink): void {
  fx.decal(x, y, 'ink', { size, color });
  if (drops <= 0) return;
  const k = Math.sqrt(size / 12);
  iSpeed[0] = 50 * k;
  iSpeed[1] = 170 * k;
  iUp[0] = 60;
  iUp[1] = 190 * k;
  fx.burst('ink', x, y, drops, INK, color);
}

const sSpeed: Range = [0, 0];
const SPARKS_ALL: BurstSpec = { speed: sSpeed };
const SPARKS_DIR: BurstSpec = { speed: sSpeed, angle: 0, spread: 1.1 };

/** 불똥. dir 을 주면 그쪽으로 튄다 */
export function sparks(fx: FxApi, x: number, y: number, n: number, color: Color, force = 1, dir?: number, spread = 1.1): void {
  sSpeed[0] = 90 * force;
  sSpeed[1] = 300 * force;
  if (dir === undefined) {
    fx.burst('spark', x, y, n, SPARKS_ALL, color);
  } else {
    SPARKS_DIR.angle = dir;
    SPARKS_DIR.spread = spread;
    fx.burst('spark', x, y, n, SPARKS_DIR, color);
  }
}

const eSpeed: Range = [0, 0];
const eUp: Range = [0, 0];
const EMBERS: BurstSpec = { speed: eSpeed, up: eUp, z: [4, 18] };
const EMBERS_DIR: BurstSpec = { speed: eSpeed, up: eUp, z: [4, 18], angle: 0, spread: 1.2 };

/** 떠오르는 불티. dir 을 주면 그쪽으로 흩날린다(바람·휘두른 쪽) */
export function embers(fx: FxApi, x: number, y: number, n: number, color: Color | readonly Color[], spread = 1, scatter = 8, dir?: number): void {
  eSpeed[0] = 8 * spread;
  eSpeed[1] = 70 * spread;
  eUp[0] = 20;
  eUp[1] = 90;
  let spec = EMBERS;
  if (dir !== undefined) {
    spec = EMBERS_DIR;
    spec.angle = dir;
    // 한쪽으로 날리면 사방으로 퍼질 때보다 멀리 간다
    eSpeed[0] = 30 * spread;
    eSpeed[1] = 110 * spread;
  }
  spec.scatter = scatter;
  spec.color = color;
  fx.burst('ember', x, y, n, spec);
}

/** 이번 프레임 안에서 몇 번째인지 세는 작은 계수기 (프레임마다 0 으로 돌아간다) */
export function frameCounter(): (fx: FxApi) => number {
  let at = -1;
  let n = 0;
  return (fx) => {
    if (fx.time !== at) {
      at = fx.time;
      n = 0;
    }
    return n++;
  };
}

/** 대장이 쓰러질 때 같은 닭의 killBig 이 뒤따른다: 고리와 멈춤이 겹치지 않게 표시해 둔다 */
export interface LeaderMark {
  id: number;
  at: number;
}
export const leaderMark = (): LeaderMark => ({ id: -1, at: -1 });
