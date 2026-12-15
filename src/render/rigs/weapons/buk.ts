/** 북. 끈으로 손에 건 작은 북과 북채 하나. 칠 때 채가 가죽을 때리고 북이 떤다. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import { HW, T, kick, lerp } from './_tool';

const rig: HeldRig = {
  muzzle: 17,
  draw(g, kit, _t, recoil) {
    const k = kick(recoil);
    g.save();
    const jolt = Math.sin(recoil * 24) * recoil * 0.7;
    // 끈
    kit.cased(g, [0, -0.6, 5, -5.4, 10.4 + jolt, -5.6], 0.7, T.cord, 0.4, undefined, true);
    // 북통: 옆에서 본 통. 왼쪽 가죽이 보인다
    g.save();
    g.translate(11.4 + jolt, 1);
    const barrel = kit.blob([-3.6, -5.8, 0.6, -6.6, 4.4, -5.8, 5.4, 0, 4.4, 5.8, 0.6, 6.6, -3.6, 5.8, -4, 0], 0.45);
    const skin = kit.ellipse(-3.4, 0, 2.1, 6);
    kit.group(g, [{ path: barrel, fill: T.cloth, shade: T.clothShade, shadeDx: 0.2, shadeDy: -2.2 }, { path: skin, fill: T.paper, shade: T.paperShade, shadeDx: 0.5, shadeDy: -1 }], HW);
    kit.clipped(g, barrel, () => {
      // 테의 못과 조임줄
      g.fillStyle = T.ironLit;
      for (let i = 0; i < 4; i++) g.fill(kit.circle(3.6, -4.2 + i * 2.8, 0.6));
      g.strokeStyle = P.jade;
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(-1.2, -6.4);
      g.lineTo(1.2, 6.4);
      g.stroke();
    });
    g.restore();
    // 북채: 들었다가 내려친다
    const a = lerp(-1.05, 0.12, k);
    const tx = Math.cos(a) * 8.6;
    const ty = Math.sin(a) * 8.6;
    kit.group(g, [{ path: kit.limb(-1.6 * Math.cos(a), -1.6 * Math.sin(a), 0.95, tx, ty, 0.8), fill: T.wood }, { path: kit.circle(tx, ty, 1.5), fill: T.woodShade }], HW);
    g.restore();
  },
};

export default rig;
