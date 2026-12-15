/**
 * 새끼 족제비. 어미(족제비 리그)를 줄인 것이 아니라 새끼답게 다시 그렸다:
 * 머리가 몸의 절반이고 다리는 짧다. 머리띠 대신 목에 옥 구슬 하나.
 * recoil(물 때)에 머리가 앞으로 튀어나가며 입이 벌어진다.
 */
import { P } from '../../palette';
import type { AllyRig } from '../api';
import type { Part } from '../kit';
import { clamp01, dotEye, lerp, step, tube } from '../creatures/_body';

const FUR = '#b4c0d4';
const FUR_SHADE = '#8794ad';
const FUR_FAR = '#6c7892';
const BIB = '#f1f4f7';
const TIP = '#4c566e';
const W = 1.35;

const rig: AllyRig = {
  height: 14,
  draw(g, pose, kit) {
    const t = pose.t;
    const run = clamp01(pose.move);
    const bite = clamp01(pose.recoil);
    const ph = t * 4.4 * Math.PI * 2;
    const hop = -Math.abs(Math.sin(ph)) * 1.4 * run;
    const arch = Math.sin(ph + 0.6) * run;
    const [hs, hl] = step(ph, 2.6 * run, 1.8 * run);
    const [fs, fl] = step(ph + Math.PI * 0.9, 2.4 * run, 1.6 * run);
    const breath = Math.sin(t * 3.1) * 0.2;
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';

    // 먼 쪽 다리
    kit.group(
      g,
      [
        { path: kit.limb(-3.6, -3.4 + hop, 1.2, -3.2 - hs, -0.9 - hl * 0.6, 0.9), fill: FUR_FAR },
        { path: kit.limb(3.2, -3.6 + hop, 1.1, 4 - fs, -0.9 - fl * 0.6, 0.85), fill: FUR_FAR },
      ],
      W * 0.85,
    );

    // 꼬리: 위로 말려 선다. 끝이 어둡다
    const sway = Math.sin(t * (2.6 + 5 * run)) * (0.5 + 0.6 * run);
    const tail = [-5.6, -4.4 + hop, -8.4, -5.6 + hop, -9.6 + sway * 0.4, -9 + hop, -7.8 + sway, -12 + hop];
    const tailPath = tube(kit, tail, (u) => 1.5 + 0.5 * Math.sin(u * Math.PI) - 0.7 * u * u);
    kit.group(g, [{ path: tailPath, fill: FUR, shade: FUR_SHADE, shadeDx: 0.6, shadeDy: -0.2 }], W);
    kit.clipped(g, tailPath, () => {
      g.fillStyle = TIP;
      g.fill(kit.circle(tail[6]!, tail[7]!, 2.4));
    });

    // 몸통과 가까운 다리
    const body = tube(kit, [-4.6, -3.8 + hop, -0.6, -5 - arch * 1.1 + hop + breath, 3.4, -4.6 + hop], (u) => lerp(3, 2.6, u));
    kit.group(
      g,
      [
        { path: kit.limb(-4.2, -3.2 + hop, 1.5, -4 + hs, -0.9 + hl, 1), fill: FUR },
        { path: kit.limb(3.6, -3.2 + hop, 1.3, 4.6 + fs, -0.9 + fl, 0.95), fill: FUR },
        { path: body, fill: FUR, shade: FUR_SHADE, shadeDx: 0.5, shadeDy: -1.1 },
      ],
      W,
    );
    kit.clipped(g, body, () => {
      g.fillStyle = BIB;
      g.fill(kit.blob([5.6, -5.4 + hop, 6.4, -1.6 + hop, 1.6, -1.4 + hop, 3, -3.6 + hop]));
    });

    // 머리: 크고 둥글다. 물 때 앞으로 튄다
    const lunge = bite * bite * 2.6;
    const hx = 5.6 + lunge;
    const hy = -8.4 + hop * 0.8 + breath - lunge * 0.3;
    g.save();
    g.translate(hx, hy);
    g.rotate(-0.08 + Math.sin(pose.aim) * 0.12 - bite * 0.12);
    const head = kit.blob([-3.9, 0.2, -3, -3, 0.2, -3.9, 3.2, -2.6, 5.4, 0.1, 3.6, 2.5, 0.2, 3.2, -2.9, 2.5], 0.5);
    const parts: Part[] = [
      { path: kit.circle(0.6, -3.8, 1.5), fill: FUR_FAR },
      { path: kit.circle(-2.2, -3.2, 1.75), fill: FUR },
      { path: head, fill: FUR, shade: FUR_SHADE, shadeDx: 0.7, shadeDy: -1 },
    ];
    kit.group(g, parts, W);
    kit.clipped(g, head, () => {
      g.fillStyle = BIB;
      g.fill(kit.blob([1.4, 0.6, 5.8, -0.2, 4.2, 3.4, 0, 4.2, -2.6, 2.8]));
    });
    g.fillStyle = FUR_SHADE;
    g.fill(kit.circle(-2.2, -3.1, 0.8));
    g.fillStyle = P.ink;
    g.fill(kit.ellipse(5.1, -0.2, 0.9, 0.75));
    if (bite > 0.15) {
      // 벌린 입
      g.fill(kit.poly([5, 0.9, 2.4, 1.1, 3.9, 1.1 + 2 * bite]));
    } else {
      kit.stroke(g, [4.6, 0.9, 3.6, 1.6, 2.6, 1.3], 0.5, 0.35, { color: P.ink, wobble: 0.1 });
    }
    const blink = (t * 0.33 + 0.4) % 1 < 0.04;
    if (blink) kit.stroke(g, [0.5, -0.6, 1.5, -0.2, 2.5, -0.6], 0.6, 0.6, { color: P.ink, profile: 'even', wobble: 0 });
    else dotEye(g, 1.5, -0.6, 1.05);
    g.restore();

    // 목의 옥 구슬
    kit.group(g, [{ path: kit.circle(3.9 + lunge * 0.5, -5.2 + hop + breath, 1), fill: P.jade }], W * 0.7);
    g.restore();
  },
};

export default rig;
