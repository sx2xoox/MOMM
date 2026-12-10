/** 횃대. 가장귀 진 말뚝 둘에 장대를 걸쳤다. 닭이 앉던 자리라 똥 자국이 희다. 부서진다. */
import type { PropRig } from '../api';
import type { Part } from '../kit';
import { R, begin, pw, vary } from './_prop';

const rig: PropRig = {
  w: 96,
  h: 30,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake);
    const W = pw(kit, 30);
    if (vary(kit, seed, 1) < 0.5) g.scale(-1, 1);
    const sag = 1 + vary(kit, seed, 2) * 2;
    const posts: Part[] = [];
    for (const x of [-37, 37]) {
      posts.push({ path: kit.limb(x, 5.4, 2.9, x, -21, 2.3), fill: R.plank, shade: R.plankShade, shadeDx: 1.4, shadeDy: 0 });
      posts.push({ path: kit.limb(x, -20, 2, x - 3.6, -27.6, 1.3), fill: R.plank });
      posts.push({ path: kit.limb(x, -20, 2, x + 3.6, -27.6, 1.3), fill: R.plankShade });
    }
    kit.group(g, posts, W);
    // 장대: 가운데가 살짝 처졌다
    const bar = kit.blob([-46, -25.6, 0, -24.4 + sag, 46, -25.6, 46.6, -22.2, 0, -21 + sag, -46.6, -22.2], 0.5);
    kit.group(g, [{ path: bar, fill: R.woodLit, shade: R.plankShade, shadeDx: 0, shadeDy: -1.6 }], W);
    // 똥 자국: 장대와 땅
    g.fillStyle = R.paper;
    for (let i = 0; i < 4; i++) {
      const x = -30 + vary(kit, seed, 10 + i) * 60;
      g.fill(kit.blob([x - 1.6, -25 + sag * 0.6, x + 1.6, -25 + sag * 0.6, x + 0.9, -19.4 + vary(kit, seed, 20 + i) * 3, x - 0.6, -21], 0.5));
      g.fill(kit.ellipse(x + 2, 4 + i, 2.6, 0.9));
    }
    // 걸린 깃 하나
    const fx = -12 + vary(kit, seed, 3) * 24;
    kit.group(g, [{ path: kit.feather(fx, -21 + sag, 8.6, 2.6, 1.3 + shake, 0.3), fill: R.egg, shade: R.eggShade, shadeDx: 0.6, shadeDy: -0.4 }], W * 0.6);
    g.restore();
  },
};

export default rig;
