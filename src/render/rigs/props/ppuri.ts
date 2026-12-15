/** 큰 뿌리. 땅 위로 솟았다가 다시 파고드는 굵은 뿌리. 옹이가 눈처럼 박혔다. 부서지지 않는다. */
import type { PropRig } from '../api';
import { R, begin, pw, tube, vary } from './_prop';

const BARK = '#5d4d43';
const BARK_SHADE = '#3f332d';
const BARK_LIT = '#7f6c5d';

const rig: PropRig = {
  w: 136,
  h: 34,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake, 0.2);
    const W = pw(kit, 60);
    if (vary(kit, seed, 1) < 0.5) g.scale(-1, 1);
    const hump = 24 + vary(kit, seed, 2) * 8;
    // 곁뿌리: 뒤에서 작게 솟는다
    const small = tube(kit, [8, 8, 24, -13, 42, -15, 57, 2, 62, 13], (u) => 4.6 - u * 1.6);
    kit.group(g, [{ path: small, fill: BARK_SHADE }], W);
    // 큰 뿌리
    const line = [-68, 15, -56, -4, -34, -hump, -8, -hump + 6, 14, -6, 34, -3, 52, 8, 66, 16];
    const main = tube(kit, line, (u) => 9.6 - 3.4 * u - 2.6 * Math.abs(u - 0.3), 5);
    kit.group(g, [{ path: main, fill: BARK, shade: BARK_SHADE, shadeDx: 1.6, shadeDy: -4.4 }], W);
    kit.clipped(g, main, () => {
      // 결: 뿌리를 따라 흐른다
      for (let k = -1; k <= 1; k++) {
        const off = k * 3.4;
        kit.stroke(g, [-62, 6 + off, -34, -hump + off + 1, -8, -hump + 6 + off, 14, -6 + off, 40, 0 + off], 1.3, 0.4, { color: k < 0 ? BARK_LIT : BARK_SHADE, seed: seed + k, wobble: 0.6 });
      }
      // 옹이
      g.fillStyle = BARK_SHADE;
      g.fill(kit.ellipse(-22, -hump + 3.4, 3.6, 2.3, 0.3));
      g.fillStyle = BARK_LIT;
      g.fill(kit.ellipse(-22.6, -hump + 3, 1.5, 0.9, 0.3));
    });
    // 잔뿌리와 흙
    for (const [x, y, dx] of [[-47, 9, -7], [22, 4, 6], [-2, 0, 4]] as const) {
      kit.stroke(g, [x, y - 5, x + dx * 0.5, y + 2, x + dx, y + 7], 2.4, 0.5, { color: BARK_SHADE, seed: x, wobble: 0.3 });
    }
    g.restore();
  },
};

export default rig;
