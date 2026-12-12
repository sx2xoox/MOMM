/** 화로. 세 발 달린 무쇠 그릇에 숯불이 담겼다. 닭들이 피워 둔 불이라 누렇다. 부서지지 않는다. */
import { P } from '../../palette';
import type { PropRig } from '../api';
import { R, begin, pw, vary } from './_prop';

const rig: PropRig = {
  w: 40,
  h: 30,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake, 0.4);
    const W = pw(kit, 30);
    g.fillStyle = 'rgba(255,210,122,0.16)';
    g.fill(kit.ellipse(0, -19, 19, 13));
    // 불꽃: 구운 그림이라 움직이지 않는다
    const lean = (vary(kit, seed, 1) - 0.5) * 5;
    const flame = kit.blob([-9, -15, -6.6, -22, -3 + lean * 0.4, -20.6, -1 + lean, -30, 3.6 + lean * 0.5, -22.6, 6.6, -25, 9, -15], 0.5);
    g.fillStyle = P.persimmon;
    g.fill(flame);
    g.fillStyle = P.dawn;
    g.fill(kit.blob([-5, -15, -3, -19.6, 0 + lean * 0.5, -24, 3, -19, 5, -15], 0.5));
    // 다리 셋
    kit.group(
      g,
      [
        { path: kit.limb(-11, -4, 2.2, -14, 5.4, 1.6), fill: R.ironDark },
        { path: kit.limb(11, -4, 2.2, 14, 5.4, 1.6), fill: R.ironDark },
        { path: kit.limb(0, -3, 2.2, 0, 7.4, 1.7), fill: R.iron },
      ],
      W,
    );
    // 그릇
    const bowl = kit.blob([-18.6, -16, -16, -8, -9, -2.6, 9, -2.6, 16, -8, 18.6, -16, 0, -13], 0.45);
    const rim = kit.ellipse(0, -16, 18.6, 3.6);
    kit.group(g, [{ path: bowl, fill: R.iron, shade: R.ironDark, shadeDx: 2.4, shadeDy: -2.4 }, { path: rim, fill: R.ironLit }], W);
    // 숯
    g.fillStyle = '#231a17';
    g.fill(kit.ellipse(0, -16, 15.6, 2.5));
    for (let i = 0; i < 5; i++) {
      const x = -11 + i * 5.4 + (vary(kit, seed, 10 + i) - 0.5) * 2;
      g.fillStyle = i % 2 ? P.persimmon : P.dawn;
      g.fill(kit.ellipse(x, -16.2, 1.9, 0.9));
    }
    // 손잡이 고리
    for (const s of [-1, 1]) {
      g.strokeStyle = R.ironLit;
      g.lineWidth = 1.1;
      g.stroke(kit.ellipse(s * 17.6, -9.6, 1.9, 2.6));
    }
    g.restore();
  },
};

export default rig;
