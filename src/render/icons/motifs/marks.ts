/** 표식: 화면이 쓰는 기호. 없는 도안 대신 서는 물음표 얼룩도 여기 있다. */
import type { IconG } from '../api';
import type { MotifKit } from '../kit';
import { arrow } from '../parts';
import { motifGroup } from '../registry';

const def = motifGroup('marks');

/** 작은 패 한 장. back = 붉은 뒷면 */
function tile(g: IconG, k: MotifKit, x: number, y: number, rot: number, back: boolean, mark?: string): void {
  const P = k.P;
  k.at(g, x, y, rot, 1, (q) => {
    q.put(g, [q.part(q.box(0, 0, 18, 27, 0, 1.6), back ? P.cinnabar : P.paperLit, 0.8)]);
    if (back) {
      if (q.fine) {
        g.strokeStyle = q.darken(P.cinnabar, 0.35);
        g.lineWidth = 1.2;
        g.stroke(q.box(0, 0, 12, 21));
      }
    } else if (mark) {
      q.flat(g, q.disc(0, -2, 4.6, 3), mark);
    }
  });
}

def('question', '물음표가 뜬 먹 얼룩', ['먹 얼룩', '붉은 도장'], (g, v, tint, k) => {
  const P = k.P;
  if (v === 1) {
    const c = tint ?? P.cinnabar;
    k.put(g, [k.part(k.blob(k.jitter([-19, -20, 0, -21, 19, -20, 21, 0, 19, 20, 0, 21, -19, 20, -21, 0], 1.2, 7), 0.2), c, 0.8)]);
  } else {
    // 번진 먹(재빛) 위에 짙은 먹. 밤 바탕에서도 번진 테가 꼴을 잡아 준다
    k.flat(g, k.blob(k.jitter(k.ring(0, 1, 23.5, 22, 12), 2.6, 5), 0.6), P.ash);
    k.flat(g, k.blob(k.jitter(k.ring(-0.5, 1, 20, 18.5, 12, 0.4), 2.4, 11), 0.6), tint ?? P.inkSoft);
    k.flat(g, k.disc(20, -17, 2.6, 2), P.ash);
    k.flat(g, k.disc(-21, 18, 1.9, 4), P.ash);
  }
  k.stroke(g, [-7.5, -8, -4, -14.5, 4.5, -14, 7.5, -8, 3, -1.5, 0.5, 2.5, 0.6, 6.5], 6, 3.6, { color: P.paperLit, profile: 'press', seed: 3 });
  k.dot(g, 0.8, 14, 3.3, P.paperLit);
});

def('reroll', '자리를 바꾸는 패 두 장', ['두 장', '세 장'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.jade;
  if (v === 1) {
    tile(g, k, -11, 3, -0.42, true);
    tile(g, k, 0, 0, 0, true);
    tile(g, k, 11, 3, 0.42, false, c);
    k.put(g, arrow(k, [-17, -22, -2, -26.5, 13, -22], 4.4, 4.4, 8, c));
    return;
  }
  tile(g, k, -8, -4, -0.2, true);
  tile(g, k, 8, 5, 0.16, false, c);
  k.put(g, [...arrow(k, [3, -23.5, 14, -22.5, 21.5, -13], 4.6, 4.6, 8, c), ...arrow(k, [-3, 24, -14, 23, -21.5, 13.5], 4.6, 4.6, 8, c)]);
});

def('banish', '붓으로 그어 지운 패', ['한 획', '가위표'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.cinnabar;
  k.at(g, 0, 1, 0.07, 1.45, (q) => tile(g, q, 0, 0, 0, false, P.ash));
  const strike = (flip: number): void => {
    const pts = [-23 * flip, 19, -8 * flip, 7, 7 * flip, -6, 23 * flip, -20];
    k.flat(g, k.ribbon(pts, 10.5, 3.2, { profile: 'press', wobble: 0.7, seed: 4 + flip }), c);
    if (k.fine) k.dry(g, [15 * flip, -13, 25 * flip, -23], 5, { color: c, seed: 9 });
  };
  strike(1);
  if (v === 1) strike(-1);
});
