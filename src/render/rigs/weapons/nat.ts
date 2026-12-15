/** 낫. 나무 자루에 직각으로 박힌 초승달 날. 날 안쪽이 희게 섰다. 던질 때 뒤로 젖혔다 휘두른다. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import { HW, T, kick, lerp } from './_tool';

const rig: HeldRig = {
  muzzle: 17,
  draw(g, kit, _t, recoil) {
    const k = kick(recoil);
    g.save();
    g.rotate(lerp(-0.1, 0.5, k) - recoil * 0.25);
    // 휘두른 자리의 바람
    if (recoil > 0.1) {
      kit.stroke(g, [7, -13, 15, -12, 21, -6, 22, 1], 0.4, 1.6 * recoil, { color: kit.alpha(P.jade, 0.7), seed: 3, wobble: 0.1 });
    }
    const blade = kit.blob([9.2, 0.6, 9.2, -3.4, 11, -7.6, 15, -9.9, 20.4, -8.6, 15.6, -7.3, 12.9, -5, 12.2, -1.4, 12.2, 0.8], 0.42);
    kit.group(
      g,
      [
        { path: kit.limb(-3.4, 0.6, 1.25, 10.6, -0.4, 1.15), fill: T.wood, shade: T.woodShade, shadeDx: 0, shadeDy: -0.9 },
        { path: blade, fill: T.ironLit, shade: T.iron, shadeDx: -0.9, shadeDy: -1.1 },
        { path: kit.poly([8.6, -1.9, 12.6, -2.1, 12.6, 1.1, 8.6, 1.3]), fill: T.ironDark },
      ],
      HW,
    );
    // 선 날
    kit.stroke(g, [12.6, -1.6, 13.3, -4.9, 15.9, -7, 19.6, -8.4], 0.7, 0.3, { color: P.white, seed: 2, wobble: 0.1 });
    g.restore();
  },
};

export default rig;
