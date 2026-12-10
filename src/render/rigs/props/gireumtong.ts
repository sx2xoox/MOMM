/** 기름통. 쇠테 두른 나무통. 기름이 배어 번들거리고 붉은 딱지가 붙었다 — 건드리면 터진다. */
import { P } from '../../palette';
import type { PropRig } from '../api';
import { R, begin, pw, vary } from './_prop';

const OIL = '#2b2118';

const rig: PropRig = {
  w: 34,
  h: 36,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake);
    const W = pw(kit, 36);
    const barrel = kit.blob([-12.6, 5, -15.6, -12, -13, -29, 13, -29, 15.6, -12, 12.6, 5, 0, 7], 0.42);
    const top = kit.ellipse(0, -29.6, 12.6, 4);
    kit.group(g, [{ path: barrel, fill: R.plank, shade: R.plankShade, shadeDx: 2.6, shadeDy: -2 }, { path: top, fill: R.woodLit, shade: R.plankShade, shadeDx: 1.6, shadeDy: -1 }], W);
    kit.clipped(g, barrel, () => {
      // 널 이음과 쇠테 둘
      for (const x of [-8, -2.6, 3, 8.6]) kit.stroke(g, [x * 0.86, -29, x * 1.08, -12, x * 0.86, 6], 0.8, 0.8, { color: R.plankShade, profile: 'even', seed: seed + x, wobble: 0.2 });
      g.fillStyle = R.iron;
      g.fill(kit.blob([-17, -22.4, 0, -19.6, 17, -22.4, 17, -19.4, 0, -16.6, -17, -19.4], 0.4));
      g.fill(kit.blob([-17, -3.4, 0, -0.6, 17, -3.4, 17, -0.4, 0, 2.4, -17, -0.4], 0.4));
      // 흘러내린 기름
      g.fillStyle = OIL;
      const x0 = -9 + vary(kit, seed, 1) * 6;
      g.fill(kit.blob([x0 - 3, -30, x0 + 4, -30, x0 + 3.4, -20, x0 + 1.6, -11 - vary(kit, seed, 2) * 6, x0 - 0.6, -19, x0 - 2.6, -24], 0.5));
    });
    // 뚜껑의 마개와 기름 얼룩
    g.fillStyle = OIL;
    g.fill(kit.ellipse(-3, -29.8, 5.4, 1.7));
    kit.group(g, [{ path: kit.ellipse(4.6, -30.6, 2.4, 1.5), fill: R.woodDark }], W * 0.6);
    // 붉은 딱지: 불조심
    g.save();
    g.translate(5.4, -11);
    g.rotate(0.08 + (vary(kit, seed, 3) - 0.5) * 0.3);
    kit.group(g, [{ path: kit.poly([-4, -5.6, 4, -5.6, 4, 5.6, -4, 5.6]), fill: P.vermilion }], W * 0.6);
    kit.stroke(g, [-0.4, 3.6, -2.2, 0.4, 0, -3.6, 0.6, -0.6, 2.2, -1.4, 1.6, 2.4, 0, 3.6], 1.1, 0.7, { color: P.dawnHot, seed: 2, wobble: 0.2 });
    g.restore();
    g.restore();
  },
};

export default rig;
