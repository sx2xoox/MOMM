/**
 * 사자탈(탈춤의 비기). 둘이 뒤집어쓴 사자: 앞사람이 큰 탈을 들고 뒷사람이 허리를 굽혀 몸을 이룬다.
 * 그림자빛 천 몸에 흰 갈기가 덥수룩하고, 탈은 퉁방울눈에 아래턱이 따로 논다. 다리는 넷이고 흰 바지를 입었다.
 * 가만있어도 입을 벌렸다 닫는다. recoil(물 때)에 머리를 앞으로 내밀며 크게 문다.
 */
import { P } from '../../palette';
import type { AllyRig } from '../api';
import type { Part } from '../kit';
import { clamp01, lerp, step, tube } from '../creatures/_body';

const CLOTH = P.shade;
const CLOTH_SHADE = '#5a55b0';
const CLOTH_FAR = '#4a4596';
const MANE = P.white;
const MANE_SHADE = '#c9cbe6';
const MASK = '#9c97ec';
const MASK_SHADE = '#6f6acb';
const TROUSER = '#e4e7f1';
const TROUSER_FAR = '#aeb3c8';
const SHOE = '#1d2b4a';
const W = 1.55;

const rig: AllyRig = {
  height: 30,
  draw(g, pose, kit) {
    const t = pose.t;
    const run = clamp01(pose.move);
    const bite = clamp01(pose.recoil);
    const kb = bite * (2 - bite);
    const ph = t * (1.6 + 2.6 * run) * Math.PI * 2;
    const hop = -Math.abs(Math.sin(ph)) * (0.6 + 1.4 * run);
    // 늘 씰룩이는 턱: 천천히 벌렸다 닫고, 물 때 크게
    const chew = 0.5 + 0.5 * Math.sin(t * 3.4);
    const jaw = lerp(0.12 + 0.3 * chew, 0.95, kb);
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';

    // ── 다리: 뒷사람 둘(뒤), 앞사람 둘(앞). 먼 다리는 어둡게 ──
    const legPart = (hx: number, phase: number, near: boolean): Part[] => {
      const [dx, dy] = step(ph + phase, 2.6 * run + 0.3, 2.2 * run + 0.2);
      const fill = near ? TROUSER : TROUSER_FAR;
      return [
        { path: kit.limb(hx, -9 + hop, 2.2, hx + dx, -1.6 + dy, 1.7), fill },
        { path: kit.ellipse(hx + dx + 1.2, -0.9 + dy, 2.2, 1.2), fill: SHOE },
      ];
    };
    kit.group(g, [...legPart(-9.5, Math.PI, false), ...legPart(4.5, 0, false)], W * 0.9);

    // ── 몸: 등이 굽은 천 한 장. 뒤에 술 달린 꼬리 ──
    const sway = Math.sin(ph * 0.5) * 0.6;
    const back = kit.blob(
      [-14.6, -9 + hop, -15.6, -15.6 + hop, -10.4, -20.6 + hop + sway, -2, -22.2 + hop, 6.6, -21 + hop - sway, 9.4, -13.4 + hop, 6, -8.2 + hop, -4, -7.4 + hop],
      0.5,
    );
    const tailPts = [-14.4, -15 + hop, -18.4, -17.6 + hop + sway, -19.6 + Math.sin(t * 5) * 0.8, -21.6 + hop];
    const tail = tube(kit, tailPts, (u) => lerp(1.6, 0.8, u));
    kit.group(
      g,
      [
        { path: tail, fill: CLOTH_FAR },
        { path: kit.circle(tailPts[4]!, tailPts[5]!, 2.2), fill: MANE },
        { path: back, fill: CLOTH, shade: CLOTH_SHADE, shadeDx: 0, shadeDy: -2.4 },
      ],
      W,
    );
    // 천의 무늬: 등줄기에 흰 털 다발, 옆구리에 둥근 점 셋
    kit.clipped(g, back, () => {
      g.fillStyle = CLOTH_FAR;
      for (const [x, y] of [[-9, -13], [-3.4, -15.6], [2.2, -13.6]] as const) g.fill(kit.ellipse(x, y + hop, 2.1, 1.5));
      g.fillStyle = MANE;
      for (let i = 0; i < 6; i++) {
        const x = -13 + i * 3.4;
        const y = -20.4 + hop + Math.abs(i - 3) * 0.5 + (i === 0 ? 3 : 0);
        g.fill(kit.blob([x - 1.8, y + 0.6, x - 0.6, y - 1.4 + Math.sin(t * 6 + i) * 0.4, x + 1.4, y - 1, x + 1.6, y + 1.2], 0.6));
      }
    });

    // 앞 다리
    kit.group(g, [...legPart(-6.5, 0, true), ...legPart(7.5, Math.PI, true)], W * 0.9);

    // ── 머리: 갈기에 둘러싸인 큰 탈. 물 때 앞으로 나온다 ──
    g.save();
    g.translate(10 + kb * 4.5, -17 + hop * 1.1 - kb * 1.2);
    g.rotate(-0.06 + Math.sin(t * 1.7) * 0.05 - kb * 0.18);
    // 갈기: 탈 뒤로 퍼진 흰 술
    const mane: number[] = [];
    const tufts = 11;
    for (let i = 0; i < tufts; i++) {
      const a = Math.PI * 0.55 + (i / (tufts - 1)) * Math.PI * 1.25;
      const r = (i % 2 ? 8.6 : 10.8) + Math.sin(t * 7 + i * 1.3) * 0.5 * (0.4 + run);
      mane.push(Math.cos(a) * r - 1.2, Math.sin(a) * r + 0.4);
    }
    const maneP = kit.blob(mane, 0.35);
    // 윗머리: 눈과 코가 있는 둥근 탈. 아래턱은 따로
    const upper = kit.blob([-6.6, 0.8, -6.2, -5.2, -1.4, -7.6, 4.6, -6.6, 8.6, -2.6, 9.2, 1.4, 2, 1.8], 0.5);
    // 아래턱: 귀밑(1.2, 1.6)을 축으로 벌어진다
    const lowerT = kit.blob(kit.place([-5.4, -0.6, 7.6, -0.4, 6.8, 3.4, 1.4, 4.6, -4.4, 3], 1.2, 1.6, jaw * 0.6), 0.5);
    const mouth = kit.blob([-3.6, 0.4, 8.2, 0.2, 7.4, 1.4 + jaw * 4.6, 1.2, 2.6 + jaw * 4.2, -3, 1.8], 0.5);
    kit.group(
      g,
      [
        { path: maneP, fill: MANE, shade: MANE_SHADE, shadeDx: -1.4, shadeDy: -1 },
        { path: mouth, fill: P.ink },
        { path: lowerT, fill: MASK, shade: MASK_SHADE, shadeDx: 0, shadeDy: -1.4 },
        { path: upper, fill: MASK, shade: MASK_SHADE, shadeDx: 0.4, shadeDy: -1.6 },
      ],
      W,
    );
    // 이: 위아래 흰 송곳니
    g.fillStyle = MANE;
    g.fill(kit.poly([6.4, 1.2, 7.6, 1.1, 7, 3]));
    g.fill(kit.poly([2.4, 1.6, 3.6, 1.5, 3, 3.2]));
    g.fill(kit.poly([5.6, 2.9 + jaw * 4.3, 6.8, 2.7 + jaw * 4.4, 6.3, 1.4 + jaw * 4.2]));
    // 눈썹: 흰 털 한 줌
    kit.group(g, [{ path: kit.blob([-1.8, -4.6, 0.4, -7.8, 5.6, -7.6, 6.2, -5.2, 2, -4.6], 0.55), fill: MANE }], W * 0.75);
    // 퉁방울눈: 흰자에 먹 눈동자, 옥빛 테
    kit.group(g, [{ path: kit.circle(3.6, -3.2, 2.5), fill: P.white }], W * 0.75);
    g.strokeStyle = P.jade;
    g.lineWidth = 0.7;
    g.beginPath();
    g.arc(3.6, -3.2, 1.75, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = P.ink;
    g.fill(kit.circle(4.3 + kb * 0.4, -3.1, 1.05));
    // 코: 뭉툭한 주먹코
    kit.group(g, [{ path: kit.ellipse(8.4, -1.4, 1.8, 1.4, 0.3), fill: MASK_SHADE }], W * 0.7);
    g.restore();

    // 문 순간: 이빨 앞에서 튀는 먹 방울
    if (bite > 0.05) {
      g.fillStyle = kit.alpha(P.violet, 0.9 * bite);
      for (let i = 0; i < 3; i++) {
        const u = 1 - bite;
        g.fill(kit.circle(22 + u * (4 + i * 2), -15 + (i - 1) * 3 - u * 2, 1.2 - i * 0.2));
      }
    }
    g.restore();
  },
};

export default rig;
