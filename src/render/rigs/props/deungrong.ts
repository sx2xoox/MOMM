/** 등롱. 가는 장대 끝 갈고리에 종이 등을 걸었다. 누런 불빛이 닭의 골목을 밝힌다. 부서지지 않는다. */
import { P } from '../../palette';
import type { PropRig } from '../api';
import { R, begin, pw, tube, vary } from './_prop';

const rig: PropRig = {
  w: 20,
  h: 46,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake, 0.8);
    const W = pw(kit, 30);
    const side = vary(kit, seed, 1) < 0.5 ? -1 : 1;
    g.scale(side, 1);
    // 받침돌과 장대
    kit.group(g, [{ path: kit.blob([-5.6, 3.4, -4, -2.6, 4, -2.6, 5.6, 3.4], 0.3), fill: R.stone, shade: R.stoneShade, shadeDx: 1.4, shadeDy: -1 }], W);
    const pole = tube(kit, [0, -1, 0.4, -22, -0.4, -41, 2.6, -44.6, 6.6, -43], (u) => 1.6 - u * 0.5);
    kit.group(g, [{ path: pole, fill: R.woodDark }], W * 0.9);
    // 등: 흔들리면 따로 논다
    g.translate(6.6, -42.6);
    g.rotate(Math.sin(seed * 3 + shake * 30) * shake * 0.5 + (vary(kit, seed, 2) - 0.5) * 0.12);
    kit.cased(g, [0, 0, 0, 3], 0.6, R.cord, 0.45);
    g.fillStyle = 'rgba(255,210,122,0.2)';
    g.fill(kit.circle(0, 10, 11.6));
    const paper = kit.blob([-3.3, 3.6, 3.3, 3.6, 5, 10, 3.3, 16.4, -3.3, 16.4, -5, 10], 0.4);
    kit.group(
      g,
      [
        { path: paper, fill: P.dawn, shade: P.persimmon, shadeDx: 1.7, shadeDy: -2.2 },
        { path: kit.poly([-3.6, 2.6, 3.6, 2.6, 3.6, 4.4, -3.6, 4.4]), fill: R.woodDark },
        { path: kit.poly([-3.6, 15.6, 3.6, 15.6, 3.6, 17.4, -3.6, 17.4]), fill: R.woodDark },
      ],
      W * 0.85,
    );
    g.fillStyle = P.dawnHot;
    g.fill(kit.ellipse(-0.6, 10, 1.8, 3.6));
    kit.cased(g, [0, 17.4, 0.4, 21.4], 0.9, P.cinnabar, 0.45);
    g.restore();
  },
};

export default rig;
