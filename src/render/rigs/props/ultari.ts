/** 울타리 기둥. 삐뚜름한 통나무 기둥 하나. 부러진 가로대 토막이 새끼줄에 묶여 남았다. 부서지지 않는다. */
import type { PropRig } from '../api';
import { R, begin, pw, tube, vary } from './_prop';

const rig: PropRig = {
  w: 26,
  h: 38,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake, 0.6);
    const W = pw(kit, 36);
    const lean = (vary(kit, seed, 1) - 0.5) * 4.4;
    const side = vary(kit, seed, 2) < 0.5 ? -1 : 1;
    // 가로대 토막: 한쪽은 길고 한쪽은 짧다
    const railY = -21;
    const long = kit.poly([0, railY - 1.9, side * 12.6, railY - 2.9, side * 11, railY - 0.9, side * 12.8, railY + 1.3, 0, railY + 2.1]);
    const short = kit.poly([0, railY - 2, -side * 6.6, railY - 1.4, -side * 5.2, railY + 0.4, -side * 6.8, railY + 2, 0, railY + 1.9]);
    kit.group(g, [{ path: long, fill: R.woodShade }, { path: short, fill: R.woodShade }], W * 0.9);
    const post = tube(kit, [0, 2.6, lean * 0.4, -16, lean, -34.6], (u) => 4.3 - u * 0.9);
    kit.group(g, [{ path: post, fill: R.wood, shade: R.woodShade, shadeDx: 2, shadeDy: -1 }], W);
    kit.clipped(g, post, () => {
      // 나뭇결과 옹이
      kit.stroke(g, [-1.6, 0, -1 + lean * 0.5, -17, -1.2 + lean, -32], 0.8, 0.3, { color: R.woodDark, seed, wobble: 0.5 });
      g.fillStyle = R.woodDark;
      g.fill(kit.ellipse(1 + lean * 0.3, -10, 1.1, 1.7));
      // 잘린 윗면
      g.fillStyle = R.cut;
      g.fill(kit.ellipse(lean, -35.4, 4, 1.9));
    });
    // 새끼줄
    kit.group(g, [{ path: kit.poly([-4.6 + lean * 0.55, railY - 3.2, 4.4 + lean * 0.55, railY - 2.6, 4.2 + lean * 0.5, railY + 2.8, -4.8 + lean * 0.5, railY + 2.4]), fill: R.straw }], W * 0.6);
    kit.stroke(g, [-3 + lean * 0.5, railY - 2.6, 2.6 + lean * 0.5, railY + 2.2], 0.8, 0.8, { color: R.strawShade, smooth: false, profile: 'even', wobble: 0 });
    g.restore();
  },
};

export default rig;
