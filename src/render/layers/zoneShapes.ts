/**
 * 장판 꼴의 기하. 그리는 쪽과 빛 쪽이 같은 약속을 쓴다.
 *
 * 자리 약속 (원점 = zone.x, zone.y / +x = zone.angle 방향):
 *  circle 원점 중심, 반지름 r
 *  ring   원점 중심, r 이 바깥 반지름, 띠는 안쪽으로 width (안쪽 r − width) — src/sim/zones.ts 의 판정과 같다
 *  rect   원점 중심, 각도 방향으로 w, 그 수직으로 h
 *  cone   원점이 꼭짓점, 각도 방향으로 반지름 r, 전체 벌어짐 arc
 *  line   원점에서 각도 방향으로 len 만큼, 너비 width (가운데 정렬). 양 끝은 반지름 width/2 로 둥글다 —
 *         판정이 선분까지의 거리로 셈하기 때문이다. 그린 꼴과 맞는 자리가 어긋나면 안 된다.
 */
import { TAU } from '@/core/math';
import type { ZoneShape } from '@/sim/types';

type PathG = Pick<
  CanvasRenderingContext2D,
  'moveTo' | 'lineTo' | 'arc' | 'rect' | 'closePath' | 'ellipse' | 'quadraticCurveTo'
>;

/**
 * 꼴의 길을 낸다(beginPath 는 부르는 쪽이). k = 차오른 정도 0..1:
 *  circle·cone 은 반지름이, line 은 길이가, ring 은 띠 너비가, rect 는 가운데부터 넓이가 자란다.
 * ring 은 fill('evenodd') 로 채워야 한다.
 */
export function traceZone(g: PathG, shape: ZoneShape, k = 1): void {
  switch (shape.kind) {
    case 'circle':
      g.moveTo(shape.r * k, 0);
      g.arc(0, 0, Math.max(0.01, shape.r * k), 0, TAU);
      break;
    case 'ring': {
      // 띠의 가운데에서 양쪽으로 차오른다
      const mid = shape.r - shape.width / 2;
      const half = (shape.width / 2) * k;
      const ro = Math.max(0.01, mid + half);
      const ri = Math.max(0, mid - half);
      g.moveTo(ro, 0);
      g.arc(0, 0, ro, 0, TAU);
      if (ri > 0.01) {
        g.moveTo(ri, 0);
        g.arc(0, 0, ri, 0, TAU, true);
      }
      break;
    }
    case 'rect':
      // 긴 띠는 짧은 쪽으로만 차오른다: 띠의 가운데가 화면 밖이어도 화면을 가로지르는 자리에서 차는 것이 보인다
      if (longRect(shape)) {
        if (shape.w >= shape.h) g.rect(-shape.w / 2, (-shape.h / 2) * k, shape.w, shape.h * k);
        else g.rect((-shape.w / 2) * k, -shape.h / 2, shape.w * k, shape.h);
      } else g.rect((-shape.w / 2) * k, (-shape.h / 2) * k, shape.w * k, shape.h * k);
      break;
    case 'cone': {
      const r = shape.r * k;
      g.moveTo(0, 0);
      g.arc(0, 0, Math.max(0.01, r), -shape.arc / 2, shape.arc / 2);
      g.closePath();
      break;
    }
    case 'line': {
      const hw = shape.width / 2;
      const len = shape.len * k;
      g.moveTo(0, -hw);
      g.lineTo(len, -hw);
      g.arc(len, 0, hw, -Math.PI / 2, Math.PI / 2);
      g.lineTo(0, hw);
      g.arc(0, 0, hw, Math.PI / 2, Math.PI * 1.5);
      g.closePath();
      break;
    }
  }
}

/** 긴 변이 이 길이를 넘고 짧은 변의 이 배를 넘는 네모는 "띠"다 (차오르는 방향이 다르다) */
export const LONG_RECT_MIN = 500;
export const LONG_RECT_RATIO = 2;

/** 싸움터를 가로지르는 긴 네모인가 */
export function longRect(shape: ZoneShape): boolean {
  if (shape.kind !== 'rect') return false;
  const L = Math.max(shape.w, shape.h);
  return L >= LONG_RECT_MIN && L >= LONG_RECT_RATIO * Math.min(shape.w, shape.h);
}

/** 원점에서 가장 먼 곳까지의 거리 */
export function zoneReach(shape: ZoneShape): number {
  switch (shape.kind) {
    case 'circle':
      return shape.r;
    case 'ring':
      return shape.r;
    case 'rect':
      return Math.hypot(shape.w, shape.h) / 2;
    case 'cone':
      return shape.r;
    case 'line':
      return shape.len + shape.width / 2;
  }
}

/** 꼴의 넓이 중심(원점 기준, 꼴의 좌표계). 무늬를 놓을 때 쓴다 */
export function zoneCenter(shape: ZoneShape): { x: number; y: number } {
  if (shape.kind === 'line') return { x: shape.len / 2, y: 0 };
  if (shape.kind === 'cone') return { x: shape.r * 0.6, y: 0 };
  return { x: 0, y: 0 };
}

/** 꼴 좌표계의 점 (lx, ly) 가 꼴 안인가 */
export function zoneContains(shape: ZoneShape, lx: number, ly: number): boolean {
  switch (shape.kind) {
    case 'circle':
      return lx * lx + ly * ly <= shape.r * shape.r;
    case 'ring': {
      const d = Math.hypot(lx, ly);
      return d <= shape.r && d >= shape.r - shape.width;
    }
    case 'rect':
      return Math.abs(lx) <= shape.w / 2 && Math.abs(ly) <= shape.h / 2;
    case 'cone': {
      const d = Math.hypot(lx, ly);
      if (d > shape.r) return false;
      return Math.abs(Math.atan2(ly, lx)) <= shape.arc / 2;
    }
    case 'line': {
      const cx = lx < 0 ? 0 : lx > shape.len ? shape.len : lx;
      const hw = shape.width / 2;
      return (lx - cx) * (lx - cx) + ly * ly <= hw * hw;
    }
  }
}

/**
 * 테두리를 step 간격으로 끊은 점들. out 에 [x, y, nx, ny, …] 로 담고(바깥 쪽 법선) 고리마다의 점 개수를 돌려준다.
 * ring 만 고리가 둘(바깥, 안)이고 나머지는 하나.
 */
export function zoneOutline(shape: ZoneShape, step: number, out: number[]): number[] {
  out.length = 0;
  const loops: number[] = [];
  const circle = (r: number, sign: number): void => {
    const n = Math.max(10, Math.min(96, Math.round((TAU * r) / step)));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const c = Math.cos(a);
      const s = Math.sin(a);
      out.push(c * r, s * r, c * sign, s * sign);
    }
    loops.push(n);
  };
  const seg = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number): number => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.round(len / step));
    for (let i = 0; i < n; i++) {
      const t = i / n;
      out.push(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, nx, ny);
    }
    return n;
  };
  switch (shape.kind) {
    case 'circle':
      circle(shape.r, 1);
      break;
    case 'ring':
      circle(shape.r, 1);
      if (shape.r - shape.width > 1) circle(shape.r - shape.width, -1);
      break;
    case 'rect': {
      const hw = shape.w / 2;
      const hh = shape.h / 2;
      let n = 0;
      n += seg(-hw, -hh, hw, -hh, 0, -1);
      n += seg(hw, -hh, hw, hh, 1, 0);
      n += seg(hw, hh, -hw, hh, 0, 1);
      n += seg(-hw, hh, -hw, -hh, -1, 0);
      loops.push(n);
      break;
    }
    case 'line': {
      const hh = shape.width / 2;
      const cap = (cx: number, a0: number): number => {
        const m = Math.max(3, Math.round((Math.PI * hh) / step));
        for (let i = 0; i < m; i++) {
          const a = a0 + (Math.PI * i) / m;
          out.push(cx + Math.cos(a) * hh, Math.sin(a) * hh, Math.cos(a), Math.sin(a));
        }
        return m;
      };
      let n = 0;
      n += seg(0, -hh, shape.len, -hh, 0, -1);
      n += cap(shape.len, -Math.PI / 2);
      n += seg(shape.len, hh, 0, hh, 0, 1);
      n += cap(0, Math.PI / 2);
      loops.push(n);
      break;
    }
    case 'cone': {
      const a0 = -shape.arc / 2;
      const a1 = shape.arc / 2;
      let n = 0;
      n += seg(0, 0, Math.cos(a0) * shape.r, Math.sin(a0) * shape.r, Math.sin(a0), -Math.cos(a0));
      const m = Math.max(3, Math.round((shape.arc * shape.r) / step));
      for (let i = 0; i < m; i++) {
        const a = a0 + ((a1 - a0) * i) / m;
        out.push(Math.cos(a) * shape.r, Math.sin(a) * shape.r, Math.cos(a), Math.sin(a));
      }
      n += m;
      n += seg(Math.cos(a1) * shape.r, Math.sin(a1) * shape.r, 0, 0, -Math.sin(a1), Math.cos(a1));
      loops.push(n);
      break;
    }
  }
  return loops;
}
