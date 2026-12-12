/** 말뚝. 팔뚝만 한 통나무를 깎아 세운 것. 앞은 뾰족하고 뒤는 망치질에 뭉개졌다. 새끼줄 세 바퀴. */
import type { HeldRig } from '../api';
import { HW, T, kick } from './_tool';

const CUT = '#d2c9b4';
const CUT_SHADE = '#a59b84';

const rig: HeldRig = {
  muzzle: 20,
  draw(g, kit, t, recoil) {
    const k = kick(recoil);
    g.save();
    g.translate(-k * 3, 0);
    const shaft = kit.poly([-5.6, -2.9, 12.6, -2.6, 12.6, 2.6, -5.6, 2.9]);
    const point = kit.poly([12.4, -2.7, 20.4, 0.2, 12.4, 2.7]);
    const butt = kit.ellipse(-5.6, 0, 1.5, 3.3);
    kit.group(g, [{ path: point, fill: CUT, shade: CUT_SHADE, shadeDx: 0, shadeDy: -1.4 }, { path: shaft, fill: T.woodShade, shade: T.woodDark, shadeDx: 0, shadeDy: -2 }, { path: butt, fill: CUT_SHADE }], HW);
    // 깎은 자국
    kit.stroke(g, [12.6, -0.6, 16.4, 0], 0.6, 0.3, { color: T.woodDark, smooth: false, wobble: 0 });
    // 새끼줄
    kit.clipped(g, shaft, () => {
      g.fillStyle = T.straw;
      g.fill(kit.poly([-0.6, -3.4, 3.6, -3.4, 3.2, 3.4, -1, 3.4]));
      g.strokeStyle = T.strawShade;
      g.lineWidth = 0.6;
      for (const x of [0.6, 1.9]) {
        g.beginPath();
        g.moveTo(x, -3.4);
        g.lineTo(x - 0.4, 3.4);
        g.stroke();
      }
    });
    kit.cased(g, [1.4, 2.6, 0.6 + Math.sin(t * 3) * 0.5, 5.4, 1.6 + Math.sin(t * 3) * 0.8, 7], 0.9, T.straw, 0.4, undefined, true);
    g.restore();
  },
};

export default rig;
