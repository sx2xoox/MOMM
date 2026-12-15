/**
 * 줍는 것의 작은 도안. 전부 치자색 식구다 — 화면에서 노란 것은 주울 것이라는 약속.
 * 평평한 면 하나, 그림자 면 하나, 먹 테두리. 원점 = 도안의 중심, 단위 = 월드 단위.
 */
import { TAU } from '@/core/math';
import type { PickupKind } from '@/sim/types';
import { P } from '../palette';
import { freeze, makeCanvas, release, type Sprite } from './util';

type G = CanvasRenderingContext2D;

const INK = '#1a1208';
const DEEP = '#8a5f24';

/** 종류와 값에 따른 크기(반지름, 월드 단위) */
export function pickupSize(kind: PickupKind, value: number): number {
  switch (kind) {
    case 'xp':
      return value >= 10 ? 7.5 : value >= 3 ? 5.8 : 4.4;
    case 'coin':
      return 7;
    case 'heal':
      return 10;
    case 'magnet':
      return 10;
    case 'bomb':
      return 10.5;
    case 'chest':
      return 14;
    case 'egg':
      return 11;
    case 'feather':
      return 11;
    default:
      return 6;
  }
}

/** 테두리째 한 번에: 먹 면을 조금 크게 깔고 그 위에 색 면 */
function inked(g: G, lw: number, color: string, path: () => void): void {
  g.lineJoin = 'round';
  g.beginPath();
  path();
  g.strokeStyle = INK;
  g.lineWidth = lw * 2;
  g.stroke();
  g.fillStyle = color;
  g.fill();
}

export function drawPickupIcon(g: G, kind: PickupKind, r: number): void {
  const lw = Math.max(0.9, r * 0.13);
  switch (kind) {
    case 'xp': {
      // 낟알: 비스듬히 누운 알곡
      g.save();
      g.rotate(-0.5);
      inked(g, lw, P.gardenia, () => g.ellipse(0, 0, r, r * 0.62, 0, 0, TAU));
      g.fillStyle = P.ochre;
      g.beginPath();
      g.ellipse(r * 0.16, r * 0.14, r * 0.78, r * 0.42, 0, -0.2, Math.PI * 0.95);
      g.fill();
      g.fillStyle = P.gardeniaLit;
      g.beginPath();
      g.ellipse(-r * 0.3, -r * 0.2, r * 0.3, r * 0.14, 0, 0, TAU);
      g.fill();
      g.restore();
      break;
    }
    case 'coin': {
      // 엽전: 둥근 몸에 네모 구멍
      inked(g, lw, P.gardenia, () => g.arc(0, 0, r, 0, TAU));
      g.fillStyle = P.ochre;
      g.beginPath();
      g.arc(0, 0, r, -0.4, Math.PI * 0.75);
      g.arc(-r * 0.22, -r * 0.2, r * 0.92, Math.PI * 0.72, -0.36, true);
      g.fill();
      g.fillStyle = INK;
      g.fillRect(-r * 0.36, -r * 0.36, r * 0.72, r * 0.72);
      g.strokeStyle = P.gardeniaLit;
      g.lineWidth = Math.max(0.7, r * 0.1);
      g.strokeRect(-r * 0.52, -r * 0.52, r * 1.04, r * 1.04);
      break;
    }
    case 'heal': {
      // 홍시: 납작하게 퍼진 감에 꼭지 넷
      inked(g, lw, '#f0ac36', () => {
        g.moveTo(-r, -r * 0.1);
        g.bezierCurveTo(-r * 1.05, -r * 0.85, r * 1.05, -r * 0.85, r, -r * 0.1);
        g.bezierCurveTo(r * 1.02, r * 0.95, -r * 1.02, r * 0.95, -r, -r * 0.1);
      });
      g.fillStyle = '#c47a26';
      g.beginPath();
      g.moveTo(r * 0.94, -r * 0.2);
      g.bezierCurveTo(r * 0.98, r * 0.9, -r * 0.6, r * 0.9, -r * 0.7, r * 0.5);
      g.bezierCurveTo(r * 0.1, r * 0.66, r * 0.7, r * 0.3, r * 0.94, -r * 0.2);
      g.fill();
      g.fillStyle = P.gardeniaLit;
      g.beginPath();
      g.ellipse(-r * 0.45, -r * 0.22, r * 0.22, r * 0.12, -0.5, 0, TAU);
      g.fill();
      // 꼭지
      g.fillStyle = '#3f4a2a';
      g.strokeStyle = INK;
      g.lineWidth = lw * 0.8;
      g.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = -Math.PI / 2 + (i - 1.5) * 0.74;
        g.moveTo(0, -r * 0.6);
        g.quadraticCurveTo(Math.cos(a - 0.4) * r * 0.5, -r * 0.6 + Math.sin(a - 0.4) * r * 0.22 + r * 0.1, Math.cos(a) * r * 0.62, -r * 0.56 + Math.sin(a) * r * 0.18 + r * 0.16);
        g.quadraticCurveTo(Math.cos(a + 0.4) * r * 0.4, -r * 0.5, 0, -r * 0.6);
      }
      g.stroke();
      g.fill();
      break;
    }
    case 'magnet': {
      // 엿: 꼬인 가락. 낟알을 끌어온다
      g.save();
      g.rotate(-0.62);
      inked(g, lw, P.gardeniaLit, () => g.roundRect(-r * 1.05, -r * 0.34, r * 2.1, r * 0.68, r * 0.3));
      g.save();
      g.beginPath();
      g.roundRect(-r * 1.05, -r * 0.34, r * 2.1, r * 0.68, r * 0.3);
      g.clip();
      g.fillStyle = P.gardenia;
      for (let x = -r * 1.2; x < r * 1.2; x += r * 0.5) {
        g.beginPath();
        g.moveTo(x, r * 0.4);
        g.lineTo(x + r * 0.42, -r * 0.4);
        g.lineTo(x + r * 0.64, -r * 0.4);
        g.lineTo(x + r * 0.22, r * 0.4);
        g.closePath();
        g.fill();
      }
      g.fillStyle = 'rgba(138,95,36,0.5)';
      g.fillRect(-r * 1.1, r * 0.1, r * 2.2, r * 0.3);
      g.restore();
      g.restore();
      break;
    }
    case 'bomb': {
      // 폭죽: 종이 통에 심지
      g.save();
      g.rotate(0.3);
      inked(g, lw, P.gardenia, () => g.roundRect(-r * 0.5, -r * 0.72, r, r * 1.6, r * 0.14));
      g.fillStyle = DEEP;
      g.fillRect(-r * 0.5, -r * 0.38, r, r * 0.22);
      g.fillRect(-r * 0.5, r * 0.34, r, r * 0.22);
      g.fillStyle = 'rgba(138,95,36,0.55)';
      g.fillRect(r * 0.08, -r * 0.72, r * 0.42, r * 1.6);
      g.strokeStyle = INK;
      g.lineWidth = lw * 1.1;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(0, -r * 0.72);
      g.quadraticCurveTo(r * 0.1, -r * 1.05, r * 0.42, -r * 1.02);
      g.stroke();
      g.fillStyle = P.white;
      g.beginPath();
      g.arc(r * 0.46, -r * 1.02, r * 0.17, 0, TAU);
      g.fill();
      g.restore();
      break;
    }
    case 'chest': {
      // 보따리: 묶은 귀 둘
      inked(g, lw, P.gardenia, () => {
        g.moveTo(-r * 0.2, -r * 0.5);
        g.quadraticCurveTo(-r * 0.75, -r * 1.2, -r * 0.92, -r * 0.62);
        g.quadraticCurveTo(-r * 0.6, -r * 0.62, -r * 0.2, -r * 0.5);
        g.moveTo(r * 0.2, -r * 0.5);
        g.quadraticCurveTo(r * 0.75, -r * 1.2, r * 0.92, -r * 0.62);
        g.quadraticCurveTo(r * 0.6, -r * 0.62, r * 0.2, -r * 0.5);
      });
      inked(g, lw, P.gardenia, () => {
        g.moveTo(-r * 0.98, r * 0.55);
        g.bezierCurveTo(-r * 1.2, -r * 0.5, -r * 0.4, -r * 0.62, 0, -r * 0.5);
        g.bezierCurveTo(r * 0.4, -r * 0.62, r * 1.2, -r * 0.5, r * 0.98, r * 0.55);
        g.quadraticCurveTo(0, r * 0.95, -r * 0.98, r * 0.55);
      });
      g.fillStyle = P.ochre;
      g.beginPath();
      g.moveTo(r * 0.98, r * 0.55);
      g.bezierCurveTo(r * 1.16, -r * 0.2, r * 0.7, -r * 0.5, r * 0.3, -r * 0.5);
      g.quadraticCurveTo(r * 0.7, r * 0.1, r * 0.1, r * 0.8);
      g.quadraticCurveTo(r * 0.6, r * 0.78, r * 0.98, r * 0.55);
      g.fill();
      g.strokeStyle = DEEP;
      g.lineWidth = lw;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-r * 0.05, -r * 0.42);
      g.quadraticCurveTo(-r * 0.5, 0, -r * 0.62, r * 0.5);
      g.moveTo(r * 0.02, -r * 0.42);
      g.quadraticCurveTo(-r * 0.08, r * 0.1, -r * 0.12, r * 0.64);
      g.stroke();
      // 매듭
      inked(g, lw * 0.8, P.gardeniaLit, () => g.ellipse(0, -r * 0.5, r * 0.2, r * 0.16, 0, 0, TAU));
      break;
    }
    case 'egg': {
      // 황금알
      inked(g, lw, P.gardeniaLit, () => {
        g.moveTo(0, -r);
        g.bezierCurveTo(r * 0.72, -r, r * 0.86, r * 0.2, r * 0.74, r * 0.5);
        g.bezierCurveTo(r * 0.56, r * 1.02, -r * 0.56, r * 1.02, -r * 0.74, r * 0.5);
        g.bezierCurveTo(-r * 0.86, r * 0.2, -r * 0.72, -r, 0, -r);
      });
      g.fillStyle = P.gardenia;
      g.beginPath();
      g.moveTo(r * 0.5, -r * 0.6);
      g.bezierCurveTo(r * 0.9, r * 0.1, r * 0.76, r * 0.82, 0, r * 0.9);
      g.bezierCurveTo(-r * 0.3, r * 0.9, -r * 0.56, r * 0.76, -r * 0.66, r * 0.6);
      g.bezierCurveTo(r * 0.1, r * 0.74, r * 0.5, r * 0.2, r * 0.5, -r * 0.6);
      g.fill();
      g.fillStyle = P.white;
      g.beginPath();
      g.ellipse(-r * 0.26, -r * 0.42, r * 0.14, r * 0.24, 0.5, 0, TAU);
      g.fill();
      break;
    }
    case 'feather': {
      // 깃털: 치자 물 든 깃 하나
      g.save();
      g.rotate(-0.85);
      inked(g, lw, P.gardenia, () => {
        g.moveTo(-r * 1.05, 0);
        g.quadraticCurveTo(-r * 0.2, -r * 0.78, r * 1.05, -r * 0.08);
        g.quadraticCurveTo(-r * 0.1, r * 0.62, -r * 1.05, 0);
      });
      g.fillStyle = P.ochre;
      g.beginPath();
      g.moveTo(-r * 1.05, 0);
      g.quadraticCurveTo(-r * 0.1, r * 0.62, r * 1.05, -r * 0.08);
      g.lineTo(-r * 1.05, 0);
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = lw * 0.9;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-r * 1.4, r * 0.04);
      g.lineTo(r * 0.9, -r * 0.08);
      // 갈라진 깃
      g.moveTo(r * 0.1, -r * 0.44);
      g.lineTo(r * 0.3, -r * 0.1);
      g.moveTo(-r * 0.3, r * 0.34);
      g.lineTo(-r * 0.1, r * 0.02);
      g.stroke();
      g.restore();
      break;
    }
    default: {
      inked(g, lw, P.gardenia, () => g.arc(0, 0, r, 0, TAU));
    }
  }
}

export interface PickupSprite {
  img: Sprite;
  /** 그림 왼쪽 위에서 중심까지(픽셀) */
  cx: number;
  cy: number;
}

/** 종류·크기별로 한 번 구워 둔 도안 */
export class PickupSprites {
  private map = new Map<string, PickupSprite>();

  get(kind: PickupKind, value: number, pxPerUnit: number): PickupSprite {
    const r = pickupSize(kind, value);
    const key = `${kind}|${r}`;
    let s = this.map.get(key);
    if (s) return s;
    const pad = r * 0.55 + 2;
    const half = Math.ceil((r + pad) * pxPerUnit);
    const img = makeCanvas(half * 2, half * 2);
    const g = img.getContext('2d')!;
    g.setTransform(pxPerUnit, 0, 0, pxPerUnit, half, half);
    drawPickupIcon(g, kind, r);
    s = { img: freeze(img), cx: half, cy: half };
    this.map.set(key, s);
    return s;
  }

  clear(): void {
    for (const s of this.map.values()) release(s.img);
    this.map.clear();
  }
}
