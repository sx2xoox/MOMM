/**
 * 도안 묶음. 패·연장·재주·살림·업적의 그림이 전부 여기서 나온다.
 *
 *   icons.draw(g, { motif: 'torch', variant: 1, tint: P.jade }, cx, cy, size)
 *
 * 새 도안: `motifs/` 아래 아무 파일에서 defineMotif(이름, 그림) 을 부른다. 목록은 따로 고치지 않는다.
 * 고를 수 있는 이름은 docs/plan/motifs.md 에 있다.
 */
import type { IconSpec } from '../look';
import type { IconApi, IconG } from './api';
import { fitFor, measure } from './fit';
import type { Bounds, Fit } from './fit';
import { kitFor } from './kit';
import { allAliases, allMotifs, findMotif } from './registry';
import type { Motif } from './registry';

export { aliasMotif, defineMotif, motifGroup } from './registry';
export type { Motif, MotifDraw, MotifInfo } from './registry';
export type { MotifKit } from './kit';
export type { Bounds, Fit } from './fit';
export type { IconApi, IconG } from './api';

import.meta.glob('./motifs/*.ts', { eager: true });

/** 없는 이름일 때 대신 그리는 도안 */
export const FALLBACK_MOTIF = 'question';

/** 등록된 도안 이름 전부(가나다 아닌 abc 순). 다른 이름(alias)은 들어 있지 않다 */
export const MOTIFS: readonly string[] = allMotifs().map((m) => m.name);

/** 도안의 설명·변주·묶음. 도안표와 문서가 읽는다 */
export function motifInfo(name: string): Motif | undefined {
  return findMotif(name);
}

/** 다른 이름 → 원래 이름 */
export const MOTIF_ALIASES: ReadonlyArray<readonly [alias: string, target: string]> = allAliases();

function paint(g: IconG, spec: IconSpec, size: number): void {
  g.lineJoin = 'round';
  g.lineCap = 'round';
  let m = findMotif(spec.motif);
  let v = 0;
  let tint = spec.tint;
  if (m) {
    const raw = Math.floor(spec.variant ?? 0);
    v = Number.isFinite(raw) ? ((raw % m.n) + m.n) % m.n : 0;
  } else {
    // 없는 이름: 먹 얼룩 물음표. 변주와 색은 따르지 않는다(엉뚱한 그림으로 보이지 않게)
    m = findMotif(FALLBACK_MOTIF);
    tint = undefined;
    if (!m) return;
  }
  const fit = fitFor(m, v);
  if (fit) {
    g.translate(fit.dx, fit.dy);
    g.scale(fit.s, fit.s);
  }
  m.draw(g, v, tint, kitFor(size, fit?.s ?? 1));
}

/**
 * 도안표가 읽는 값: 맞춤 없이 그린 범위(칸 단위)와 그에 따른 맞춤. 캔버스가 없으면 둘 다 null.
 * 새 도안을 그렸을 때 칸을 넘는지 볼 수 있다.
 */
export function motifFit(name: string, variant = 0): { box: Bounds | null; fit: Fit | null } {
  const m = findMotif(name);
  if (!m) return { box: null, fit: null };
  const v = ((Math.floor(variant) % m.n) + m.n) % m.n;
  return { box: measure(m, v), fit: fitFor(m, v) };
}

export const icons: IconApi = {
  motifs: () => MOTIFS.slice(),
  has: (motif) => findMotif(motif) !== undefined,
  draw(g, spec, cx, cy, size) {
    if (!(size > 0)) return;
    g.save();
    g.translate(cx, cy);
    g.scale(size / 64, size / 64);
    paint(g, spec, size);
    g.restore();
  },
};

// ── 구운 장 ───────────────────────────────────────────────────────
const SPRITE_CAP = 320;
const sprites = new Map<string, HTMLCanvasElement | OffscreenCanvas>();

/**
 * 도안을 한 번 구워 둔 장. 매 프레임 그리는 쪽(싸움 화면 표시)은 이것을 drawImage 로 찍는다.
 * size = 한 변(CSS px), scale = 기기 화소 비율. 돌려준 그림의 화소 크기는 ceil(size × scale) 이다.
 */
export function iconSprite(spec: IconSpec, size: number, scale = 1): CanvasImageSource {
  const px = Math.max(1, Math.ceil(size * scale));
  const key = `${spec.motif}|${spec.variant ?? 0}|${spec.tint ?? ''}|${size}|${px}`;
  const hit = sprites.get(key);
  if (hit) {
    // 방금 쓴 것을 맨 뒤로
    sprites.delete(key);
    sprites.set(key, hit);
    return hit;
  }
  let cv: HTMLCanvasElement | OffscreenCanvas;
  if (typeof OffscreenCanvas !== 'undefined') {
    cv = new OffscreenCanvas(px, px);
  } else {
    cv = document.createElement('canvas');
    cv.width = px;
    cv.height = px;
  }
  const g = cv.getContext('2d') as IconG | null;
  if (g) {
    g.translate(px / 2, px / 2);
    g.scale(px / 64, px / 64);
    paint(g, spec, size);
  }
  if (sprites.size >= SPRITE_CAP) {
    const oldest = sprites.keys().next().value;
    if (oldest !== undefined) sprites.delete(oldest);
  }
  sprites.set(key, cv);
  return cv;
}
