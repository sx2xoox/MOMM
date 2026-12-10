/**
 * 캔버스를 CSS 칸 크기 × 기기 화소 비율에 맞춰 두고 그려 주는 훅.
 * 칸 크기가 바뀌면 다시 그린다. animate 면 보이는 동안 매 프레임 그린다.
 */
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { RefObject } from 'preact';

export type CanvasPaint = (g: CanvasRenderingContext2D, w: number, h: number, t: number) => void;

const MAX_DPR = 2;

/**
 * @param paint   그리는 함수 (g, 폭, 높이, 흐른 시간)
 * @param deps    바뀌면 다시 그릴 값들
 * @param animate 보이는 동안 계속 그린다
 * @param fps     animate 일 때 초당 그릴 횟수의 위쪽 끝(느린 연출은 낮게)
 */
export function useCanvas(paint: CanvasPaint, deps: readonly unknown[], animate = false, fps = 60): RefObject<HTMLCanvasElement | null> {
  const ref = useRef<HTMLCanvasElement>(null);
  const paintRef = useRef(paint);
  paintRef.current = paint;

  // 화면에 나오기 전에 첫 장을 그린다(빈 칸이 한 번 깜박이지 않게)
  useLayoutEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    let w = 0;
    let h = 0;
    let raf = 0;
    let visible = true;
    const t0 = performance.now();

    const draw = (): void => {
      if (w <= 0 || h <= 0) return;
      const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      paintRef.current(g, w, h, (performance.now() - t0) / 1000);
    };
    const fit = (): void => {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      w = r.width;
      h = r.height;
      const pw = Math.max(1, Math.round(w * dpr));
      const ph = Math.max(1, Math.round(h * dpr));
      if (cv.width !== pw || cv.height !== ph) {
        cv.width = pw;
        cv.height = ph;
      }
      draw();
    };
    let lastDraw = 0;
    const loop = (now: number): void => {
      raf = 0;
      if (!visible || document.hidden) return;
      if (now - lastDraw >= 1000 / fps - 2) {
        lastDraw = now;
        draw();
      }
      raf = requestAnimationFrame(loop);
    };
    const wake = (): void => {
      if (animate && !raf && visible && !document.hidden) raf = requestAnimationFrame(loop);
    };

    const ro = new ResizeObserver(fit);
    ro.observe(cv);
    fit();

    let io: IntersectionObserver | null = null;
    if (animate) {
      io = new IntersectionObserver((entries) => {
        visible = entries.some((e) => e.isIntersecting);
        wake();
      });
      io.observe(cv);
      document.addEventListener('visibilitychange', wake);
      wake();
    }
    return () => {
      ro.disconnect();
      io?.disconnect();
      document.removeEventListener('visibilitychange', wake);
      if (raf) cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animate, fps, ...deps]);

  return ref;
}
