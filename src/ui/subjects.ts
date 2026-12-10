/**
 * 살아 있는 그림(밤손님·닭·우두머리 미리보기)으로 가는 길.
 * 화면은 "누구를 그릴지"만 알고, 실제 그림은 게임 쪽이 리그로 그려 준다(provideSubjectPainter).
 * 꽂기 전에는 생김새 규격만 보고 먹으로 찍은 그림자를 그린다.
 */
import { signal } from '@preact/signals';
import { Bosses, Enemies } from '@/sim/registry';
import { P, mix, shadeOf } from '@/render/palette';
import type { ChickenLook } from '@/render/look';
import { icons } from './icons';

export type Subject = { kind: 'guest'; id: string } | { kind: 'hen'; id: string } | { kind: 'boss'; id: string };

/**
 * (w, h) 크기의 칸 안에 subject 를 그린다. t = 누적 시간(초). 칸을 지우는 일은 부르는 쪽이 한다.
 * 발이 칸 아래쪽 가운데(w/2, h*0.86)에 오게 그리면 된다.
 */
export type SubjectPainter = (g: CanvasRenderingContext2D, subject: Subject, w: number, h: number, t: number) => void;

function egg(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, tilt: number): void {
  g.beginPath();
  g.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2);
}

/** 생김새 규격만으로 찍는 닭: 달걀꼴 몸, 동그란 머리, 볏, 부리, 꼬리, 다리. 평평한 면과 먹선뿐이다. */
function stampChicken(g: CanvasRenderingContext2D, look: ChickenLook, w: number, h: number, t: number): void {
  const pal = look.palette;
  const body = pal.body;
  const shade = pal.shade ?? shadeOf(body);
  const line = pal.outline ?? P.ink;
  const s = Math.min(w, h) * 0.3;
  const bob = Math.sin(t * 2.2) * s * 0.025;
  const cx = w / 2;
  const foot = h * 0.86;
  const by = foot - s * 0.95 + bob;
  const tall = look.body === 'rooster' || look.body === 'tall' ? 1.12 : look.body === 'fat' ? 0.9 : 1;
  const hx = cx + s * 0.72;
  const hy = by - s * 0.78 * tall;

  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.lineWidth = Math.max(1.5, s * 0.075);
  g.strokeStyle = line;

  // 다리
  if (look.body !== 'ghost' && look.body !== 'head') {
    g.strokeStyle = pal.leg ?? P.leg;
    for (const dx of [-0.18, 0.2]) {
      g.beginPath();
      g.moveTo(cx + s * dx, by + s * 0.55);
      g.lineTo(cx + s * dx, foot);
      g.lineTo(cx + s * (dx + 0.2), foot);
      g.stroke();
    }
    g.strokeStyle = line;
  }

  // 꼬리
  if (look.tail && look.tail !== 'none') {
    g.fillStyle = pal.tail ?? shade;
    g.beginPath();
    g.moveTo(cx - s * 0.75, by - s * 0.1);
    g.quadraticCurveTo(cx - s * 1.55, by - s * 1.25, cx - s * 0.7, by - s * 0.95);
    g.quadraticCurveTo(cx - s * 1.0, by - s * 0.5, cx - s * 0.45, by - s * 0.3);
    g.closePath();
    g.fill();
    g.stroke();
  }

  // 몸: 평평한 면 + 그림자 면 하나
  g.fillStyle = body;
  egg(g, cx, by, s * 0.98, s * 0.74, -0.18);
  g.fill();
  g.save();
  egg(g, cx, by, s * 0.98, s * 0.74, -0.18);
  g.clip();
  g.fillStyle = shade;
  egg(g, cx - s * 0.2, by + s * 0.5, s * 1.05, s * 0.6, -0.1);
  g.fill();
  g.restore();
  egg(g, cx, by, s * 0.98, s * 0.74, -0.18);
  g.stroke();

  // 날개
  g.fillStyle = pal.wing ?? mix(body, shade, 0.6);
  egg(g, cx - s * 0.12, by + s * 0.02, s * 0.5, s * 0.3, 0.25);
  g.fill();
  g.stroke();

  if (look.body !== 'roast') {
    // 볏
    if (look.comb && look.comb !== 'none') {
      g.fillStyle = pal.comb ?? P.comb;
      g.beginPath();
      g.moveTo(hx - s * 0.3, hy - s * 0.22);
      g.lineTo(hx - s * 0.2, hy - s * 0.62);
      g.lineTo(hx - s * 0.02, hy - s * 0.36);
      g.lineTo(hx + s * 0.1, hy - s * 0.68);
      g.lineTo(hx + s * 0.22, hy - s * 0.34);
      g.lineTo(hx + s * 0.36, hy - s * 0.5);
      g.lineTo(hx + s * 0.34, hy - s * 0.12);
      g.closePath();
      g.fill();
      g.stroke();
    }
    // 부리
    g.fillStyle = pal.beak ?? P.beak;
    g.beginPath();
    g.moveTo(hx + s * 0.3, hy - s * 0.1);
    g.lineTo(hx + s * 0.7, hy + s * 0.04);
    g.lineTo(hx + s * 0.3, hy + s * 0.16);
    g.closePath();
    g.fill();
    g.stroke();
    // 머리
    g.fillStyle = body;
    g.beginPath();
    g.arc(hx, hy, s * 0.36, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    // 눈
    g.fillStyle = pal.eye ?? P.ink;
    g.beginPath();
    g.arc(hx + s * 0.1, hy - s * 0.05, s * 0.065, 0, Math.PI * 2);
    g.fill();
    if (look.wattle) {
      g.fillStyle = pal.comb ?? P.comb;
      egg(g, hx + s * 0.2, hy + s * 0.42, s * 0.1, s * 0.17, 0);
      g.fill();
      g.stroke();
    }
  }
  g.restore();
}

const fallbackPainter: SubjectPainter = (g, subject, w, h, t) => {
  if (subject.kind === 'guest') {
    // 밤손님은 같은 이름의 도안(얼굴)이 있다
    const size = Math.min(w, h) * 0.78;
    icons.value.draw(g, { motif: subject.id }, w / 2, h * 0.5 + Math.sin(t * 1.6) * size * 0.012, size);
    return;
  }
  const look = subject.kind === 'hen' ? Enemies.find(subject.id)?.look : Bosses.find(subject.id)?.look;
  if (look) stampChicken(g, look, w, h, t);
};

/** 지금 쓰는 그림꾼 */
export const subjectPainter = signal<SubjectPainter>(fallbackPainter);

/** 게임 쪽이 부른다: 리그로 그리는 진짜 그림꾼을 꽂는다. null 이면 먹 그림자로 돌아간다. */
export function provideSubjectPainter(fn: SubjectPainter | null): void {
  subjectPainter.value = fn ?? fallbackPainter;
}
