/** 거문고. 겨드랑이에 낀 긴 오동 판. 괘가 계단처럼 서 있고 줄 셋이 그 위를 지난다. 튕기면 줄이 보랏빛으로 떤다. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import { HW, T, kick } from './_tool';

const BOARD = '#63524a';
const BOARD_SHADE = '#463a35';

const rig: HeldRig = {
  muzzle: 23,
  draw(g, kit, t, recoil) {
    const k = kick(recoil);
    g.save();
    g.rotate(-0.1 - k * 0.05);
    const board = kit.blob([-9.4, -1.4, -6, -2.9, 8, -2.6, 21.4, -2, 22.6, 0, 21.4, 2, 8, 2.9, -6, 3.2, -9.4, 1.9], 0.3);
    kit.group(g, [{ path: board, fill: BOARD, shade: BOARD_SHADE, shadeDx: 0, shadeDy: -2.2 }], HW);
    // 부들: 꼬리 쪽에 늘어진 굵은 끈
    kit.cased(g, [-8.4, 1.4, -10.4, 4.4 + Math.sin(t * 2.6) * 0.5, -9, 6.4], 1, P.jade, 0.45, undefined, true);
    kit.cased(g, [-7, 2, -7.6, 5.4 + Math.sin(t * 2.6 + 1) * 0.5], 1, T.cloth, 0.45);
    // 괘: 앞으로 갈수록 낮아진다
    g.fillStyle = T.cord;
    for (let i = 0; i < 6; i++) {
      const x = -1 + i * 3.3;
      const h = 3 - i * 0.36;
      g.fillRect(x, -2.7 - h, 0.9, h + 0.4);
    }
    g.fillStyle = T.woodDark;
    g.fillRect(19.4, -3.4, 1, 1.6);
    g.fillRect(-5.6, -4, 1, 1.5);
    // 줄 셋: 튕긴 뒤 떤다
    for (let s = 0; s < 3; s++) {
      const y0 = -3.9 - s * 0.55;
      const amp = recoil * (1.1 - s * 0.25);
      const pts: number[] = [];
      for (let j = 0; j <= 8; j++) {
        const u = j / 8;
        pts.push(-5.2 + u * 25, y0 + u * 1.9 + Math.sin(u * Math.PI) * Math.sin(t * 60 + s * 2) * amp);
      }
      kit.stroke(g, pts, 0.5, 0.5, { color: recoil > 0.15 ? P.violet : T.paper, profile: 'even', wobble: 0 });
    }
    g.restore();
  },
};

export default rig;
