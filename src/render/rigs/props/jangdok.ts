/** 장독. 어깨가 넓은 옹기에 뚜껑을 덮었다. 손가락으로 휘저은 물결무늬가 어깨를 돈다. 부서진다. */
import type { PropRig } from '../api';
import { R, begin, pw, vary } from './_prop';

const rig: PropRig = {
  w: 38,
  h: 42,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake);
    const W = pw(kit, 40);
    const k = 0.92 + vary(kit, seed, 1) * 0.14;
    const open = vary(kit, seed, 2) < 0.25;
    g.scale(k, k);
    const body = kit.blob([-8.6, 4.6, -15.6, -8, -17.6, -20, -13.6, -29.6, -10, -33.4, 10, -33.4, 13.6, -29.6, 17.6, -20, 15.6, -8, 8.6, 4.6, 0, 6], 0.5);
    const lip = kit.blob([-11.6, -35.6, 11.6, -35.6, 11, -32.6, -11, -32.6], 0.3);
    kit.group(g, [{ path: body, fill: R.onggi, shade: R.onggiShade, shadeDx: 2.6, shadeDy: -3.4 }, { path: lip, fill: R.onggiLit }], W);
    kit.clipped(g, body, () => {
      // 물결무늬 두 줄과 밝은 면
      for (let i = 0; i < 2; i++) {
        const y = -24 + i * 5;
        const pts: number[] = [];
        for (let j = 0; j <= 8; j++) pts.push(-18 + j * 4.5, y + Math.sin(j * 1.6 + seed + i) * 1.6);
        kit.stroke(g, pts, 1.3, 1.3, { color: R.onggiLit, profile: 'even', seed: seed + i, wobble: 0.3 });
      }
      g.fillStyle = R.onggiLit;
      g.fill(kit.ellipse(-10.4, -16, 1.7, 5.6, 0.2));
    });
    if (open) {
      g.fillStyle = '#2a1c18';
      g.fill(kit.ellipse(0, -35.2, 9.6, 1.7));
    } else {
      // 뚜껑: 엎어 놓은 접시와 꼭지
      const lid = kit.blob([-13.6, -35.4, -9, -40, 0, -41.6, 9, -40, 13.6, -35.4, 0, -34], 0.45);
      kit.group(g, [{ path: kit.ellipse(0, -42.6, 2.6, 1.6), fill: R.onggi }, { path: lid, fill: R.onggi, shade: R.onggiShade, shadeDx: 2, shadeDy: -1.6 }], W);
    }
    g.restore();
  },
};

export default rig;
