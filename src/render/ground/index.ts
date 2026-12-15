/**
 * 바닥. 이름으로 화가를 찾고(BiomeDef.ground), 싸움터 하나를 타일로 구워 둔다.
 *
 * 새 바닥을 더하려면: 이 폴더에 화가 파일을 하나 쓰고 registerGround('이름', 화가) 를 부른다
 * (또는 아래 GROUNDS 에 한 줄 더한다). 화가는 common.ts 의 도구로 조각(Stamp)을 쌓으면 된다.
 */
import type { Arena } from '@/sim/types';
import type { Camera } from '../camera';
import type { DecalKind, DecalOpts } from '../fx/api';
import { P } from '../palette';
import { paintAlley } from './alley';
import { GROUND_BORDER, type Ambient, type GroundPainter, type GroundPlan, type Rect, type StampList } from './common';
import { decalReach, drawDecal } from './decals';
import { ArenaDress } from './dress';
import { paintGrove } from './grove';
import { paintHatchery } from './hatchery';
import { paintSunroot } from './sunroot';
import { paintYard } from './yard';

export type { Ambient, GroundPainter, GroundPlan, StaticLight } from './common';
export { ArenaDress, BOSS_DRESS, DRESS_MAX_ALPHA, dressOf, type DressPainter } from './dress';

export const GROUNDS: Record<string, GroundPainter> = {
  yard: paintYard,
  alley: paintAlley,
  hatchery: paintHatchery,
  grove: paintGrove,
  sunroot: paintSunroot,
};

export function registerGround(name: string, painter: GroundPainter): void {
  GROUNDS[name] = painter;
}

export const groundNames = (): string[] => Object.keys(GROUNDS);
export const hasGround = (name: string): boolean => name in GROUNDS;

/**
 * 바닥마다 어울리는 분위기 색. BiomeDef.ambient 를 정할 때 여기서 출발하면 된다.
 *  night 어둠의 색(빛 밖이 이 색으로 가라앉는다) · fog 떠다니는 안개와 먼 곳의 색 · light 밤손님 둘레 빛의 색
 */
export const GROUND_AMBIENT: Readonly<Record<string, Ambient>> = {
  yard: { night: '#101a3a', fog: '#5b6d92', light: '#f3f1e6' },
  alley: { night: '#0d1733', fog: '#58688c', light: '#f6efe2' },
  hatchery: { night: '#07202a', fog: '#4a7a80', light: '#e9f3ea' },
  grove: { night: '#12243a', fog: '#8fa3b5', light: '#eef4ff' },
  sunroot: { night: '#27132b', fog: '#8a5a58', light: '#fff0dc' },
};

const CHUNK = 1024;
/** 구운 바닥이 쓰는 픽셀 수의 상한 (≈ 56MB) */
const PIXEL_BUDGET = 14_000_000;
const MAX_BAKE_SCALE = 2;

interface Chunk {
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  /** 타일 왼쪽 위의 픽셀 좌표 (구운 그림 전체 기준) */
  px: number;
  py: number;
  w: number;
  h: number;
}

/** 싸움터 하나의 구운 바닥 */
export class GroundCache {
  private chunks: Chunk[] = [];
  private cols = 0;
  private rows = 0;
  /** 구운 배율 (픽셀 / 월드 단위) */
  private bs = 1;
  /** 구운 범위의 왼쪽 위 (월드) */
  private ox = 0;
  private oy = 0;
  private totalW = 0;
  private totalH = 0;
  private arenaW = 0;
  private arenaH = 0;
  private _plan: GroundPlan | null = null;
  /** 우두머리 싸움터의 차림(ground/dress). 다시 구울 때도 바닥 위에 그대로 찍는다 */
  private dressing: StampList | null = null;
  /** 굽기를 부탁받은 바닥. 굽기는 처음 그릴 때(또는 자국을 찍을 때) 한다: 싸움 첫 장면에 차림이 오면 한 번만 굽게 */
  private want: { name: string; arena: Arena; ambient: Ambient; pixelScale: number } | null = null;
  private stale = false;
  /** 마지막으로 굽는 데 걸린 시간(ms) */
  bakeMs = 0;

  /** 구운 바닥의 계획(빛 · 안개). 아직 굽지 않았으면 지금 굽는다 */
  get plan(): GroundPlan | null {
    this.ensure();
    return this._plan;
  }

  /** 바닥을 새로 굽게 한다(처음 쓸 때 굽는다). pixelScale = 지금 화면의 기기 픽셀 / 월드 단위 */
  build(name: string, arena: Arena, ambient: Ambient, pixelScale: number): void {
    this.want = { name, arena, ambient, pixelScale };
    this.stale = true;
  }

  /** 우두머리 차림이 바닥을 바꾸면 그 화가, 아니면 이름의 화가 */
  private painterFor(name: string): GroundPainter {
    const d = this.dressing;
    if (d instanceof ArenaDress && d.base === name) return d.ground;
    return GROUNDS[name] ?? GROUNDS.yard!;
  }

  private ensure(): void {
    if (this.stale && this.want) this.bake();
  }

  private bake(): void {
    const { name, arena, ambient, pixelScale } = this.want!;
    this.stale = false;
    const t0 = performance.now();
    this.dispose();
    const plan = this.painterFor(name)(arena, ambient);
    this._plan = plan;
    this.arenaW = arena.w;
    this.arenaH = arena.h;
    const W = arena.w + GROUND_BORDER * 2;
    const H = arena.h + GROUND_BORDER * 2;
    this.bs = Math.min(pixelScale, MAX_BAKE_SCALE, Math.sqrt(PIXEL_BUDGET / (W * H)));
    this.ox = -W / 2;
    this.oy = -H / 2;
    this.totalW = Math.ceil(W * this.bs);
    this.totalH = Math.ceil(H * this.bs);
    this.cols = Math.ceil(this.totalW / CHUNK);
    this.rows = Math.ceil(this.totalH / CHUNK);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const px = c * CHUNK;
        const py = r * CHUNK;
        const w = Math.min(CHUNK, this.totalW - px);
        const h = Math.min(CHUNK, this.totalH - py);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const g = canvas.getContext('2d', { alpha: false })!;
        const rect: Rect = {
          x0: this.ox + px / this.bs,
          y0: this.oy + py / this.bs,
          x1: this.ox + (px + w) / this.bs,
          y1: this.oy + (py + h) / this.bs,
        };
        g.fillStyle = plan.outer;
        g.fillRect(0, 0, w, h);
        g.setTransform(this.bs, 0, 0, this.bs, -px - this.ox * this.bs, -py - this.oy * this.bs);
        plan.paint(g, rect);
        const ch: Chunk = { canvas, g, px, py, w, h };
        if (this.dressing) this.paintDress(ch, this.dressing);
        this.chunks.push(ch);
      }
    }
    this.bakeMs = performance.now() - t0;
  }

  /** 보이는 타일만 그린다. g 의 변환은 기기 픽셀 그대로(단위행렬)여야 한다 */
  draw(g: CanvasRenderingContext2D, cam: Camera, canvasW: number, canvasH: number): void {
    this.ensure();
    const plan = this._plan;
    g.fillStyle = plan ? plan.outer : P.nightDeep;
    if (!plan) {
      g.fillRect(0, 0, canvasW, canvasH);
      return;
    }
    const s = cam.scale;
    const k = s / this.bs;
    // 구운 그림의 왼쪽 위가 화면에서 놓이는 자리
    const baseX = Math.round(this.ox * s) + cam.tx;
    const baseY = Math.round(this.oy * s) + cam.ty;
    const exact = Math.abs(k - 1) < 1e-4;
    const endX = baseX + Math.round(this.totalW * k);
    const endY = baseY + Math.round(this.totalH * k);
    // 바닥이 화면을 다 덮지 못하면 바깥 색을 먼저 깐다
    if (baseX > 0 || baseY > 0 || endX < canvasW || endY < canvasH) g.fillRect(0, 0, canvasW, canvasH);
    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[i]!;
      let x0: number;
      let y0: number;
      let x1: number;
      let y1: number;
      if (exact) {
        x0 = baseX + c.px;
        y0 = baseY + c.py;
        x1 = x0 + c.w;
        y1 = y0 + c.h;
      } else {
        x0 = baseX + Math.round(c.px * k);
        y0 = baseY + Math.round(c.py * k);
        x1 = baseX + Math.round((c.px + c.w) * k);
        y1 = baseY + Math.round((c.py + c.h) * k);
      }
      if (x1 <= 0 || y1 <= 0 || x0 >= canvasW || y0 >= canvasH) continue;
      if (exact) g.drawImage(c.canvas, x0, y0);
      else g.drawImage(c.canvas, x0, y0, x1 - x0, y1 - y0);
    }
  }

  /** 자국을 바닥에 찍는다. 싸움터 바닥 안쪽에만 남는다 */
  decal(x: number, y: number, kind: DecalKind, opts?: DecalOpts): void {
    this.ensure();
    if (!this._plan) return;
    const reach = decalReach(kind, opts);
    const hw = this.arenaW / 2;
    const hh = this.arenaH / 2;
    if (x + reach < -hw || x - reach > hw || y + reach < -hh || y - reach > hh) return;
    const bs = this.bs;
    const px0 = (x - reach - this.ox) * bs;
    const px1 = (x + reach - this.ox) * bs;
    const py0 = (y - reach - this.oy) * bs;
    const py1 = (y + reach - this.oy) * bs;
    const c0 = Math.max(0, Math.floor(px0 / CHUNK));
    const c1 = Math.min(this.cols - 1, Math.floor(px1 / CHUNK));
    const r0 = Math.max(0, Math.floor(py0 / CHUNK));
    const r1 = Math.min(this.rows - 1, Math.floor(py1 / CHUNK));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const ch = this.chunks[r * this.cols + c];
        if (!ch) continue;
        const g = ch.g;
        g.save();
        g.beginPath();
        g.rect(-hw, -hh, this.arenaW, this.arenaH);
        g.clip();
        drawDecal(g, x, y, kind, opts);
        g.restore();
      }
    }
  }

  /**
   * 우두머리 싸움터의 차림을 깐다(null 이면 다음 굽기부터 뺀다). 이미 구운 타일 위에 바로 찍고, 다시 구울 때도 찍는다.
   * 차림이 바닥 화가를 바꾸면(ArenaDress.ground) 그 화가로 다시 굽는다(다음에 그릴 때 한 번). 싸움터 안쪽에만 남는다
   */
  dress(list: StampList | null): void {
    const name = this.want?.name ?? '';
    const before = this.want ? this.painterFor(name) : null;
    this.dressing = list;
    if (this.want && this.painterFor(name) !== before) this.stale = true;
    if (!list || this.stale) return;
    for (const ch of this.chunks) this.paintDress(ch, list);
  }

  private paintDress(ch: Chunk, list: StampList): void {
    const hw = this.arenaW / 2;
    const hh = this.arenaH / 2;
    const rect: Rect = {
      x0: this.ox + ch.px / this.bs,
      y0: this.oy + ch.py / this.bs,
      x1: this.ox + (ch.px + ch.w) / this.bs,
      y1: this.oy + (ch.py + ch.h) / this.bs,
    };
    if (rect.x1 < -hw || rect.x0 > hw || rect.y1 < -hh || rect.y0 > hh) return;
    const g = ch.g;
    g.save();
    g.beginPath();
    g.rect(-hw, -hh, this.arenaW, this.arenaH);
    g.clip();
    list.paint(g, rect);
    g.restore();
  }

  /** 구운 바닥의 배율과 타일 수 (진단용) */
  info(): { scale: number; chunks: number; pixels: number } {
    this.ensure();
    return { scale: this.bs, chunks: this.chunks.length, pixels: this.totalW * this.totalH };
  }

  dispose(): void {
    for (const c of this.chunks) {
      c.canvas.width = 0;
      c.canvas.height = 0;
    }
    this.chunks.length = 0;
    this._plan = null;
  }
}
