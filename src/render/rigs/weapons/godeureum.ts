/** 고드름. 처마에서 떼어 낸 긴 얼음. 손잡이에 헝겊을 감았다. 끝에서 서리가 반짝인다. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import { HW, T, kick, spark } from './_tool';

const rig: HeldRig = {
  muzzle: 21,
  draw(g, kit, t, recoil) {
    const k = kick(recoil);
    g.save();
    g.translate(k * 2.5 - recoil * 1.5, 0);
    const ice = kit.poly([-2.6, -1.9, 3.6, -2.7, 8.6, -2, 13.6, -1.3, 20.6, 0.2, 13, 1.3, 7.4, 2.3, 2.6, 2.7, -2.8, 1.7]);
    kit.group(g, [{ path: ice, fill: P.ice }], HW);
    kit.clipped(g, ice, () => {
      g.fillStyle = '#9cc4e8';
      g.fill(kit.poly([-3, 0.6, 6, 0.8, 13, 0.3, 21, 0.2, 13, 2, 2, 3.4, -3, 2.4]));
      g.fillStyle = P.white;
      g.fill(kit.poly([0, -1.7, 9, -1.4, 15, -0.7, 9, -0.7, 0, -0.9]));
    });
    // 헝겊
    const wrap = kit.poly([-2.2, -2.5, 2.2, -3, 2.4, 3, -2.2, 2.3]);
    kit.group(g, [{ path: wrap, fill: T.cloth, shade: T.clothShade, shadeDx: 0, shadeDy: -1.6 }], HW);
    kit.cased(g, [-1.6, 2.2, -3.4, 4.4 + Math.sin(t * 3.2) * 0.5], 0.9, T.cloth, 0.4);
    // 서리 반짝임
    const tw = (t * 1.3) % 1;
    spark(g, 17.5, -2.6, 1.8 * Math.sin(tw * Math.PI), P.white);
    spark(g, 11, 3.4, 1.3 * Math.sin(((tw + 0.5) % 1) * Math.PI), P.white);
    g.restore();
  },
};

export default rig;
