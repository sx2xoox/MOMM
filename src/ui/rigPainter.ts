/**
 * 리그로 그리는 그림꾼. 닭과 우두머리는 판 안에서와 같은 닭 리그로 그린다.
 * 밤손님은 몸 리그가 있으면 몸 전체를, 없으면 같은 이름의 얼굴 도안을 그린다.
 */
import type { ChickenLook, CreaturePose } from '@/render/look';
import { P, alpha } from '@/render/palette';
import type { CreatureRig } from '@/render/rigs/api';
import { chickenBounds, drawChicken } from '@/render/rigs/chicken';
import { kit } from '@/render/rigs/kit';
import { Bosses, Characters, Enemies } from '@/sim/registry';
import { icons } from './icons';
import type { SubjectPainter } from './subjects';

/**
 * 밤손님 몸 리그 모음(src/render/rigs/index.ts 의 creatureRigs)은 다른 손이 만든다.
 * 그 파일이 생긴 빌드부터는 고치지 않아도 몸 전체가 보인다.
 */
const castFiles = import.meta.glob<{ creatureRigs?: Record<string, CreatureRig | undefined> }>('/src/render/rigs/index.ts', {
  eager: true,
});
const creatureRigs = Object.values(castFiles)[0]?.creatureRigs ?? {};

/** 칸에서 그림이 차지하는 몫 */
const FILL_W = 0.86;
const FILL_H = 0.8;
/** 발이 놓이는 높이 */
const FLOOR = 0.9;

/** 발밑에 먹 한 점: 종이 위에 떠 보이지 않게 */
function ground(g: CanvasRenderingContext2D, x: number, y: number, rx: number): void {
  g.fillStyle = alpha(P.ink, 0.14);
  g.beginPath();
  g.ellipse(x, y, rx, rx * 0.22, 0, 0, Math.PI * 2);
  g.fill();
}

/**
 * 기운(둘레에 일렁이는 빛)까지 다 넣어 맞추면 몸이 콩알만 해진다.
 * 몸에 맞추되 기운이 숨 쉴 자리를 이만큼만 남긴다 — 나머지는 칸 가장자리에서 잘려도 된다.
 */
const AURA_ROOM = 0.15;

function chickenFit(look: ChickenLook): Bounds {
  const full = chickenBounds(look, 'idle');
  if (!look.aura) return full;
  const bare: ChickenLook = { ...look };
  delete bare.aura;
  const body = chickenBounds(bare, 'idle');
  const mix = (a: number, b: number): number => a + (b - a) * AURA_ROOM;
  return { x0: mix(body.x0, full.x0), y0: mix(body.y0, full.y0), x1: mix(body.x1, full.x1), y1: mix(body.y1, full.y1) };
}

function paintChicken(g: CanvasRenderingContext2D, look: ChickenLook, w: number, h: number, t: number): void {
  const b = chickenFit(look);
  const k = Math.min((w * FILL_W) / (b.x1 - b.x0), (h * FILL_H) / (b.y1 - b.y0));
  const ox = w / 2 - ((b.x0 + b.x1) / 2) * k;
  const oy = h * FLOOR - b.y1 * k;
  ground(g, ox, oy, look.size * k * 0.42);
  g.save();
  g.translate(ox, oy);
  g.scale(k, k);
  drawChicken(g, look, { anim: 'idle', t, facing: 1 });
  g.restore();
}

interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const REST: CreaturePose = { t: 0, move: 0, aim: 0, facing: 1, dash: 0, hurt: 0, downed: false, recoil: 0 };
const guestBounds = new WeakMap<CreatureRig, Bounds>();

/**
 * 밤손님 리그는 키만 알려 준다. 길게 누운 몸도 꼬리까지 칸에 들도록, 한 번 그려 보고 차지하는 자리를 잰다.
 * 돌려주는 값은 리그 좌표(원점 = 발)다.
 */
function measureGuest(rig: CreatureRig): Bounds {
  const hit = guestBounds.get(rig);
  if (hit) return hit;
  let out: Bounds = { x0: -rig.height * 0.75, y0: -rig.height, x1: rig.height * 0.75, y1: 0 };
  // 발 둘레로 가로 ±3키, 위로 3.2키, 아래로 0.8키까지 본다
  const W = 240;
  const H = 160;
  const k = W / (rig.height * 6);
  const ox = W / 2;
  const oy = H * 0.8;
  try {
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true });
    if (g) {
      g.translate(ox, oy);
      g.scale(k, k);
      rig.draw(g, REST, kit);
      const px = g.getImageData(0, 0, W, H).data;
      let minX = W;
      let minY = H;
      let maxX = -1;
      let maxY = -1;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (px[(y * W + x) * 4 + 3]! < 24) continue;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
      if (maxX >= minX && maxY >= minY) out = { x0: (minX - ox) / k, y0: (minY - oy) / k, x1: (maxX + 1 - ox) / k, y1: (maxY + 1 - oy) / k };
    }
  } catch {
    // 잴 수 없으면 키로 어림한 자리를 쓴다
  }
  guestBounds.set(rig, out);
  return out;
}

function paintGuest(g: CanvasRenderingContext2D, rig: CreatureRig, w: number, h: number, t: number): void {
  const b = measureGuest(rig);
  const k = Math.min((w * FILL_W) / (b.x1 - b.x0), (h * FILL_H) / (b.y1 - b.y0));
  const ox = w / 2 - ((b.x0 + b.x1) / 2) * k;
  const oy = h * FLOOR - Math.max(0, b.y1) * k;
  ground(g, w / 2, oy, (b.x1 - b.x0) * k * 0.36);
  g.save();
  g.translate(ox, oy);
  g.scale(k, k);
  rig.draw(g, { ...REST, t }, kit);
  g.restore();
}

export const rigPainter: SubjectPainter = (g, subject, w, h, t) => {
  if (subject.kind === 'guest') {
    const rig = creatureRigs[Characters.find(subject.id)?.rig ?? subject.id];
    if (rig) {
      paintGuest(g, rig, w, h, t);
      return;
    }
    const size = Math.min(w, h) * 0.8;
    icons.value.draw(g, { motif: subject.id }, w / 2, h / 2 + Math.sin(t * 1.6) * size * 0.012, size);
    return;
  }
  const look = subject.kind === 'hen' ? Enemies.find(subject.id)?.look : Bosses.find(subject.id)?.look;
  if (look) paintChicken(g, look, w, h, t);
};
