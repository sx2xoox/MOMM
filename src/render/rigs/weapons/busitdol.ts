/** 부싯돌. 쇠 부시와 차돌 한 조각. 맞부딪칠 때마다 푸른 불똥이 앞으로 튄다. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import { HW, T, kick, spark } from './_tool';

const rig: HeldRig = {
  muzzle: 11,
  draw(g, kit, t, recoil) {
    const k = kick(recoil);
    g.save();
    // 부시: 손에 쥐는 쇠 고리. 앞날이 곧다
    const steel = new Path2D();
    steel.addPath(kit.limb(3.6, -3.6, 1.1, 3.6, 3.6, 1.1));
    steel.addPath(kit.limb(3.6, -3.6, 1, -1.6, -2.2, 0.8));
    steel.addPath(kit.limb(3.6, 3.6, 1, -1.6, 2.2, 0.8));
    kit.group(g, [{ path: steel, fill: T.iron, shade: T.ironDark, shadeDx: 0.5, shadeDy: -0.6 }], HW);
    // 차돌: 칠 때 부시로 달려든다
    const fx = 8.4 - k * 2.6;
    const flint = kit.poly([fx - 2.2, -1.4, fx - 0.4, -3, fx + 2.4, -1.8, fx + 3, 1, fx + 0.6, 2.8, fx - 2, 1.6]);
    kit.group(g, [{ path: flint, fill: T.stone, shade: T.stoneShade, shadeDx: 0.7, shadeDy: -0.9 }], HW);
    g.fillStyle = T.ironLit;
    g.fill(kit.poly([fx - 1.6, -1.2, fx - 0.2, -2.4, fx + 0.6, -1.2]));
    // 불똥: 가만있을 때도 이따금 하나 튄다
    const idle = Math.max(0, Math.sin(t * 2.3) - 0.9) * 10;
    const n = 5;
    for (let i = 0; i < n; i++) {
      const s = Math.max(recoil, i === 0 ? idle * 0.6 : 0);
      if (s <= 0.02) continue;
      const a = (kit.hash(i * 5 + 1) - 0.5) * 1.5;
      const d = 5 + (1 - s) * (5 + kit.hash(i * 5 + 2) * 6);
      spark(g, 5 + Math.cos(a) * d, Math.sin(a) * d, (1.1 + kit.hash(i * 5 + 3) * 1.5) * s, i % 2 ? P.wisp : P.white);
    }
    g.restore();
  },
};

export default rig;
