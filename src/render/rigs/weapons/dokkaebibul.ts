/** 도깨비불 등. 막대 끝에 매단 종이 등 안에서 푸른 불이 산다. 걸을 때마다 흔들리고, 쏠 때 뒤로 젖혀진다. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import { HW, T, coolFlame, flicker, kick } from './_tool';

const rig: HeldRig = {
  muzzle: 15,
  draw(g, kit, t, recoil) {
    const k = kick(recoil);
    g.save();
    // 막대
    kit.group(g, [{ path: kit.limb(-3, 1, 1.05, 11.6, -3.6, 0.8), fill: T.woodDark }], HW);
    // 등: 막대 끝에서 늘어져 흔들린다
    const sw = Math.sin(t * 2.4) * 0.16 - k * 0.6;
    g.translate(11.6, -3.6);
    g.rotate(sw);
    kit.cased(g, [0, 0, 0, 2.2], 0.6, T.cord, 0.4);
    const f = flicker(kit, t, 2);
    g.fillStyle = kit.alpha(P.wisp, 0.22);
    g.fill(kit.circle(0, 6.2, 6.4 * f + k * 2));
    const paper = kit.blob([-2.6, 2.8, 2.6, 2.8, 3.3, 6.2, 2.6, 9.6, -2.6, 9.6, -3.3, 6.2], 0.35);
    kit.group(
      g,
      [
        { path: paper, fill: '#d4eef6' },
        { path: kit.poly([-2.9, 1.9, 2.9, 1.9, 2.9, 3.1, -2.9, 3.1]), fill: T.woodDark },
        { path: kit.poly([-2.9, 9.3, 2.9, 9.3, 2.9, 10.5, -2.9, 10.5]), fill: T.woodDark },
      ],
      HW,
    );
    kit.clipped(g, paper, () => {
      coolFlame(g, kit, 0, 8.6, 4.6 + k * 1.5, t, 5);
      g.strokeStyle = kit.alpha(T.woodDark, 0.55);
      g.lineWidth = 0.45;
      for (const x of [-1.5, 1.5]) {
        g.beginPath();
        g.moveTo(x, 3);
        g.quadraticCurveTo(x * 1.5, 6.2, x, 9.4);
        g.stroke();
      }
    });
    // 술
    kit.cased(g, [0, 10.5, Math.sin(t * 3) * 0.5, 13.2], 0.8, P.jade, 0.4);
    g.restore();
  },
};

export default rig;
