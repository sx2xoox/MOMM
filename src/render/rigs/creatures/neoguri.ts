/**
 * 너구리. 둥글다. 눈에 검은 탈을 쓴 듯하고 다리는 짧고 검다.
 * 쪽빛 보따리를 등에 졌다 — 매듭만 옥빛이다. 달리면 보따리가 따로 논다.
 */
import { P } from '../../palette';
import type { CreatureRig } from '../api';
import type { Part } from '../kit';
import { INK_W, arm, dotEye, enter, eyeMark, gust, handIn, ink, leg, motion, step, tube } from './_body';
import type { MotionSpec } from './_body';

const FUR = '#958f84';
const FUR_SHADE = '#716b62';
const PALE = '#e4dfd2';
const DARK = '#2e2b2a';
const DARK_FAR = '#1f1d1d';
const CLOTH = '#3b5788';
const CLOTH_SHADE = '#263b63';
const CLOTH_LIT = '#5676ac';

const HAND = { x: 12, y: -9.5 };
const SPEC: MotionSpec = { freq: 3.3, lie: { kind: 'flip', top: 17.5 }, hand: HAND, seed: 6 };

const rig: CreatureRig = {
  height: 28,
  hand: HAND,
  draw(g, pose, kit) {
    const m = motion(pose, SPEC);
    const { run, ph, dash, t } = m;
    const out = m.downed;
    const limp = out ? 1 : 0;

    // 쓰러지면 보따리는 곁에 굴러떨어진다
    const bundle = (x: number, y: number, rot: number): void => {
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      const sack = kit.blob([-6.6, 0.6, -5.4, -4.6, 0, -6.4, 5.6, -4.4, 6.6, 0.8, 3.6, 4.6, -3.4, 4.8], 0.55);
      const earA = kit.blob([-1.4, -5.4, -4.6, -9.6, -0.2, -7.6], 0.35);
      const earB = kit.blob([0.6, -5.6, 3.6, -10, 2.6, -5.6], 0.35);
      kit.group(g, [{ path: earA, fill: CLOTH_SHADE }, { path: earB, fill: CLOTH }, { path: sack, fill: CLOTH, shade: CLOTH_SHADE, shadeDx: 1.2, shadeDy: -1.5 }], INK_W);
      // 보자기 주름과 옥빛 매듭
      ink(g, kit, [-1, -5, -3.4, -1.6, -3, 2.6], 0.8, 0.3, CLOTH_SHADE, 3);
      ink(g, kit, [1.4, -5, 3.6, -1.2], 0.8, 0.3, CLOTH_LIT, 4);
      kit.group(g, [{ path: kit.circle(0.3, -5.8, 1.5), fill: P.jade }], INK_W * 0.6);
      g.restore();
    };

    enter(g, m);
    const lift = -Math.abs(Math.sin(ph * 2)) * 0.9 * run + m.breath * 0.35;
    const [as, al] = step(ph, 3.2 * run, 2.4 * run);
    const [bs, bl] = step(ph + Math.PI, 3.2 * run, 2.4 * run);
    const reach = dash * 3.6;
    const twitch = out ? Math.sin(t * 5.1) * 0.5 : 0;

    // ── 먼 쪽 다리 ──
    kit.group(
      g,
      [
        { path: leg(kit, -5.4, -5, 2.4, -5.6 + bs - reach - limp * 1.6 + twitch, bl, 1.8, 2.3), fill: DARK_FAR },
        { path: leg(kit, 5.6, -5, 2.3, 7 + as + reach + limp * 1.6, al, 1.7, 2.2), fill: DARK_FAR },
      ],
      INK_W * 0.85,
    );

    // ── 꼬리: 짧고 북슬북슬하다 ──
    const wag = Math.sin(t * (2.4 + 5 * run)) * (0.5 + 0.8 * run);
    const tail = [-9.6, -9.6 + lift * 0.5, -14 - dash * 2, -10.4 + wag * 0.5 + limp * 1.2, -17.6 - dash * 4, -9.4 + wag + limp * 2];
    const tailPath = tube(kit, tail, (u) => 3 + 1.6 * Math.sin(u * Math.PI * 0.75) - 1.6 * u * u, 5);
    kit.group(g, [{ path: tailPath, fill: FUR, shade: FUR_SHADE, shadeDx: 0.9, shadeDy: -0.9 }], INK_W);
    kit.clipped(g, tailPath, () => {
      g.fillStyle = DARK;
      g.fill(kit.circle(tail[4]! - 1, tail[5]!, 3.6));
    });

    // ── 몸통: 공 하나 ──
    const body = kit.blob([-10.6, -9 + lift * 0.5, -8.4, -15 + lift, -1.4, -17.6 + lift, 6.4, -15.6 + lift, 10.4, -10 + lift * 0.6, 7.6, -3.8, -1, -2.4, -8, -3.8], 0.5);
    kit.group(
      g,
      [
        { path: leg(kit, -6.4, -5, 2.8, -7 + as - reach - limp * 2 - twitch, al, 2, 2.5), fill: DARK },
        { path: body, fill: FUR, shade: FUR_SHADE, shadeDx: 1.2, shadeDy: -2.1 },
      ],
      INK_W,
    );
    // 보따리 끈이 가슴을 비스듬히 지난다
    if (!out) {
      kit.clipped(g, body, () => {
        g.fillStyle = CLOTH;
        g.fill(kit.poly([-4, -19 + lift, -1.4, -19 + lift, 7.6, -3, 5, -2]));
      });
    }

    // ── 보따리 ──
    if (!out) bundle(-3.4 - dash * 2.4, -20.2 + lift * 1.3 - Math.abs(Math.sin(ph * 2 + 0.9)) * 1.1 * run, -0.2 + Math.sin(ph * 2) * 0.07 * run - dash * 0.2);

    // ── 머리 ──
    const hx = 10 + dash * 1.2 + limp * 1.5;
    const hy = -13.4 + lift * 0.7 + dash * 0.6 + limp * 3.4;
    g.save();
    g.translate(hx, hy);
    g.rotate(m.tilt * 0.26 - m.recoil * 0.08 - limp * 0.45);
    // 볼의 털이 양옆으로 뻗친 넓적한 얼굴
    const head = kit.blob([-6.4, 1.6, -4.6, -3.6, -0.6, -5.4, 3.6, -4, 7.4, 0.4, 5, 3.4, 1.4, 5, -3, 4.4, -7.4, 5], 0.4);
    const eb = dash * 0.5;
    const ear = (x: number, y: number): Path2D => kit.circle(x - eb * 1.4, y + eb, 2.1);
    const parts: Part[] = [
      { path: ear(1.6, -5.2), fill: DARK_FAR },
      { path: ear(-3.2, -4.4), fill: DARK },
      { path: head, fill: PALE, shade: '#bfb9aa', shadeDx: 0.9, shadeDy: -1.2 },
    ];
    kit.group(g, parts, INK_W);
    kit.clipped(g, head, () => {
      // 이마는 몸빛, 눈가는 검다
      g.fillStyle = FUR;
      g.fill(kit.blob([-7, -1, -5, -6, 0, -7, 4.4, -5.4, 4, -2.6, 0.4, -3.4, -3, -1.2]));
      g.fillStyle = DARK;
      g.fill(kit.blob([-7.8, 5.2, -4.6, 0.4, 0.2, -2.6, 4.6, -1.8, 4.6, 0.8, 1.6, 2.4, -2.4, 4.6], 0.5));
    });
    g.fillStyle = FUR_SHADE;
    g.fill(kit.circle(-3.2 - eb * 1.4, -4.3 + eb, 0.95));
    // 코
    g.fillStyle = P.ink;
    g.fill(kit.ellipse(7, 0.4, 1.25, 1.05));
    ink(g, kit, [6.4, 1.6, 5, 2.6, 3.4, 2.2], 0.6, 0.35);
    if (m.mood === 'open') dotEye(g, 2.2, -0.4, 1.3, P.white, P.ink);
    else eyeMark(g, kit, 2.2, -0.4, 1.2, m.mood, P.white);
    g.restore();

    // ── 연장 쥔 앞발 ──
    const [px, py] = handIn(m, 12.4 - twitch, -3.4);
    arm(g, kit, 6.6, -8.6 + lift * 0.6, px, py, 2.4, 1.8, DARK, DARK);

    gust(g, kit, m, -16, -4, 18, P.celadon);
    g.restore();

    if (out) bundle(-16.5, -5.4, -0.9);
  },
};

export default rig;
