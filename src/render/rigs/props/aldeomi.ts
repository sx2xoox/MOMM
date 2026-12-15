/** 알 더미. 짚 위에 쌓아 올린 알 무더기. 몇 개는 금이 갔다. 부수면 쏟아진다. */
import type { PropRig } from '../api';
import type { Part } from '../kit';
import { R, begin, pw, vary } from './_prop';

/** [x, y, 층] 아래층부터 */
const SPOTS: readonly (readonly [number, number, number])[] = [
  [-17, -4.6, 0],
  [-6, -3.6, 0],
  [6, -3.8, 0],
  [17, -4.8, 0],
  [-11.6, -14, 1],
  [0, -13.6, 1],
  [11.6, -14.2, 1],
  [-5.6, -23.6, 2],
  [6, -23.8, 2],
];

const rig: PropRig = {
  w: 56,
  h: 34,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake);
    const W = pw(kit, 30);
    // 깔짚
    const bed = kit.blob(kit.jitter([-27, 5, -24, -2, 0, -4, 24, -2, 27, 5, 12, 9, -12, 9], 1.2, seed + 5), 0.5);
    kit.group(g, [{ path: bed, fill: R.straw, shade: R.strawShade, shadeDx: 0, shadeDy: -3.6 }], W);
    const skip = Math.floor(vary(kit, seed, 1) * 3);
    for (let layer = 0; layer < 3; layer++) {
      const parts: Part[] = [];
      const cracks: number[][] = [];
      SPOTS.forEach(([x, y, l], i) => {
        if (l !== layer) return;
        if (l === 2 && skip === 1 && i === 8) return;
        const jx = x + (vary(kit, seed, 10 + i) - 0.5) * 2.4;
        const rot = (vary(kit, seed, 30 + i) - 0.5) * 0.9;
        const speck = vary(kit, seed, 50 + i) < 0.2;
        parts.push({ path: kit.egg(jx, y - 2, 11, 13.6, 0.5, rot), fill: speck ? '#e3d2ae' : R.egg, shade: speck ? '#b9a67d' : R.eggShade, shadeDx: 1.8, shadeDy: -2.2 });
        if (vary(kit, seed, 70 + i) < 0.28) cracks.push([jx - 1, y - 8, jx + 1.4, y - 5.4, jx - 0.6, y - 3.4, jx + 1.6, y - 0.6]);
      });
      kit.group(g, parts, W * 0.85);
      for (const c of cracks) kit.stroke(g, c, 0.9, 0.4, { smooth: false, seed: seed + layer, wobble: 0.1 });
    }
    g.restore();
  },
};

export default rig;
