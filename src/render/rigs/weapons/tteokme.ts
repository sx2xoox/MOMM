/** 떡메. 긴 자루 끝에 통나무 머리. 치켜들고 있다가 내려찍는다. 치는 면에 떡가루가 묻었다. */
import type { HeldRig } from '../api';
import { HW, T, kick, lerp } from './_tool';

const rig: HeldRig = {
  muzzle: 18,
  draw(g, kit, _t, recoil) {
    const k = kick(recoil);
    g.save();
    g.rotate(lerp(-0.62, 0.42, k));
    const head = kit.blob([12.4, -7.6, 15.6, -8.4, 18.8, -7.6, 19.2, -1, 18.8, 5.6, 15.6, 6.4, 12.4, 5.6, 12, -1], 0.35);
    kit.group(g, [{ path: kit.limb(-3.4, 0.2, 1.15, 13, -1, 1.15), fill: T.wood, shade: T.woodShade, shadeDx: 0, shadeDy: -0.9 }, { path: head, fill: T.wood, shade: T.woodShade, shadeDx: 1.2, shadeDy: -1.2 }], HW);
    kit.clipped(g, head, () => {
      // 나이테가 보이는 윗면, 떡가루 묻은 아랫면
      g.fillStyle = T.woodShade;
      g.fill(kit.ellipse(15.6, -7.4, 3, 1));
      g.fillStyle = '#eef0ea';
      g.fill(kit.blob([12, 3.6, 15.6, 2.6, 19.2, 3.8, 19.2, 7, 12, 7], 0.5));
      g.fillStyle = T.woodDark;
      g.fillRect(12, -3.2, 7.4, 0.7);
    });
    g.restore();
  },
};

export default rig;
