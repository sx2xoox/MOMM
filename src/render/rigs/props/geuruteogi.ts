/** 그루터기. 베어 낸 나무의 밑동. 윗면에 나이테가 돌고 뿌리가 땅을 움켜쥐었다. 부서지지 않는다. */
import type { PropRig } from '../api';
import { R, begin, pw, vary } from './_prop';

const rig: PropRig = {
  w: 50,
  h: 21,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake, 0.3);
    const W = pw(kit, 34);
    if (vary(kit, seed, 1) < 0.5) g.scale(-1, 1);
    g.translate(0, 3.5);
    const trunk = kit.blob([-25, 7.6, -19.6, 2, -17.6, -16, 17.6, -16, 19.6, 2, 25, 7.6, 14, 6, 8, 10, 0, 6.6, -9, 10, -15, 6], 0.4);
    const top = kit.ellipse(0, -16.6, 18, 6.8);
    kit.group(g, [{ path: trunk, fill: R.wood, shade: R.woodShade, shadeDx: 3, shadeDy: -2 }, { path: top, fill: R.cut, shade: R.cutShade, shadeDx: 2, shadeDy: -1.6 }], W);
    kit.clipped(g, trunk, () => {
      for (let i = 0; i < 6; i++) {
        const x = -15 + i * 6 + (vary(kit, seed, 10 + i) - 0.5) * 3;
        kit.stroke(g, [x, -10, x + 0.8, -3, x - 0.6 + (x < 0 ? -1.6 : 1.6), 5], 1, 0.4, { color: R.woodDark, seed: seed + i, wobble: 0.5 });
      }
    });
    // 나이테와 갈라진 금
    g.strokeStyle = R.cutShade;
    g.lineWidth = 0.9;
    g.stroke(kit.ellipse(-1, -16.4, 11.6, 4.2));
    g.stroke(kit.ellipse(-2, -16.2, 5.6, 1.9));
    kit.stroke(g, [-2, -16.2, 6, -14.6, 15, -15.4], 1.1, 0.3, { color: R.woodShade, seed, wobble: 0.3 });
    // 버섯 하나
    if (vary(kit, seed, 2) < 0.6) {
      kit.group(g, [{ path: kit.poly([-20.4, -1, -19.4, -5, -18.4, -1]), fill: R.cord }, { path: kit.blob([-23.6, -4.6, -19.6, -8, -15.6, -4.8, -19.6, -4], 0.5), fill: R.stoneLit }], W * 0.6);
    }
    g.restore();
  },
};

export default rig;
