/** 새총. 나뭇가지 Y 자에 줄 두 가닥. 쏘면 줄이 앞으로 튀었다가 돌아온다. */
import type { HeldRig } from '../api';
import { HW, T, lerp } from './_tool';

const rig: HeldRig = {
  muzzle: 13,
  draw(g, kit, _t, recoil, charge) {
    g.save();
    g.translate(-recoil * 1.2, 0);
    // 줄: 쉬는 동안은 조금 당겨 두고, 쏜 순간 가지 사이를 지나 앞으로 튄다
    const snap = recoil * recoil;
    const px = lerp(-3.2 - charge * 3, 12.5, snap);
    const pebble = recoil < 0.12;
    const band = (ty: number): void => {
      kit.cased(g, [10.4, ty, px, 0], 0.9, T.cord, 0.55);
    };
    band(-5.2);
    // 가지
    kit.group(
      g,
      [
        { path: kit.limb(4.2, 0.2, 1.5, 10.6, 5.3, 1.15), fill: T.woodShade },
        { path: kit.limb(-2.6, 1.3, 1.7, 4.6, 0, 1.55), fill: T.wood },
        { path: kit.limb(4.2, -0.2, 1.5, 10.6, -5.3, 1.15), fill: T.wood },
      ],
      HW,
    );
    band(5.2);
    // 가죽 받침과 조약돌
    kit.group(g, [{ path: kit.ellipse(px, 0, 1.5, 2.2), fill: T.woodDark }], HW * 0.7);
    if (pebble) kit.group(g, [{ path: kit.circle(px + 1.2, 0, 1.7), fill: T.stone, shade: T.stoneShade, shadeDx: 0.5, shadeDy: -0.7 }], HW * 0.7);
    g.restore();
  },
};

export default rig;
