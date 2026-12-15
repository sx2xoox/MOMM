/**
 * 화면 막대의 셈. 손가락이 닿은 자리에 받침이 생기고(떠 있는 막대), 손가락이 멀리 가면 받침이 따라온다.
 * DOM 을 모른다 — 그리는 쪽(touch-view.ts)이 여기 값을 읽어 옮긴다.
 */
import { radialDeadZone } from './maths';
import type { Vec2 } from './maths';

/** 받침의 가운데가 있을 수 있는 범위(막대 층 기준 px) */
export interface StickBounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 손가락이 움직임 한계의 이 배를 넘으면 받침이 끌려온다 */
export const STICK_FOLLOW = 1.25;

const clampTo = (v: number, lo: number, hi: number): number => (hi < lo ? (lo + hi) / 2 : v < lo ? lo : v > hi ? hi : v);

export class FloatingStick {
  /** 이 막대를 쥔 손가락(pointerId). 없으면 null */
  pointer: number | null = null;
  /** 받침의 가운데 */
  baseX = 0;
  baseY = 0;
  /** 받침 가운데에서 꼭지까지. 길이는 travel 을 넘지 않는다 */
  knobX = 0;
  knobY = 0;
  /** 사각지대를 지나 다시 편 값. 길이 0..1 */
  readonly value: Vec2 = { x: 0, y: 0 };
  /** value 의 길이 */
  mag = 0;

  /**
   * @param travel 꼭지가 받침 가운데에서 갈 수 있는 거리(px)
   * @param dead   사각지대(0..1, travel 에 대한 비율)
   */
  constructor(
    readonly travel: number,
    readonly dead: number,
  ) {}

  get held(): boolean {
    return this.pointer !== null;
  }

  begin(pointer: number, x: number, y: number, bounds: StickBounds): void {
    this.pointer = pointer;
    this.baseX = clampTo(x, bounds.x0, bounds.x1);
    this.baseY = clampTo(y, bounds.y0, bounds.y1);
    // 가장자리에서 받침이 안쪽으로 밀렸으면 처음부터 그만큼 기울어 있다
    this.place(x, y, bounds);
  }

  drag(x: number, y: number, bounds: StickBounds): void {
    if (this.pointer === null) return;
    this.place(x, y, bounds);
  }

  end(): void {
    this.pointer = null;
    this.knobX = 0;
    this.knobY = 0;
    this.value.x = 0;
    this.value.y = 0;
    this.mag = 0;
  }

  private place(x: number, y: number, bounds: StickBounds): void {
    let dx = x - this.baseX;
    let dy = y - this.baseY;
    let len = Math.hypot(dx, dy);
    const reach = this.travel * STICK_FOLLOW;
    if (len > reach) {
      const pull = (len - reach) / len;
      this.baseX = clampTo(this.baseX + dx * pull, bounds.x0, bounds.x1);
      this.baseY = clampTo(this.baseY + dy * pull, bounds.y0, bounds.y1);
      dx = x - this.baseX;
      dy = y - this.baseY;
      len = Math.hypot(dx, dy);
    }
    if (len > this.travel) {
      const k = this.travel / len;
      dx *= k;
      dy *= k;
    }
    this.knobX = dx;
    this.knobY = dy;
    radialDeadZone(dx / this.travel, dy / this.travel, this.dead, this.value);
    this.mag = Math.hypot(this.value.x, this.value.y);
  }
}
