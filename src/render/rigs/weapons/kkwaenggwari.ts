/** 꽹과리. 끈으로 든 놋쇠 접시와 채. 칠 때마다 접시가 떨고 보랏빛 벼락이 앞으로 튄다. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import { HW, T, kick, lerp } from './_tool';

const rig: HeldRig = {
  muzzle: 14,
  draw(g, kit, _t, recoil) {
    const k = kick(recoil);
    g.save();
    const jolt = Math.sin(recoil * 30) * recoil * 0.8;
    // 끈
    kit.cased(g, [0, -0.6, 4, -6.4, 8.6 + jolt, -6.2], 0.7, P.jade, 0.4, undefined, true);
    // 접시: 비스듬히 본 둥근 놋쇠. 테가 두껍다
    const cx = 9.6 + jolt;
    const rim = kit.ellipse(cx, 0.6, 4.9, 6.5, 0.12);
    kit.group(g, [{ path: rim, fill: T.bronzeShade }], HW);
    g.fillStyle = T.bronze;
    g.fill(kit.ellipse(cx - 0.9, 0.6, 3.9, 5.8, 0.12));
    g.fillStyle = T.bronzeLit;
    g.fill(kit.ellipse(cx - 1.5, -0.4, 1.9, 3.2, 0.12));
    g.strokeStyle = T.bronzeShade;
    g.lineWidth = 0.5;
    g.stroke(kit.ellipse(cx - 0.9, 0.6, 2.7, 4.2, 0.12));
    // 채: 뒤에서 접시 얼굴을 친다
    const a = lerp(0.95, 0.2, k);
    const tx = Math.cos(a) * 7;
    const ty = Math.sin(a) * 7;
    kit.group(g, [{ path: kit.limb(-1.4 * Math.cos(a), -1.4 * Math.sin(a), 0.8, tx, ty, 0.65), fill: T.bamboo }, { path: kit.circle(tx, ty, 1.5), fill: T.wood }], HW);
    // 벼락
    if (recoil > 0.12) {
      for (let i = 0; i < 2; i++) {
        const y = i ? 5 : -4.4;
        const d = (1 - recoil) * 5;
        kit.stroke(g, [15 + d, y, 17.4 + d, y + (i ? -2 : 2), 18.4 + d, y + (i ? 0.4 : -0.4), 21.4 + d, y + (i ? -1.6 : 1.6)], 1.5 * recoil, 0.4, { color: P.violet, smooth: false, seed: i, wobble: 0 });
      }
    }
    g.restore();
  },
};

export default rig;
