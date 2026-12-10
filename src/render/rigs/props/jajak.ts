/** 자작나무. 흰 껍질에 검은 눈이 박힌 가는 줄기. 잎은 거의 지고 가지 몇이 남았다. 부서지지 않는다. */
import type { PropRig } from '../api';
import type { Part } from '../kit';
import { R, begin, pw, tube, vary } from './_prop';

const LEAF = '#c9d2cc';

const rig: PropRig = {
  w: 48,
  h: 108,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake, 0.3);
    const W = pw(kit, 60);
    const side = vary(kit, seed, 1) < 0.5 ? -1 : 1;
    const lean = (vary(kit, seed, 2) - 0.5) * 9;
    const at = (u: number): [number, number] => [lean * u * u + Math.sin(u * 3 + seed) * 1.6, 3 - u * 104];
    // 가지: 줄기 뒤에서 뻗는다
    const twigs: Part[] = [];
    const tips: [number, number][] = [];
    const twig = (u: number, dir: number, len: number, rise: number): void => {
      const [x, y] = at(u);
      const tx = x + dir * len;
      const ty = y - rise;
      twigs.push({ path: tube(kit, [x, y, x + dir * len * 0.5, y - rise * 0.34, tx, ty], (k) => 1.7 - k * 1.1), fill: R.birchShade });
      tips.push([tx, ty], [x + dir * len * 0.6, y - rise * 0.5]);
    };
    twig(0.62, side, 17, 15);
    twig(0.76, -side, 14, 17);
    twig(0.88, side, 11, 13);
    twig(0.97, -side * 0.4, 7, 9);
    kit.group(g, twigs, W * 0.8);
    // 남은 잎: 가지 끝에 몇 장
    g.fillStyle = LEAF;
    tips.forEach(([x, y], i) => {
      for (let j = 0; j < 2; j++) {
        const a = vary(kit, seed, 20 + i * 2 + j) * Math.PI * 2;
        g.fill(kit.ellipse(x + Math.cos(a) * 3, y + Math.sin(a) * 3, 2.3, 1.2, a));
      }
    });
    // 줄기
    const pts: number[] = [];
    for (let i = 0; i <= 6; i++) pts.push(...at(i / 6));
    const trunk = tube(kit, pts, (u) => 5.4 - u * 3.2);
    kit.group(g, [{ path: trunk, fill: R.birch, shade: R.birchShade, shadeDx: 2.4, shadeDy: 0 }], W);
    kit.clipped(g, trunk, () => {
      // 가로로 튼 껍질 자국과 눈
      for (let i = 0; i < 9; i++) {
        const u = 0.06 + (i / 9) * 0.86 + vary(kit, seed, 40 + i) * 0.05;
        const [x, y] = at(u);
        const left = vary(kit, seed, 60 + i) < 0.5;
        const len = 2 + vary(kit, seed, 80 + i) * 4;
        kit.stroke(g, [x + (left ? -6 : 6), y, x + (left ? -6 + len : 6 - len), y + 0.6], 1.5, 0.4, { color: R.birchMark, smooth: false, seed: i, wobble: 0.3 });
      }
      const [kx, ky] = at(0.34);
      g.fillStyle = R.birchMark;
      g.fill(kit.blob([kx - 2.6, ky, kx, ky - 1.9, kx + 2.6, ky, kx, ky + 1.9], 0.5));
      // 밑동은 거뭇하다
      g.fill(kit.blob([-8, 6, -6, -2, -2, 1, 1, -3, 4, 0.6, 8, 6], 0.4));
    });
    g.restore();
  },
};

export default rig;
