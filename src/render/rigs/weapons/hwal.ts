/** 활. 짧고 깊게 휜 각궁. 모으는 만큼 시위가 당겨지고 활이 더 휜다. 쏜 뒤에는 시위가 떤다. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import { HW, T, tube } from './_tool';

const rig: HeldRig = {
  muzzle: 17,
  draw(g, kit, _t, recoil, charge) {
    g.save();
    const c = charge;
    const tipX = 1.6 - c * 2.6;
    const tipY = 12 - c * 1.6;
    // 시위: 쏜 직후 앞뒤로 떤다
    const nock = tipX - c * 7.5 + Math.sin(recoil * 26) * recoil * 1.4;
    kit.cased(g, [tipX, -tipY, nock, 0, tipX, tipY], 0.55, T.cord, 0.4);
    // 화살: 쏜 직후에는 없다
    if (recoil < 0.3) {
      const a0 = nock;
      const a1 = nock + 17;
      kit.cased(g, [a0, 0, a1 - 2, 0], 0.8, T.bamboo, 0.45);
      kit.group(
        g,
        [
          { path: kit.poly([a1 - 3.2, -1.5, a1 + 1.4, 0, a1 - 3.2, 1.5]), fill: T.ironLit },
          { path: kit.poly([a0 + 0.4, 0, a0 + 1.6, -1.8, a0 + 4.4, -1.8, a0 + 3.4, 0, a0 + 4.4, 1.8, a0 + 1.6, 1.8]), fill: P.celadon },
        ],
        HW * 0.6,
      );
    }
    // 활채: 줌통은 옥빛 실로 감았다
    const bow = tube(kit, [tipX + 1.4, -tipY - 1.2, tipX, -tipY, 5.2, -6.6, 6.2, 0, 5.2, 6.6, tipX, tipY, tipX + 1.4, tipY + 1.2], (u) => 0.75 + 0.75 * Math.sin(u * Math.PI));
    kit.group(g, [{ path: bow, fill: T.woodDark, shade: T.wood, shadeDx: -0.7, shadeDy: 0 }], HW);
    kit.group(g, [{ path: kit.ellipse(6.1, 0, 1.7, 2.3), fill: P.jade }], HW * 0.6);
    g.restore();
  },
};

export default rig;
