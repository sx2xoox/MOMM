/** 등잔. 굽 달린 흰 사기 접시에 심지 하나. 불은 푸르다. 기름을 던질 때 접시가 앞으로 기운다. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import { HW, T, coolFlame, flicker, kick } from './_tool';

const GLAZE = '#dfeae6';
const GLAZE_SHADE = '#a9bfb8';

const rig: HeldRig = {
  muzzle: 13,
  draw(g, kit, t, recoil) {
    const k = kick(recoil);
    g.save();
    g.rotate(k * 0.5);
    const f = flicker(kit, t, 6);
    g.fillStyle = kit.alpha(P.wisp, 0.2);
    g.fill(kit.circle(9.6, -5, 6 * f + k * 3));
    // 굽과 대
    const stand = kit.blob([1.4, 4.6, 8.6, 4.6, 7.6, 3, 5.9, 2.2, 5.9, -0.6, 4.1, -0.6, 4.1, 2.2, 2.4, 3], 0.2);
    // 접시: 앞이 부리처럼 나와 심지를 문다
    const dish = kit.blob([-0.6, -2.6, 9.4, -2.8, 11.6, -3.4, 9.4, -0.8, 5, 0.6, 1, -0.4], 0.4);
    // 손잡이 고리
    const ear = kit.circle(-0.6, -1.2, 1.7);
    kit.group(g, [{ path: ear, fill: GLAZE_SHADE }, { path: stand, fill: GLAZE, shade: GLAZE_SHADE, shadeDx: 0.7, shadeDy: -0.7 }, { path: dish, fill: GLAZE, shade: GLAZE_SHADE, shadeDx: 0.4, shadeDy: -1.1 }], HW);
    g.fillStyle = '#3c3324';
    g.fill(kit.ellipse(4.6, -2.5, 4, 0.55));
    // 심지와 불
    kit.stroke(g, [8.6, -2.4, 10.6, -3.9], 0.9, 0.7, { color: T.woodDark, smooth: false, wobble: 0 });
    coolFlame(g, kit, 10.8, -3.9, 5.2 + k * 3, t, 8);
    g.restore();
  },
};

export default rig;
