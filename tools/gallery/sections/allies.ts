/** 아군 13. 가만히 · 움직임 · 공격(recoil) · 왼쪽 보기. 아래 두 줄은 실제 크기(밤 · 종이). */
import { allyRigs } from '@/render/rigs/index';
import { kit } from '@/render/rigs/kit';
import type { AllyRig } from '@/render/rigs/api';
import { ALLIES, lazy, poseAt, pulse } from '../guests';
import { cap, makeStage, shadow, wipe } from '../lib';
import type { GallerySection } from '../lib';

const ZOOM = 2.5;
const HALF = 640;
const CELL_W = 136;
const CELL_H = 150;
const LEFT = 86;
const TOP = 24;
const STRIP = 78;
const COLS = ['가만히', '움직임', '공격', '왼쪽 보기'];

/** 렌더러(drawAlly)와 같은 변환으로 그린다 */
function allyAt(g: CanvasRenderingContext2D, rig: AllyRig, x: number, y: number, t: number, zoom: number, move: number, recoil: number, facing: 1 | -1): void {
  g.save();
  g.translate(x, y);
  g.scale(zoom * facing, zoom);
  rig.draw(g, poseAt(t, { move, recoil, aim: facing > 0 ? 0 : Math.PI, facing }), kit);
  g.restore();
}

export const section: GallerySection = {
  id: 'allies',
  title: '아군',
  hint: '두 배 반으로 키운 모습. 허수아비는 미끼, 장승은 제자리 포탑, 도깨비불과 반딧불 떼는 스스로 빛난다.',
  order: 100,
  mount(host, env) {
    const rows = Math.ceil(ALLIES.length / 2);
    const gridH = TOP + rows * CELL_H;
    const w = HALF * 2;
    const s = makeStage(host, w, gridH + STRIP * 2, env.dpr);
    for (let half = 0; half < 2; half++) COLS.forEach((c, i) => cap(s, c, half * HALF + LEFT + i * CELL_W + CELL_W / 2, 6, 'head center'));
    ALLIES.forEach((a, i) => {
      const rig = allyRigs[a.id];
      const x = (i % 2) * HALF + 8;
      const y = TOP + Math.floor(i / 2) * CELL_H + 14;
      cap(s, a.name, x, y, 'head');
      cap(s, rig ? `키 ${rig.height}` : '리그 없음', x, y + 16, 'dim');
    });
    cap(s, '실제 크기', 10, gridH + 4, 'head');
    cap(s, '실제 크기 · 종이 위', 10, gridH + STRIP + 4, 'ink');

    return lazy(s, (t) => {
      const { g } = s;
      wipe(s, [0, gridH + STRIP, w, STRIP]);
      ALLIES.forEach((a, i) => {
        const rig = allyRigs[a.id];
        if (!rig) return;
        const feet = TOP + (Math.floor(i / 2) + 1) * CELL_H - 20;
        const cx = (col: number): number => (i % 2) * HALF + LEFT + col * CELL_W + CELL_W / 2;
        const rx = Math.max(6, rig.height * 0.3) * ZOOM;
        const tt = t + i * 0.7;
        shadow(g, cx(0), feet, rx);
        allyAt(g, rig, cx(0), feet, tt, ZOOM, 0, 0, 1);
        shadow(g, cx(1), feet, rx);
        allyAt(g, rig, cx(1), feet, tt, ZOOM, 1, 0, 1);
        shadow(g, cx(2), feet, rx);
        allyAt(g, rig, cx(2), feet, tt, ZOOM, 0, pulse(tt, 0.9, 0.2), 1);
        shadow(g, cx(3), feet, rx);
        allyAt(g, rig, cx(3), feet, tt, ZOOM, 0.6, pulse(tt + 0.4, 1.6, 0.2), -1);
      });
      for (let k = 0; k < 2; k++) {
        const y = gridH + STRIP * k + STRIP - 14;
        ALLIES.forEach((a, i) => {
          const rig = allyRigs[a.id];
          if (!rig) return;
          // 아군이 늘어도 한 줄에 들도록 간격을 좁힌다 (실제 크기는 작다: 키 13–46)
          const x0 = 110 + i * Math.min(148, (w - 150) / ALLIES.length);
          const sr = Math.max(5, rig.height * 0.3);
          shadow(g, x0, y, sr, k === 1);
          allyAt(g, rig, x0, y, t + i, 1, 0, pulse(t + i * 0.3, 1.4, 0.2), 1);
          shadow(g, x0 + 50, y, sr, k === 1);
          allyAt(g, rig, x0 + 50, y, t + i + 2, 1, 1, 0, -1);
        });
      }
    });
  },
};
