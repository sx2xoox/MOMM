/** 화승총. 긴 쇠 총열, 아래로 처진 개머리, 용두에 물린 화승 끝에서 푸른 불씨가 깜빡인다. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import { HW, T, flicker, kick } from './_tool';

const rig: HeldRig = {
  muzzle: 26,
  draw(g, kit, t, recoil) {
    const k = kick(recoil);
    g.save();
    g.translate(-k * 3, 0);
    g.rotate(-k * 0.14);
    // 개머리와 총몸
    const stock = kit.blob([-7.6, 1, -7, 5.2, -3.4, 4.6, 0.6, 2.4, 6, 1.8, 14.4, 1.5, 14.6, -0.3, 2, -0.9, -2.4, -1.5], 0.35);
    // 총열
    const barrel = kit.limb(1.6, -1.4, 1.35, 25.4, -1.4, 1.15);
    kit.group(g, [{ path: barrel, fill: T.iron, shade: T.ironDark, shadeDx: 0, shadeDy: -1 }, { path: stock, fill: T.wood, shade: T.woodShade, shadeDx: 0.3, shadeDy: -1.3 }], HW);
    // 쇠테 둘과 총구
    g.fillStyle = T.ironLit;
    g.fillRect(8, -2.7, 1.1, 4.4);
    g.fillRect(13.4, -2.7, 1.1, 4.2);
    g.fillStyle = T.ironDark;
    g.fill(kit.ellipse(26.2, -1.4, 0.7, 1));
    // 용두: 쏘는 순간 화약 접시로 떨어진다
    const sx = 4.6 + k * 1.4;
    const sy = -5 + k * 2.4;
    kit.cased(g, [1.4, -2, 2.6, -4.4, sx, sy], 0.9, T.ironLit, 0.5, undefined, true);
    // 화승: 총몸에 감긴 줄
    kit.cased(g, [sx, sy, 2.4, -1.2, 0.4, 3, -1.6, 2.2], 0.7, T.cord, 0.4, undefined, true);
    // 불씨
    const f = flicker(kit, t, 4);
    g.fillStyle = kit.alpha(P.wisp, 0.3);
    g.fill(kit.circle(sx + 0.3, sy - 0.2, 2.6 * f + k * 2));
    g.fillStyle = P.wisp;
    g.fill(kit.circle(sx + 0.3, sy - 0.2, 1.2 * f + k));
    g.fillStyle = P.white;
    g.fill(kit.circle(sx + 0.3, sy - 0.2, 0.55));
    g.restore();
  },
};

export default rig;
