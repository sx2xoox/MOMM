/** 솟대. 긴 장대 끝에 나무 오리가 앉았다. 허리에 금줄을 매고 흰 종이를 끼웠다. 부서지지 않는다. */
import type { PropRig } from '../api';
import type { Part } from '../kit';
import { R, begin, pw, tube, vary } from './_prop';

const rig: PropRig = {
  w: 28,
  h: 90,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake, 0.5);
    const W = pw(kit, 44);
    const side = vary(kit, seed, 1) < 0.5 ? -1 : 1;
    const bend = (vary(kit, seed, 2) - 0.5) * 5;
    const pole = tube(kit, [0, 2.6, bend * 0.6, -28, -bend * 0.4, -56, 0, -80], (u) => 2.3 - u * 0.9);
    kit.group(g, [{ path: pole, fill: R.wood, shade: R.woodShade, shadeDx: 1.2, shadeDy: 0 }], W);
    // 금줄과 종이
    const ry = -30;
    const rx = bend * 0.62;
    for (let i = 0; i < 3; i++) {
      const x = rx - 2.6 + i * 2.6;
      const len = 5 + vary(kit, seed, 10 + i) * 3.6;
      kit.group(g, [{ path: kit.poly([x - 1, ry, x + 1, ry, x + 1.2 + shake * 2, ry + len, x - 0.8 + shake * 2, ry + len]), fill: R.paper }], W * 0.5);
    }
    kit.group(g, [{ path: kit.poly([rx - 3.6, ry - 1.7, rx + 3.6, ry - 1.1, rx + 3.6, ry + 1.5, rx - 3.6, ry + 0.9]), fill: R.straw }], W * 0.6);
    // 오리: 몸, 목, 부리
    g.save();
    g.translate(0, -80);
    g.scale(side, 1);
    const duck: Part[] = [
      { path: kit.blob([-9.6, -1.6, -6, -5, 2, -5.4, 7, -3, 4, 1.4, -4, 1.6], 0.5), fill: R.cut, shade: R.cutShade, shadeDx: 1, shadeDy: -1.4 },
      { path: tube(kit, [4.6, -2.6, 7.4, -7, 7.6, -10.4], (u) => 2 - u * 0.3), fill: R.cut },
      { path: kit.circle(8, -10.8, 2.5), fill: R.cut },
      { path: kit.poly([9.6, -11.6, 14.4, -10.2, 9.6, -9.2]), fill: R.woodShade },
    ];
    kit.group(g, duck, W * 0.85);
    g.fillStyle = R.woodDark;
    g.fill(kit.circle(8.6, -11.2, 0.7));
    kit.stroke(g, [-6, -3.6, -1, -2.6, 2.6, -3.4], 0.8, 0.3, { color: R.cutShade, seed: 4, wobble: 0.2 });
    g.restore();
    g.restore();
  },
};

export default rig;
