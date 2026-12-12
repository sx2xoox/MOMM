/** 새총. 나뭇가지 Y 자에 줄 두 가닥. 쏘면 줄이 가지 사이를 지나 앞으로 튀었다가 돌아온다. */
import type { HeldRig } from '../api';
import { HW, T, lerp } from './_tool';

const rig: HeldRig = {
  muzzle: 11,
  draw(g, kit, _t, recoil, charge) {
    g.save();
    g.translate(-recoil * 1.2, 0);
    const snap = recoil * recoil;
    const px = lerp(-2.8 - charge * 3, 10.5, snap);
    const band = (ty: number): void => {
      kit.cased(g, [8.6, ty, px, 0], 0.7, T.cord, 0.5);
    };
    band(-4.3);
    kit.group(
      g,
      [
        { path: kit.limb(3.4, 0.2, 1.3, 8.8, 4.4, 1), fill: T.woodShade },
        { path: kit.limb(-2.2, 1.1, 1.45, 3.8, 0, 1.35), fill: T.wood },
        { path: kit.limb(3.4, -0.2, 1.3, 8.8, -4.4, 1), fill: T.wood },
      ],
      HW,
    );
    band(4.3);
    // 가죽 받침과 조약돌
    kit.group(g, [{ path: kit.ellipse(px, 0, 1.2, 1.9), fill: T.woodDark }], HW * 0.7);
    if (recoil < 0.12) kit.group(g, [{ path: kit.circle(px + 1.1, 0, 1.45), fill: T.stone, shade: T.stoneShade, shadeDx: 0.4, shadeDy: -0.6 }], HW * 0.7);
    g.restore();
  },
};

export default rig;
