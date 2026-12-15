/**
 * 칸 맞춤.
 *
 * 도안은 64칸(±32) 안, 되도록 반지름 26 안에 그린다는 약속이지만 손으로 그리다 보면 조금씩 넘치고 쏠린다.
 * 그래서 도안·변주마다 처음 그릴 때 한 번, 실제로 칠해진 범위를 재서
 *   - 칸을 넘으면 줄이고,
 *   - 한쪽으로 쏠렸으면 가운데로 당기고,
 *   - 눈에 띄게 작으면 조금 키운다.
 * 그림을 고치면 맞춤도 따라 바뀐다(적어 둔 표가 없다). 캔버스가 없는 곳(시험)에서는 재지 않고 그대로 그린다.
 * 도안표에서 `?fit=list` 로 어떤 도안이 얼마나 맞춰지는지 볼 수 있다.
 */
import type { IconG } from './api';
import { kitFor } from './kit';
import type { Motif } from './registry';

export interface Fit {
  /** 배율 */
  s: number;
  dx: number;
  dy: number;
}

export interface Bounds {
  l: number;
  t: number;
  r: number;
  b: number;
}

/** 먹 테두리까지 이 안에 든다(칸 단위). 작은 크기에서 테두리가 굵어질 몫을 남긴다 */
const LIMIT = 30.5;
/** 긴 변이 이보다 짧으면 작아 보인다 */
const SMALL = 46;
/** 가운데에서 이만큼까지는 쏠려도 둔다(땅에 놓인 것은 조금 내려앉아야 자연스럽다) */
const DRIFT = 3;
/** 재는 판: ±48칸을 2px/칸으로 */
const REACH = 48;
const PX = 2;

let board: { g: IconG; n: number } | null | undefined;

function getBoard(): { g: IconG; n: number } | null {
  if (board !== undefined) return board;
  board = null;
  const n = REACH * 2 * PX;
  try {
    let g: IconG | null = null;
    if (typeof document !== 'undefined') {
      const cv = document.createElement('canvas');
      cv.width = n;
      cv.height = n;
      g = cv.getContext('2d', { willReadFrequently: true });
    } else if (typeof OffscreenCanvas !== 'undefined') {
      g = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true });
    }
    if (g) board = { g, n };
  } catch {
    board = null;
  }
  return board;
}

/** 맞춤 없이 그렸을 때 칠해지는 범위(칸 단위). 잴 수 없으면 null */
export function measure(m: Motif, v: number): Bounds | null {
  const bd = getBoard();
  if (!bd) return null;
  const { g, n } = bd;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, n, n);
  g.save();
  g.translate(n / 2, n / 2);
  g.scale(PX, PX);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  let data: Uint8ClampedArray;
  try {
    m.draw(g, v, undefined, kitFor(96));
    data = g.getImageData(0, 0, n, n).data;
  } catch {
    g.restore();
    return null;
  }
  g.restore();
  let x0 = n;
  let y0 = n;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < n; y++) {
    const row = y * n * 4 + 3;
    for (let x = 0; x < n; x++) {
      if (data[row + x * 4]! > 48) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { l: x0 / PX - REACH, t: y0 / PX - REACH, r: (x1 + 1) / PX - REACH, b: (y1 + 1) / PX - REACH };
}

/** 범위를 보고 맞춤을 정한다. 손댈 것이 없으면 null */
export function fitOf(box: Bounds): Fit | null {
  const w = box.r - box.l;
  const h = box.b - box.t;
  const ext = Math.max(w, h);
  let s = 1;
  if (ext > LIMIT * 2) s = (LIMIT * 2) / ext;
  else if (ext < SMALL) s = Math.min(1.25, (SMALL + 4) / ext);
  s = Math.round(s * 100) / 100;
  const pull = (lo: number, hi: number): number => {
    const c = ((lo + hi) / 2) * s;
    let d = Math.abs(c) > DRIFT + 0.5 ? -(c - Math.sign(c) * DRIFT) : 0;
    // 당긴 뒤에도 칸 안에 있게
    if (lo * s + d < -LIMIT) d = -LIMIT - lo * s;
    if (hi * s + d > LIMIT) d = LIMIT - hi * s;
    return Math.round(d * 10) / 10;
  };
  const dx = pull(box.l, box.r);
  const dy = pull(box.t, box.b);
  if (s === 1 && dx === 0 && dy === 0) return null;
  return { s, dx, dy };
}

const fits = new Map<string, Fit | null>();

/** 이 도안·변주를 칸에 맞추는 값. 처음 한 번만 잰다 */
export function fitFor(m: Motif, v: number): Fit | null {
  const key = `${m.name}|${v}`;
  let f = fits.get(key);
  if (f === undefined) {
    const box = measure(m, v);
    f = box ? fitOf(box) : null;
    fits.set(key, f);
  }
  return f;
}
