/** 포장마차. 바퀴 달린 좌판에 줄무늬 천막을 쳤다. 솥에서 김이 오르고 처마에 등 하나가 달렸다. 부서지지 않는다. */
import { P } from '../../palette';
import type { PropRig } from '../api';
import type { Part } from '../kit';
import { R, begin, pw, vary } from './_prop';

const TARP = '#b8674a';
const TARP_SHADE = '#8a4634';
const TARP_PALE = '#e3d3b0';

const rig: PropRig = {
  w: 154,
  h: 92,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake, 0.35);
    const W = pw(kit, 90);
    if (vary(kit, seed, 1) < 0.5) g.scale(-1, 1);
    // 뒤쪽 기둥과 안쪽 어둠
    g.fillStyle = '#151a28';
    g.fillRect(-66, -66, 132, 44);
    // 좌판 위의 것들: 솥, 꼬치통, 사발
    const pot = kit.blob([-40, -26, -42, -37, -34, -41, -22, -41, -14, -37, -16, -26], 0.4);
    const jar = kit.poly([8, -26, 7, -38, 17, -38, 16, -26]);
    kit.group(
      g,
      [
        { path: pot, fill: R.iron, shade: R.ironDark, shadeDx: 2, shadeDy: -2 },
        { path: kit.poly([-45, -39.4, -11, -39.4, -11, -37, -45, -37]), fill: R.ironLit },
        { path: jar, fill: R.onggi, shade: R.onggiShade, shadeDx: 1.6, shadeDy: -1.6 },
        { path: kit.blob([30, -26, 28.6, -30.6, 43.4, -30.6, 42, -26], 0.3), fill: P.paperLit },
      ],
      W * 0.8,
    );
    for (const [x, h] of [[9.6, 9], [12, 11.6], [14.4, 8]] as const) kit.cased(g, [x, -38, x + (x - 12) * 0.5, -38 - h], 0.9, R.cut, 0.6);
    // 김
    for (const [x, y, r] of [[-30, -47, 3.6], [-25, -53.6, 3], [-31, -59, 2.2]] as const) {
      g.fillStyle = 'rgba(233,223,200,0.42)';
      g.fill(kit.circle(x, y, r));
    }
    // 좌판과 바퀴
    const counter = kit.poly([-69, -26.6, 69, -26.6, 66, 9.4, -66, 9.4]);
    const wheels: Part[] = [];
    for (const x of [-46, 46]) wheels.push({ path: kit.circle(x, 15.6, 10.4), fill: R.woodDark });
    kit.group(g, wheels, W);
    for (const x of [-46, 46]) {
      g.fillStyle = R.wood;
      g.fill(kit.circle(x, 15.6, 7.4));
      g.fillStyle = R.woodDark;
      g.fill(kit.circle(x, 15.6, 2.2));
    }
    kit.group(g, [{ path: counter, fill: R.wood, shade: R.woodShade, shadeDx: 0, shadeDy: -17 }], W);
    kit.clipped(g, counter, () => {
      g.fillStyle = R.woodLit;
      g.fill(kit.poly([-69, -26.6, 69, -26.6, 68.4, -22.4, -68.4, -22.4]));
      for (const x of [-34, 0, 34]) kit.stroke(g, [x, -22, x + 0.6, 9], 0.9, 0.9, { color: R.woodDark, smooth: false, profile: 'even', seed: x, wobble: 0.3 });
    });
    // 기둥 넷 가운데 앞의 둘
    const poles: Part[] = [];
    for (const x of [-64, 64]) poles.push({ path: kit.poly([x - 1.9, -68, x + 1.9, -68, x + 1.9, -24, x - 1.9, -24]), fill: R.woodLit });
    kit.group(g, poles, W * 0.85);
    // 천막: 줄무늬 지붕과 물결진 드림
    const roof = kit.poly([-77, -64.6, -62, -87, 62, -87, 77, -64.6]);
    const drop: number[] = [-77, -64.6];
    for (let i = 0; i <= 14; i++) drop.push(-77 + i * 11, i % 2 ? -53.6 : -57.6);
    drop.push(77, -64.6);
    const valance = kit.blob(drop, 0.35);
    kit.group(g, [{ path: valance, fill: TARP_SHADE }, { path: roof, fill: TARP, shade: TARP_SHADE, shadeDx: 0, shadeDy: -9 }], W);
    for (const path of [roof, valance]) {
      kit.clipped(g, path, () => {
        g.fillStyle = TARP_PALE;
        for (let i = -3; i <= 3; i += 2) g.fill(kit.poly([i * 22 - 9, -52, i * 22 + 9, -52, i * 18 + 7.4, -88, i * 18 - 7.4, -88]));
        g.fillStyle = 'rgba(21,17,15,0.16)';
        g.fillRect(-80, -66, 160, 13);
      });
    }
    // 처마에 단 등
    kit.cased(g, [52, -57, 52, -51], 0.7, R.cord, 0.5);
    const lamp = kit.blob([48.4, -51, 55.6, -51, 57.4, -45, 55.6, -39, 48.4, -39, 46.6, -45], 0.4);
    g.fillStyle = 'rgba(255,210,122,0.22)';
    g.fill(kit.circle(52, -45, 13));
    kit.group(g, [{ path: lamp, fill: P.dawn, shade: P.persimmon, shadeDx: 1.6, shadeDy: -2 }], W * 0.7);
    g.fillStyle = P.dawnHot;
    g.fill(kit.ellipse(51.4, -45, 1.7, 3));
    g.fillStyle = R.woodDark;
    g.fillRect(48.6, -52, 6.8, 1.6);
    g.fillRect(48.6, -39.4, 6.8, 1.6);
    g.restore();
  },
};

export default rig;
