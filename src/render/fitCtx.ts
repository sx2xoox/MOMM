/**
 * 보기 넓히기(camera.fit) 동안 판 그림 층의 캔버스 변환에 fit 을 곱한다.
 *
 * 판 그림 층들은 기기 픽셀 단위로 setTransform 을 바로 건다(구운 그림을 정수 픽셀에 찍으려고). 넓히는 동안에는 그 값을
 * 가상 캔버스(캔버스 / fit)의 것으로 보고, 실제 캔버스에는 fit 만큼 줄여 찍는다. 층의 코드는 넓히기를 몰라도 된다.
 * translate · scale · rotate · save · restore 는 지금 변환에 곱해지므로 그대로 맞는다. 되돌리는 함수를 돌려준다.
 */
type Ctx = CanvasRenderingContext2D;
type SetTransform = (a: number, b: number, c: number, d: number, e: number, f: number) => void;

interface Matrix2D {
  a?: number;
  b?: number;
  c?: number;
  d?: number;
  e?: number;
  f?: number;
  m11?: number;
  m12?: number;
  m21?: number;
  m22?: number;
  m41?: number;
  m42?: number;
}

export function fitTransforms(g: Ctx, k: number): () => void {
  const slot = g as unknown as Record<string, unknown>;
  const hadSet = Object.prototype.hasOwnProperty.call(g, 'setTransform');
  const hadReset = Object.prototype.hasOwnProperty.call(g, 'resetTransform');
  const prevSet = slot.setTransform;
  const prevReset = slot.resetTransform;
  const set = g.setTransform as unknown as SetTransform;
  slot.setTransform = function (this: Ctx, a?: number | Matrix2D, b?: number, c?: number, d?: number, e?: number, f?: number): void {
    if (typeof a === 'number') {
      set.call(this, a * k, (b ?? 0) * k, (c ?? 0) * k, (d ?? 1) * k, (e ?? 0) * k, (f ?? 0) * k);
      return;
    }
    const m = a ?? {};
    set.call(
      this,
      (m.a ?? m.m11 ?? 1) * k,
      (m.b ?? m.m12 ?? 0) * k,
      (m.c ?? m.m21 ?? 0) * k,
      (m.d ?? m.m22 ?? 1) * k,
      (m.e ?? m.m41 ?? 0) * k,
      (m.f ?? m.m42 ?? 0) * k,
    );
  };
  slot.resetTransform = function (this: Ctx): void {
    set.call(this, k, 0, 0, k, 0, 0);
  };
  return () => {
    if (hadSet) slot.setTransform = prevSet;
    else delete slot.setTransform;
    if (hadReset) slot.resetTransform = prevReset;
    else delete slot.resetTransform;
    set.call(g, 1, 0, 0, 1, 0, 0);
  };
}
