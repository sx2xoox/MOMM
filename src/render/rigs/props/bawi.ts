/** 바위. 모나고 묵직한 돌덩이. 윗면에 이끼가 앉았고 금이 한 줄 갔다. 부서지지 않는다. */
import type { PropRig } from '../api';
import { R, begin, pw, vary } from './_prop';

const BASE = [-35, 6, -33, -14, -24, -32, -9, -43, 9, -41, 24, -30, 34, -12, 35, 7, 16, 12, -16, 12];

const rig: PropRig = {
  w: 72,
  h: 40,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake, 0.25);
    const W = pw(kit, 60);
    if (vary(kit, seed, 1) < 0.5) g.scale(-1, 1);
    // 부딪히는 원(r 34)의 앞쪽까지 몸이 내려와야 앞에 선 밤손님과 사이가 뜨지 않는다
    g.translate(0, 6);
    const pts = kit.jitter(BASE, 2.6, seed * 17 + 3);
    // 밑변은 흩지 않는다
    for (const i of [0, 7, 8, 9]) {
      pts[i * 2] = BASE[i * 2]!;
      pts[i * 2 + 1] = BASE[i * 2 + 1]!;
    }
    const rock = kit.blob(pts, 0.22);
    kit.group(g, [{ path: rock, fill: R.stone }], W);
    kit.clipped(g, rock, () => {
      // 그늘진 오른쪽 면, 밝은 윗면
      g.fillStyle = R.stoneShade;
      g.fill(kit.poly([pts[8]! - 3, pts[9]! + 3, 14, -18, 8, 14, 40, 14, 40, -46]));
      g.fillStyle = R.stoneLit;
      g.fill(kit.poly([pts[4]! + 1, pts[5]! + 3, pts[6]! + 1, pts[7]! + 4, pts[8]! - 4, pts[9]! + 4.6, -4, -29, -17, -25]));
      // 이끼
      g.fillStyle = R.moss;
      g.fill(kit.blob([pts[4]! - 4, pts[5]! + 1, pts[6]!, pts[7]! - 2, pts[6]! + 9, pts[7]! + 3, pts[6]! + 3, pts[7]! + 6.6, pts[4]! + 3, pts[5]! + 8], 0.6));
      // 금
      kit.stroke(g, [-22, -20, -15, -9, -17, -2, -10, 8], 1.5, 0.4, { color: R.stoneShade, smooth: false, seed, wobble: 0.3 });
    });
    // 곁의 돌멩이
    kit.group(g, [{ path: kit.blob([-40, 9.6, -37.6, 4.6, -32, 5, -30.6, 10], 0.4), fill: R.stoneLit, shade: R.stone, shadeDx: 1, shadeDy: -1 }], W * 0.7);
    g.restore();
  },
};

export default rig;
