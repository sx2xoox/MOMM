/** 모이통. 다리 달린 긴 나무 구유에 낟알이 수북하다. 부수면 낟알이 쏟아진다. */
import { P } from '../../palette';
import type { PropRig } from '../api';
import { R, begin, pw, vary } from './_prop';

const rig: PropRig = {
  w: 62,
  h: 22,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake);
    const W = pw(kit, 24);
    // 낟알 더미: 구유 위로 올라온다
    const heap: number[] = [-25, -12];
    for (let i = 0; i <= 6; i++) heap.push(-24 + i * 8, -15.6 - Math.sin((i / 6) * Math.PI) * (3 + vary(kit, seed, i) * 3.4));
    heap.push(25, -12);
    const grain = kit.blob(heap, 0.5);
    const feet = kit.poly([-24, 2, -17, 2, -16.4, 8, -24.6, 8]);
    const feet2 = kit.poly([17, 2, 24, 2, 24.6, 8, 16.4, 8]);
    const box = kit.poly([-30, -14.6, 30, -14.6, 26.6, 4.6, -26.6, 4.6]);
    kit.group(g, [{ path: grain, fill: P.gardenia }, { path: feet, fill: R.plankShade }, { path: feet2, fill: R.plankShade }, { path: box, fill: R.plank, shade: R.plankShade, shadeDx: 0, shadeDy: -8.4 }], W);
    kit.clipped(g, grain, () => {
      kit.speckles(g, grain, [-26, -24, 26, -12], { color: P.gardeniaLit, gap: 3.2, width: 0.8, seed: seed + 3, density: 0.6 });
    });
    kit.clipped(g, box, () => {
      // 널 이음매와 못
      kit.stroke(g, [-30, -5, 0, -4.4, 30, -5], 0.8, 0.8, { color: R.plankShade, profile: 'even', seed, wobble: 0.3 });
      g.fillStyle = R.woodDark;
      for (const x of [-25, 25]) for (const y of [-10.4, -0.6]) g.fill(kit.circle(x * (y < -5 ? 1 : 0.93), y, 0.8));
      // 윗전
      g.fillStyle = R.cut;
      g.fill(kit.poly([-30, -14.6, 30, -14.6, 29.4, -12.4, -29.4, -12.4]));
    });
    g.restore();
  },
};

export default rig;
