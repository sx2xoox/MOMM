/** 둥지. 잔가지와 짚을 둥글게 틀었다. 알이 한둘 남아 있다. 막지 않는다 — 밟으면 흩어진다. */
import type { PropRig } from '../api';
import type { Part } from '../kit';
import { R, begin, pw, vary } from './_prop';

const rig: PropRig = {
  w: 62,
  h: 14,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake, 1.2);
    const W = pw(kit, 22);
    const ring = kit.blob(kit.jitter(kit.ring(0, 0, 30, 11.6, 14), 1.4, seed * 13 + 1), 0.5);
    kit.group(g, [{ path: ring, fill: R.straw, shade: R.strawShade, shadeDx: 0, shadeDy: -4 }], W);
    // 안쪽 우묵한 자리
    const hollow = kit.ellipse(0, -2.4, 19.6, 6.2);
    g.fillStyle = R.strawShade;
    g.fill(hollow);
    g.fillStyle = '#6f5d38';
    g.fill(kit.ellipse(0, -3.4, 16, 4.2));
    // 알
    const n = 1 + Math.floor(vary(kit, seed, 1) * 2.99);
    const eggs: Part[] = [];
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 8.6 + (vary(kit, seed, 5 + i) - 0.5) * 3;
      eggs.push({ path: kit.egg(x, -5.6, 7, 8.6, 0.5, (vary(kit, seed, 9 + i) - 0.5) * 0.7), fill: R.egg, shade: R.eggShade, shadeDx: 1.2, shadeDy: -1.4 });
    }
    kit.group(g, eggs, W * 0.8);
    // 앞쪽 테두리가 알의 밑동을 가린다
    kit.clipped(g, ring, () => {
      g.fillStyle = R.straw;
      g.fill(kit.blob([-24, -1, -12, 2.6, 0, 3.4, 12, 2.6, 24, -1, 30, 6, 0, 14, -30, 6], 0.5));
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + vary(kit, seed, 20 + i);
        const x = Math.cos(a) * 25;
        const y = Math.sin(a) * 8.6 + 1;
        kit.stroke(g, [x - 4, y + (vary(kit, seed, 40 + i) - 0.5) * 3, x + 4, y + (vary(kit, seed, 60 + i) - 0.5) * 3], 1.1, 0.4, { color: i % 2 ? R.strawLit : R.strawShade, smooth: false, seed: i });
      }
    });
    // 삐져나온 잔가지
    for (let i = 0; i < 3; i++) {
      const sgn = i % 2 ? 1 : -1;
      kit.stroke(g, [sgn * 26, -2 + i, sgn * (33 + vary(kit, seed, 80 + i) * 3), -5 + i * 2.6], 1.5, 0.4, { color: R.strawShade, smooth: false, seed: i });
    }
    g.restore();
  },
};

export default rig;
