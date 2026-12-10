/** 담뱃대. 한 자가 넘는 장죽. 대통 속 불씨는 독의 연둣빛이고, 연기가 천천히 올라 말린다. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import { HW, T, flicker, kick } from './_tool';

const rig: HeldRig = {
  muzzle: 24,
  draw(g, kit, t, recoil) {
    const k = kick(recoil);
    g.save();
    g.rotate(-k * 0.1);
    // 연기: 대통 위로 둥글게 올라가며 흩어진다
    for (let i = 0; i < 3; i++) {
      const u = (t * 0.45 + i / 3) % 1;
      const x = 22.6 + Math.sin(u * 5 + i * 2) * 1.6 + u * 1.5;
      const y = -4.4 - u * 8.5;
      g.fillStyle = kit.alpha(P.venom, 0.42 * (1 - u));
      g.fill(kit.circle(x, y, 1.1 + u * 2.4 + k * 1.2));
    }
    // 설대(대나무)와 물부리·대통(쇠)
    const bowl = kit.blob([19.6, -0.9, 21, -1.3, 20.8, -4.4, 24.6, -4.4, 24.4, -0.6, 23, 1.2, 19.6, 0.9], 0.3);
    kit.group(
      g,
      [
        { path: kit.limb(-1, 0.3, 0.85, 20, -0.1, 0.85), fill: T.bamboo },
        { path: kit.limb(-5, 0.5, 0.6, -1, 0.3, 0.95), fill: T.ironLit },
        { path: bowl, fill: T.ironLit, shade: T.iron, shadeDx: 0.5, shadeDy: -1 },
      ],
      HW,
    );
    g.fillStyle = T.bambooShade;
    g.fillRect(6.2, -0.8, 0.8, 1.7);
    g.fillRect(13.2, -0.9, 0.8, 1.7);
    // 불씨
    const f = flicker(kit, t, 9) + k * 0.8;
    g.fillStyle = kit.alpha(P.venom, 0.35);
    g.fill(kit.circle(22.7, -4.6, 2.4 * f));
    g.fillStyle = P.venom;
    g.fill(kit.ellipse(22.7, -4.3, 1.5, 0.85 * f));
    g.fillStyle = P.white;
    g.fill(kit.ellipse(22.7, -4.3, 0.7, 0.4));
    g.restore();
  },
};

export default rig;
