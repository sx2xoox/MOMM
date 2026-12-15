/** 다듬이 방망이. 두 자루. 앞의 것이 나갈 때 뒤의 것은 벌써 들려 있다. */
import type { HeldRig } from '../api';
import { HW, T, kick } from './_tool';

const BAT = [-2.6, -0.8, 2.6, -0.9, 4.6, -1.9, 9.6, -2.2, 12.2, -1.5, 12.8, 0, 12.2, 1.5, 9.6, 2.2, 4.6, 1.9, 2.6, 0.9, -2.6, 0.8, -3.1, 0];

const rig: HeldRig = {
  muzzle: 14,
  draw(g, kit, t, recoil) {
    const k = kick(recoil);
    // 쏠 때마다 번갈아: 반동이 클수록 앞의 것이 나가고 뒤의 것이 젖혀진다
    g.save();
    g.translate(-0.8, -1.2);
    g.rotate(-0.55 - k * 0.35 + Math.sin(t * 2) * 0.02);
    kit.group(g, [{ path: kit.blob(BAT, 0.4), fill: T.woodShade, shade: T.woodDark, shadeDx: 0, shadeDy: -1.3 }], HW);
    g.restore();
    g.save();
    g.translate(k * 3.4 - recoil * 1.2, 1);
    g.rotate(0.06 - k * 0.1);
    const bat = kit.blob(BAT, 0.4);
    kit.group(g, [{ path: bat, fill: T.wood, shade: T.woodShade, shadeDx: 0, shadeDy: -1.3 }], HW);
    kit.clipped(g, bat, () => {
      g.fillStyle = T.woodShade;
      g.fillRect(2.4, -3, 0.8, 6);
    });
    g.restore();
  },
};

export default rig;
