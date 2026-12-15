/** 여우구슬. 손에 닿지 않고 앞에 떠 있다. 옥빛 알 둘레를 그림자 두 줄기가 돈다. 쏘면 나갔다가 돌아온다. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import { TAU, kick } from './_tool';

const rig: HeldRig = {
  muzzle: 13,
  draw(g, kit, t, recoil) {
    const k = kick(recoil);
    g.save();
    const x = 9.4 + k * 7 + Math.sin(t * 1.9) * 0.5;
    const y = Math.sin(t * 2.7) * 1.2;
    const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
    // 손에서 구슬로 이어지는 기운
    kit.dashes(g, [1.4, 0, x * 0.5, y * 0.5 - 1.2, x - 4, y], 0.7, 1.4, 1.5, { color: kit.alpha(P.celadon, 0.55), seed: 2, wobble: 0.1 });
    g.fillStyle = kit.alpha(P.shade, 0.26);
    g.fill(kit.circle(x, y, 6 + pulse * 0.7 + k * 2));
    // 구슬을 도는 그림자 꼬리: 뒤로 돌 때는 구슬에 가린다
    const tail = (phase: number, front: boolean): void => {
      const a = t * 3.2 + phase;
      if (Math.sin(a) > 0 !== front) return;
      const pts: number[] = [];
      for (let j = 0; j <= 5; j++) {
        const b = a - j * 0.3;
        pts.push(x + Math.cos(b) * 5.2, y + Math.sin(b) * 1.9 + Math.cos(b + phase) * 1.4);
      }
      kit.stroke(g, pts, 1.5, 0.2, { color: P.shade, seed: 4, wobble: 0.1 });
    };
    tail(0, false);
    tail(Math.PI, false);
    g.fillStyle = P.ink;
    g.fill(kit.circle(x, y, 4.1));
    g.fillStyle = P.celadon;
    g.fill(kit.circle(x, y, 3.3));
    kit.shade(g, kit.circle(x, y, 3.3), P.jade, 0.9, -1.1);
    g.fillStyle = P.white;
    g.beginPath();
    g.ellipse(x + 1, y - 1.2, 1.15, 0.8, -0.6, 0, TAU);
    g.fill();
    tail(0, true);
    tail(Math.PI, true);
    g.restore();
  },
};

export default rig;
