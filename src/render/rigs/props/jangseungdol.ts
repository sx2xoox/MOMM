/** 돌장승. 툭 불거진 눈, 주먹코, 이를 드러낸 입. 벙거지를 쓴 돌기둥. 부서지지 않는다. */
import type { PropRig } from '../api';
import { R, begin, pw, vary } from './_prop';

const STONE = '#8a8f99';
const STONE_SHADE = '#5e636f';
const STONE_LIT = '#aeb3bb';

const rig: PropRig = {
  w: 44,
  h: 66,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake, 0.2);
    const W = pw(kit, 64);
    const lean = (vary(kit, seed, 1) - 0.5) * 0.09;
    g.rotate(lean);
    const grin = vary(kit, seed, 2) < 0.6;
    const body = kit.blob([-15, 7, -16.6, -14, -15.6, -34, -13.6, -48, -9, -58, 0, -62, 9, -58, 13.6, -48, 15.6, -34, 16.6, -14, 15, 7, 0, 9.6], 0.45);
    // 벙거지 챙
    const brim = kit.blob([-18.6, -47.6, 0, -51.6, 18.6, -47.6, 17, -44.6, 0, -47.6, -17, -44.6], 0.4);
    kit.group(g, [{ path: body, fill: STONE, shade: STONE_SHADE, shadeDx: 3.4, shadeDy: -2.4 }, { path: brim, fill: STONE_LIT, shade: STONE, shadeDx: 0, shadeDy: -1.6 }], W);
    kit.clipped(g, body, () => {
      // 이끼 낀 밑동, 돌의 얼룩
      g.fillStyle = R.moss;
      g.fill(kit.blob([-18, 10, -17, 0, -11, -3.6, -6, 1, -1, -2, 4, 2, 18, 10], 0.5));
      kit.speckles(g, body, [-16, -40, 16, 4], { color: STONE_SHADE, gap: 7, width: 0.9, seed: seed + 9, density: 0.35 });
      // 배에 모은 두 손
      kit.stroke(g, [-11.6, -13, -5, -9.4, 0, -10.4], 1.5, 0.8, { color: STONE_SHADE, seed: 1, wobble: 0.3 });
      kit.stroke(g, [11.6, -15, 5, -11.4, 0, -10.4], 1.5, 0.8, { color: STONE_SHADE, seed: 2, wobble: 0.3 });
    });
    // 눈: 불거진 알에 뚫은 구멍
    for (const s of [-1, 1]) {
      kit.group(g, [{ path: kit.circle(s * 6.4, -38.6, 4.4), fill: STONE_LIT, shade: STONE, shadeDx: 1, shadeDy: -1.2 }], W * 0.6);
      g.fillStyle = R.stoneShade;
      g.fill(kit.circle(s * 6.4 + 0.5, -38.2, 1.5));
    }
    // 주먹코
    kit.group(g, [{ path: kit.blob([-2.4, -39, 2.4, -39, 4.4, -29, 0, -26.4, -4.4, -29], 0.5), fill: STONE, shade: STONE_SHADE, shadeDx: 1.2, shadeDy: -0.6 }], W * 0.6);
    // 입
    if (grin) {
      const mouth = kit.blob([-8.6, -23.6, 0, -21.6, 8.6, -23.6, 7, -18.6, 0, -17, -7, -18.6], 0.4);
      kit.group(g, [{ path: mouth, fill: STONE_LIT }], W * 0.6);
      kit.clipped(g, mouth, () => {
        for (const x of [-4.6, -1.5, 1.5, 4.6]) kit.stroke(g, [x, -24, x, -16], 0.9, 0.9, { color: STONE_SHADE, smooth: false, profile: 'even', wobble: 0 });
      });
    } else {
      kit.stroke(g, [-8, -19, 0, -21.6, 8, -19], 1.9, 1.1, { color: R.stoneShade, seed: 3, wobble: 0.3 });
    }
    g.restore();
  },
};

export default rig;
