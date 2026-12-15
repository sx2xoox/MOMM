/** 딱총. 대나무 통에 밀대를 꽂은 장난감 총. 쏘면 밀대가 쑥 들어가고 총구의 마개가 줄에 매달려 튄다. */
import type { HeldRig } from '../api';
import { HW, T, kick } from './_tool';

const rig: HeldRig = {
  muzzle: 13,
  draw(g, kit, t, recoil) {
    const k = kick(recoil);
    g.save();
    g.translate(-k * 2, 0);
    g.rotate(-k * 0.22);
    // 밀대: 쏜 순간 통 속으로 들어간다
    const rod = -7.4 + recoil * 4.2;
    kit.group(g, [{ path: kit.limb(0, 0, 0.9, rod, 0, 0.9), fill: T.wood }, { path: kit.circle(rod, 0, 1.75), fill: T.woodShade }], HW);
    // 손잡이
    kit.group(g, [{ path: kit.limb(1.6, 1.4, 1.35, 0.4, 4.8, 1.2), fill: T.woodShade }], HW);
    // 대통: 마디 둘
    const tubePath = kit.blob([-1.2, -2.1, 5, -2.25, 12.2, -2.1, 12.6, 0, 12.2, 2.1, 5, 2.25, -1.2, 2.1, -1.6, 0], 0.3);
    kit.group(g, [{ path: tubePath, fill: T.bamboo, shade: T.bambooShade, shadeDx: 0, shadeDy: -1.5 }], HW);
    kit.clipped(g, tubePath, () => {
      g.fillStyle = T.woodDark;
      g.fillRect(3.2, -3, 0.9, 6);
      g.fillRect(8, -3, 0.9, 6);
      g.fillRect(11.6, -3, 2, 6);
    });
    // 줄에 매단 마개
    const sw = Math.sin(t * 5) * 0.8 + k * 5;
    kit.cased(g, [11.4, 2.2, 11.8 + sw * 0.5, 4.4, 12.4 + sw, 6], 0.5, T.cord, 0.35, undefined, true);
    kit.group(g, [{ path: kit.circle(12.4 + sw, 6.2, 1.25), fill: T.cord }], HW * 0.6);
    g.restore();
  },
};

export default rig;
