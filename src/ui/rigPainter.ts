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
/** 밤손님은 키만 안다. 길게 누운 몸(족제비)도 칸에 들도록 폭을 키의 이만큼으로 잡는다 */
const GUEST_ASPECT = 1.5;

/** 발밑에 먹 한 점: 종이 위에 떠 보이지 않게 */
function ground(g: CanvasRenderingContext2D, x: number, y: number, rx: number): void {
  g.fillStyle = alpha(P.ink, 0.14);
  g.beginPath();
  g.ellipse(x, y, rx, rx * 0.22, 0, 0, Math.PI * 2);
  g.fill();
}

function paintChicken(g: CanvasRenderingContext2D, look: ChickenLook, w: number, h: number, t: number): void {
  const b = chickenBounds(look, 'idle');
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

function paintGuest(g: CanvasRenderingContext2D, rig: CreatureRig, w: number, h: number, t: number): void {
  const k = Math.min((w * FILL_W) / (rig.height * GUEST_ASPECT), (h * FILL_H) / rig.height);
  const ox = w / 2;
  const oy = h * FLOOR;
  const pose: CreaturePose = { t, move: 0, aim: 0, facing: 1, dash: 0, hurt: 0, downed: false, recoil: 0 };
  ground(g, ox, oy, rig.height * k * 0.5);
  g.save();
  g.translate(ox, oy);
  g.scale(k, k);
  rig.draw(g, pose, kit);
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
