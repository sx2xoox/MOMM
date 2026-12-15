/** 짚더미. 볏짚을 쌓아 꼭대기를 묶었다. 허리에 새끼줄 한 바퀴. 헤치면 무너진다. */
import type { PropRig } from '../api';
import { R, begin, pw, vary } from './_prop';

const rig: PropRig = {
  w: 54,
  h: 42,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake, 1.3);
    const W = pw(kit, 40);
    const lean = (vary(kit, seed, 1) - 0.5) * 5;
    const heap = kit.blob([-26, 6.6, -23.6, -10, -13.6 + lean * 0.5, -27, -3 + lean, -35.6, 3 + lean, -35.6, 13.6 + lean * 0.5, -27, 23.6, -10, 26, 6.6, 12, 8.4, -12, 8.4], 0.45);
    // 꼭지: 묶은 짚이 사방으로 뻗는다
    const top = kit.poly([-2.6 + lean, -34, -6 + lean, -41, -1.6 + lean, -38.6, 0.6 + lean, -43, 2.6 + lean, -38.6, 6.6 + lean, -40.6, 2.8 + lean, -34]);
    kit.group(g, [{ path: top, fill: R.strawLit }, { path: heap, fill: R.straw, shade: R.strawShade, shadeDx: 3.4, shadeDy: -3 }], W);
    kit.clipped(g, heap, () => {
      // 짚의 결: 꼭대기에서 흘러내린다
      for (let i = 0; i < 13; i++) {
        const u = (i + 0.5) / 13;
        const x0 = lean + (u - 0.5) * 8;
        const x1 = (u - 0.5) * 58;
        const y0 = -33 + vary(kit, seed, 10 + i) * 9;
        const y1 = y0 + 12 + vary(kit, seed, 30 + i) * 14;
        const f = (y: number): number => x0 + (x1 - x0) * ((y + 34) / 42);
        kit.stroke(g, [f(y0), y0, f((y0 + y1) / 2) + 0.6, (y0 + y1) / 2, f(y1), y1], 1.2, 0.4, { color: i % 3 === 0 ? R.strawLit : R.strawShade, seed: seed + i, wobble: 0.4 });
      }
      // 새끼줄
      kit.stroke(g, [-27, -11, -10, -8.4, 10, -8.4, 27, -11], 2.6, 2.6, { color: R.strawShade, profile: 'even', seed, wobble: 0.2 });
      kit.dashes(g, [-27, -11, -10, -8.4, 10, -8.4, 27, -11], 1.5, 2.2, 1.8, { color: R.strawLit, seed });
    });
    // 밑동에 흩어진 지푸라기
    for (let i = 0; i < 4; i++) {
      const x = -24 + vary(kit, seed, 60 + i) * 48;
      kit.stroke(g, [x, 8, x + (vary(kit, seed, 70 + i) - 0.5) * 9, 10.6], 1.2, 0.4, { color: R.strawLit, smooth: false, seed: i });
    }
    g.restore();
  },
};

export default rig;
