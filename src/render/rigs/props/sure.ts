/** 수레. 큰 바퀴 하나가 보이는 달구지. 채는 땅에 내려놓았다. 짐칸에 가마니가 실려 있기도 하다. */
import type { PropRig } from '../api';
import type { Part } from '../kit';
import { R, begin, pw, vary } from './_prop';

const rig: PropRig = {
  w: 104,
  h: 54,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake, 0.5);
    const W = pw(kit, 54);
    const loaded = vary(kit, seed, 1) < 0.66;
    // 먼 바퀴
    kit.group(g, [{ path: kit.circle(-14, -7, 20), fill: R.woodDark }], W);
    // 채: 앞으로 뻗어 땅에 닿는다
    kit.group(g, [{ path: kit.poly([30, -18.6, 51, 13.4, 47, 14.6, 26, -14.6]), fill: R.woodShade }], W);
    // 가마니
    if (loaded) {
      const sacks: Part[] = [
        { path: kit.blob([-34, -22, -32, -34, -22, -37, -11, -34, -9, -22], 0.5), fill: R.straw, shade: R.strawShade, shadeDx: 1.8, shadeDy: -2 },
        { path: kit.blob([-12, -22, -10, -32, 0, -35, 11, -32, 13, -22], 0.5), fill: R.straw, shade: R.strawShade, shadeDx: 1.8, shadeDy: -2 },
      ];
      if (vary(kit, seed, 2) < 0.5) sacks.push({ path: kit.blob([-24, -34, -22, -44, -11, -47, 0, -44, 1, -34], 0.5), fill: R.strawLit, shade: R.straw, shadeDx: 1.8, shadeDy: -2 });
      kit.group(g, sacks, W);
    }
    // 짐칸: 바닥 널과 난간
    const bed = kit.poly([-42, -22.6, 34, -22.6, 36, -15.6, -40, -15.6]);
    const parts: Part[] = [{ path: bed, fill: R.wood, shade: R.woodShade, shadeDx: 0, shadeDy: -3.6 }];
    for (const x of [-40, -20, 12, 31]) parts.push({ path: kit.poly([x - 1.6, -33.6, x + 1.6, -33.6, x + 1.6, -21, x - 1.6, -21]), fill: R.woodShade });
    parts.push({ path: kit.poly([-43, -35.2, 34, -35.2, 34, -32.2, -43, -32.2]), fill: R.wood });
    kit.group(g, parts, W);
    // 가까운 바퀴: 살 여덟
    const cx = 2;
    const cy = -4;
    const rim = kit.circle(cx, cy, 21);
    kit.group(g, [{ path: rim, fill: R.iron }], W);
    g.fillStyle = R.wood;
    g.fill(kit.circle(cx, cy, 18.6));
    g.fillStyle = '#12151f';
    g.fill(kit.circle(cx, cy, 15));
    const rot = vary(kit, seed, 3) * 0.8;
    for (let i = 0; i < 8; i++) {
      const a = rot + (i / 8) * Math.PI * 2;
      kit.cased(g, [cx, cy, cx + Math.cos(a) * 16.4, cy + Math.sin(a) * 16.4], 2.1, R.woodLit, 0.9);
    }
    kit.group(g, [{ path: kit.circle(cx, cy, 4.2), fill: R.woodLit, shade: R.woodShade, shadeDx: 1, shadeDy: -1 }], W * 0.8);
    g.fillStyle = R.ironDark;
    g.fill(kit.circle(cx, cy, 1.3));
    g.restore();
  },
};

export default rig;
