/**
 * 풍선이 설 자리. 가리키는 것을 덮지 않고, 화면 밖으로 나가지 않는다.
 * 위 → 아래 → 오른쪽 → 왼쪽 순으로 들어갈 자리를 찾고, 어디에도 안 들어가면 가장 넓은 쪽에 선다.
 */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type TipSide = 'top' | 'bottom' | 'right' | 'left';

export interface TipPlace {
  x: number;
  y: number;
  side: TipSide;
}

const clamp = (v: number, lo: number, hi: number): number => (hi < lo ? lo : v < lo ? lo : v > hi ? hi : v);

export function placeTip(anchor: Rect, tip: { w: number; h: number }, view: { w: number; h: number }, gap = 8, margin = 8): TipPlace {
  const room: Record<TipSide, number> = {
    top: anchor.y - gap - margin,
    bottom: view.h - (anchor.y + anchor.h) - gap - margin,
    right: view.w - (anchor.x + anchor.w) - gap - margin,
    left: anchor.x - gap - margin,
  };
  const fits = (s: TipSide): boolean => (s === 'top' || s === 'bottom' ? room[s] >= tip.h : room[s] >= tip.w);
  const order: TipSide[] = ['top', 'bottom', 'right', 'left'];
  let side = order.find(fits);
  if (!side) {
    // 어디에도 다 들어가지 않는다: 남는 비율이 가장 큰 쪽
    side = order.reduce((a, b) => {
      const ra = a === 'top' || a === 'bottom' ? room[a] / tip.h : room[a] / tip.w;
      const rb = b === 'top' || b === 'bottom' ? room[b] / tip.h : room[b] / tip.w;
      return rb > ra ? b : a;
    });
  }

  const cx = anchor.x + anchor.w / 2;
  const cy = anchor.y + anchor.h / 2;
  let x: number;
  let y: number;
  if (side === 'top' || side === 'bottom') {
    x = clamp(cx - tip.w / 2, margin, view.w - tip.w - margin);
    y = side === 'top' ? anchor.y - gap - tip.h : anchor.y + anchor.h + gap;
  } else {
    y = clamp(cy - tip.h / 2, margin, view.h - tip.h - margin);
    x = side === 'right' ? anchor.x + anchor.w + gap : anchor.x - gap - tip.w;
  }
  return { x: Math.round(x), y: Math.round(y), side };
}

/** 풍선에 들어가는 글의 한도 (DESIGN 5장) */
export const TIP_MAX_DETAIL = 3;
/**
 * 풍선의 글 폭(em). 한 줄은 34자까지라(DESIGN 4장) 넓은 화면에서 34자 한 줄이 접히지 않는 폭으로 잡는다
 * (한글 한 자 ≈ 0.89em, 띄어쓰기 ≈ 0.24em). 좁은 화면에서는 화면 폭이 먼저 막고, 글은 낱말 사이에서만 접힌다
 */
export const TIP_LINE_EM = 29;
export const TIP_DELAY_MS = 120;

/** 자세한 줄은 세 줄까지만 */
export const clampDetail = (lines: readonly string[] | undefined): string[] => (lines ?? []).filter(Boolean).slice(0, TIP_MAX_DETAIL);
