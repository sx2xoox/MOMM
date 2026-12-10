/**
 * 리그로 그리는 그림꾼. 닭과 우두머리는 판 안에서와 같은 닭 리그로 그린다.
 * 밤손님의 몸 리그는 게임 쪽이 갖고 있어서, 여기서는 얼굴 도안으로 대신한다(게임이 더 나은 그림꾼을 꽂을 수 있다).
 */
import type { ChickenLook } from '@/render/look';
import { P, alpha } from '@/render/palette';
import { chickenBounds, drawChicken } from '@/render/rigs/chicken';
import { Bosses, Enemies } from '@/sim/registry';
import { icons } from './icons';
import type { SubjectPainter } from './subjects';

/** 칸에서 그림이 차지하는 몫 */
const FILL_W = 0.86;
const FILL_H = 0.8;
/** 발이 놓이는 높이 */
const FLOOR = 0.9;

function paintChicken(g: CanvasRenderingContext2D, look: ChickenLook, w: number, h: number, t: number): void {
  const b = chickenBounds(look, 'idle');
  const k = Math.min((w * FILL_W) / (b.x1 - b.x0), (h * FILL_H) / (b.y1 - b.y0));
  const ox = w / 2 - ((b.x0 + b.x1) / 2) * k;
  const oy = h * FLOOR - b.y1 * k;
  // 발밑에 먹 한 점: 종이 위에 떠 보이지 않게
  g.fillStyle = alpha(P.ink, 0.14);
  g.beginPath();
  g.ellipse(ox, oy, look.size * k * 0.42, look.size * k * 0.09, 0, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.translate(ox, oy);
  g.scale(k, k);
  drawChicken(g, look, { anim: 'idle', t, facing: 1 });
  g.restore();
}

export const rigPainter: SubjectPainter = (g, subject, w, h, t) => {
  if (subject.kind === 'guest') {
    const size = Math.min(w, h) * 0.8;
    icons.value.draw(g, { motif: subject.id }, w / 2, h / 2 + Math.sin(t * 1.6) * size * 0.012, size);
    return;
  }
  const look = subject.kind === 'hen' ? Enemies.find(subject.id)?.look : Bosses.find(subject.id)?.look;
  if (look) paintChicken(g, look, w, h, t);
};
