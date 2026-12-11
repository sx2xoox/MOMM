/**
 * 동채(차전놀이). 통나무 둘을 ㅅ 꼴로 엮은 틀을 새끼 족제비 넷이 머리에 이고 달리고,
 * 앞으로 치켜든 꼭대기에 대장 족제비 하나가 서서 옥빛 깃발을 쥐었다.
 * 옆에서 보면 뒤가 낮고 앞이 솟은 긴 나무 하나와 그 밑의 다리 여덟이다 — 닭 떼 사이로 밀고 들어가는 쐐기로 읽힌다.
 * recoil(들이받을 때)에 앞머리가 들리며 대장이 뒤로 젖혀지고, 앞에서 흙먼지가 인다.
 */
import { P } from '../../palette';
import type { AllyRig } from '../api';
import type { Part } from '../kit';
import { clamp01, dotEye, lerp, step, tube } from '../creatures/_body';

const WOOD = '#a08b72';
const WOOD_SHADE = '#74624f';
const WOOD_FAR = '#62564a';
const FUR = '#b4c0d4';
const FUR_SHADE = '#8794ad';
const FUR_FAR = '#6c7892';
const BAND = '#1d2b4a';
const W = 1.4;

/** 메는 족제비 넷의 자리(x)와 걸음 어긋남 */
const CARRIERS: readonly (readonly [number, number])[] = [
  [-21, 0],
  [-12.5, Math.PI * 0.55],
  [-4, Math.PI * 1.1],
  [4.5, Math.PI * 1.6],
];

const rig: AllyRig = {
  height: 36,
  draw(g, pose, kit) {
    const t = pose.t;
    const run = clamp01(pose.move);
    const ram = clamp01(pose.recoil);
    const k = ram * (2 - ram);
    const ph = t * (1.4 + 3.4 * run) * Math.PI * 2;
    const jog = Math.sin(ph * 2) * 0.6 * run;
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';

    // 들이받으면 뒤를 축으로 앞머리가 들린다
    g.translate(-24, 0);
    g.rotate(-0.11 * k);
    g.translate(24, 0);

    const by = -13.6 + jog;
    // ── 먼 쪽 통나무 ──
    const far = tube(kit, [-26, by - 2.2, 4, by - 2.2, 20.6, -25.4 + jog], (u) => lerp(1.7, 1.5, u), 3);
    kit.group(g, [{ path: far, fill: WOOD_FAR }], W);

    // ── 메는 족제비 넷: 몸과 다리. 머리 위에 통나무가 얹힌다 ──
    const carrier = (x: number, off: number): void => {
      const [s0, l0] = step(ph + off, 2.4 * run + 0.15, 1.8 * run);
      const [s1, l1] = step(ph + off + Math.PI, 2.4 * run + 0.15, 1.8 * run);
      const bob = -Math.abs(Math.sin(ph + off)) * 0.9 * run;
      kit.group(g, [{ path: kit.limb(x - 0.6, -4.6 + bob, 1.1, x - 0.8 + s1, -0.9 + l1 * 0.6, 0.85), fill: FUR_FAR }], W * 0.85);
      // 통나무는 어깨에 얹고, 머리는 그 밑에서 앞으로 내민다 (머리가 통나무 먹 테에 가리면 다리만 남아 빗으로 읽힌다)
      const body = tube(kit, [x - 1.4, -4.4 + bob, x + 0.2, -7.4 + bob, x + 1, -9.6 + bob], (u) => lerp(2.4, 2.1, u), 3);
      const head = kit.circle(x + 3.3, -8.4 + bob, 2.15);
      const parts: Part[] = [
        { path: kit.limb(x - 0.4, -4.4 + bob, 1.2, x - 0.2 + s0, -0.9 + l0 * 0.6, 0.9), fill: FUR },
        { path: body, fill: FUR, shade: FUR_SHADE, shadeDx: 0.6, shadeDy: -0.4 },
        // 통나무를 받친 앞발
        { path: kit.limb(x + 0.8, -8.4 + bob, 0.85, x + 2, by + 1.5, 0.75), fill: FUR },
        { path: kit.circle(x + 2.1, -10.2 + bob, 0.95), fill: FUR_SHADE },
        { path: head, fill: FUR, shade: FUR_SHADE, shadeDx: 0.5, shadeDy: -0.5 },
      ];
      kit.group(g, parts, W);
      kit.clipped(g, head, () => {
        g.fillStyle = '#f1f4f7';
        g.fill(kit.ellipse(x + 4.9, -7.6 + bob, 1.6, 1.25));
      });
      dotEye(g, x + 4.1, -8.9 + bob, 0.6, P.ink, null);
    };
    for (const [x, off] of CARRIERS) carrier(x, off);

    // ── 가까운 통나무와 엮은 새끼줄 ──
    const near = tube(kit, [-27, by, 4, by, 21.4, -24.6 + jog], (u) => lerp(2, 1.7, u), 3);
    kit.group(g, [{ path: near, fill: WOOD, shade: WOOD_SHADE, shadeDx: 0, shadeDy: -1.2 }], W);
    // 나뭇결과 잘린 뒤끝
    g.fillStyle = WOOD_SHADE;
    g.fill(kit.ellipse(-27, by, 0.9, 1.7));
    kit.stroke(g, [-22, by - 0.3, -10, by - 0.5], 0.5, 0.3, { color: WOOD_SHADE, smooth: false, wobble: 0.2, seed: 3 });
    kit.stroke(g, [-2, by + 0.6, 8, by + 0.2], 0.5, 0.3, { color: WOOD_SHADE, smooth: false, wobble: 0.2, seed: 7 });
    // 묶은 자리: 꼭대기와 허리에 옥빛 줄
    const wrap = (x: number, y: number, a: number): void => {
      for (let i = -1; i <= 1; i++) {
        const ox = Math.cos(a) * i * 1.1;
        const oy = Math.sin(a) * i * 1.1;
        kit.cased(g, [x + ox - Math.sin(a) * 2.4, y + oy + Math.cos(a) * 2.4 - 2.6, x + ox + Math.sin(a) * 2.4, y + oy - Math.cos(a) * 2.4 + 2.6], 0.9, P.celadon, 0.45);
      }
    };
    wrap(-8, by - 1, 0);
    wrap(18.4, -22.4 + jog, -0.6);

    // ── 꼭대기의 대장: 머리띠를 맨 족제비. 깃발을 쥐고 앞을 본다 ──
    const lean = -0.2 * k + Math.sin(t * 2.4) * 0.04;
    g.save();
    g.translate(15.4, -21.4 + jog);
    g.rotate(lean);
    const flutter = Math.sin(t * (6 + 6 * run)) * (0.7 + 0.8 * run);
    // 깃대와 깃발
    kit.cased(g, [3.4, -4.6, 3.9, -26.8], 0.7, WOOD, 0.45);
    // 세모 깃: 장대 끝에서 뒤로 나부낀다 (머리와 떨어지게 높이 단다)
    const flag = kit.blob([3.9, -26.4, -1.4, -25.4 + flutter * 0.5, -6.8, -23.6 + flutter, -1.6, -21.4 + flutter * 0.6, 3.9, -19.8], 0.35);
    kit.group(g, [{ path: flag, fill: P.jade, shade: '#3c9a82', shadeDx: 0, shadeDy: -1 }], W * 0.8);
    // 몸
    const lb = tube(kit, [-0.8, -0.4, -0.2, -4.6, 0.6, -8.2], (u) => lerp(2.4, 2.1, u), 3);
    const lhead = kit.blob([-2, -10.4, -1.2, -12.8, 1.2, -13.2, 3.6, -11.6, 3.9, -9.6, 1.8, -8.4, -0.8, -8.6], 0.5);
    const parts: Part[] = [
      { path: kit.limb(-0.8, -1, 1.1, -2.2, 0.6, 0.9), fill: FUR_FAR },
      { path: kit.limb(0, -1, 1.2, 1.4, 0.6, 0.95), fill: FUR },
      { path: lb, fill: FUR, shade: FUR_SHADE, shadeDx: 0.6, shadeDy: -0.4 },
      { path: kit.circle(-1.2, -12.4, 1.1), fill: FUR_SHADE },
      { path: lhead, fill: FUR, shade: FUR_SHADE, shadeDx: 0.5, shadeDy: -0.6 },
      { path: kit.limb(0.6, -6.6, 0.85, 3.4, -9 + k * 2, 0.8), fill: FUR },
    ];
    kit.group(g, parts, W);
    kit.clipped(g, lhead, () => {
      g.fillStyle = '#f1f4f7';
      g.fill(kit.ellipse(3.2, -9.4, 1.7, 1.3));
      g.fillStyle = BAND;
      g.fill(kit.poly([-2.4, -11.6, 4.4, -11.2, 4.4, -10.2, -2.4, -10.4]));
    });
    // 머리띠 꼬리 둘
    for (let i = 0; i < 2; i++) {
      const pts: number[] = [];
      for (let j = 0; j <= 3; j++) {
        const u = j / 3;
        pts.push(-2 - u * (3.6 + 2 * run), -10.8 + i * 0.9 + u * (1.4 - run) + Math.sin(t * 9 - u * 3 + i) * u * 0.8);
      }
      kit.group(g, [{ path: kit.ribbon(pts, 0.9, 0.5), fill: BAND }], W * 0.5);
    }
    dotEye(g, 2.3, -10.4, 0.6, P.ink, null);
    g.restore();

    // 들이받은 자리: 앞에서 흙먼지 둘
    if (ram > 0.05) {
      g.fillStyle = kit.alpha(P.ash, 0.7 * ram);
      const u = 1 - ram;
      g.fill(kit.circle(24 + u * 5, -3 - u * 3, 2.6 * ram + 0.6));
      g.fill(kit.circle(21 + u * 3, -1 - u * 1.5, 2 * ram + 0.4));
    }
    g.restore();
  },
};

export default rig;
