/** 먹물통. 손바닥만 한 검은 통과 큰 붓. 붓끝에서 먹물이 방울져 떨어지고, 뿌릴 때 붓이 앞으로 휙 젖혀진다. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import { HW, T, kick, lerp } from './_tool';

const INK = '#1b1a22';

const rig: HeldRig = {
  muzzle: 15,
  draw(g, kit, t, recoil) {
    const k = kick(recoil);
    g.save();
    // 통
    const pot = kit.blob([-1.6, 1.2, 5.6, 1.2, 6.6, 4, 5, 6.8, -1, 6.8, -2.6, 4], 0.45);
    kit.group(g, [{ path: pot, fill: T.clay, shade: T.clayLit, shadeDx: -0.9, shadeDy: 1 }], HW);
    g.fillStyle = INK;
    g.fill(kit.ellipse(2, 1.5, 3.2, 0.9));
    // 붓
    g.rotate(lerp(-0.2, 0.45, k));
    const tip = kit.blob([8.6, -1.5, 11.6, -2.3, 14.4, -1.2, 16.6, 0.7, 13, 1.8, 8.6, 1.3], 0.5);
    kit.group(g, [{ path: kit.limb(-3, 0, 0.95, 8, 0, 1.15), fill: T.bamboo, shade: T.bambooShade, shadeDx: 0, shadeDy: -0.8 }, { path: tip, fill: INK }], HW);
    kit.clipped(g, tip, () => {
      g.fillStyle = P.shade;
      g.fill(kit.blob([9, -1.6, 12, -2.2, 14, -1.4, 11, -0.6]));
      g.fillStyle = T.cord;
      g.fillRect(8, -2, 1.3, 4);
    });
    // 떨어지는 먹물 한 방울
    const d = (t * 0.9) % 1;
    const dy = 1.4 + d * d * 6;
    if (recoil < 0.2) {
      g.fillStyle = INK;
      g.fill(kit.blob([15.4, dy - 1.3, 16.4, dy + 0.4, 15.4, dy + 1.2, 14.4, dy + 0.4], 0.5));
    }
    g.restore();
  },
};

export default rig;
