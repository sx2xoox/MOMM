/**
 * 여우. 다리가 길고 귀가 뾰족하다. 몸보다 큰 꼬리를 세우고 다니며, 꼬리 곁에 옥빛 구슬 하나가 떠 있다.
 * 눈은 가늘게 뜬다 — 무슨 생각을 하는지 보여 주지 않는다.
 */
import { P } from '../../palette';
import type { CreatureRig } from '../api';
import type { Part } from '../kit';
import { INK_W, arm, enter, eyeMark, gust, handIn, ink, leg, lerp, motion, step, tube } from './_body';
import type { MotionSpec } from './_body';

const FUR = '#d9d7ec';
const FUR_SHADE = '#aaa7cc';
const SOCK = '#4a4d72';
const SOCK_FAR = '#383a59';
const WHITE = '#f8f8fc';
const EAR_IN = '#8f8ac2';

const HAND = { x: 11, y: -12.5 };
const SPEC: MotionSpec = { freq: 2.7, lie: { kind: 'flip', top: 18 }, hand: HAND, seed: 2 };

const HEAD = [-4.4, 0.6, -3.9, -2.7, -0.6, -4.1, 2.9, -2.5, 8, 0.7, 4.1, 2.6, 0, 3.4, -3.3, 2.8];
const CHEEK = [0.6, 0.2, 8.6, 0.6, 5, 4, 0, 5, -5, 4.4, -4.6, 1.4, -2.4, 2.2];

const rig: CreatureRig = {
  height: 30,
  hand: HAND,
  draw(g, pose, kit) {
    const m = motion(pose, SPEC);
    const { run, ph, dash, t } = m;
    const out = m.downed;
    const limp = out ? 1 : 0;

    // 구슬은 몸이 찌그러져도 제 자리에 떠 있다(쓰러지면 땅에 내려앉아 흐려진다)
    const bx = -21.5 + Math.cos(t * 1.3) * 2.2;
    const by = out ? -2.6 : -13 + Math.sin(t * 2.6) * 1.6;
    const bead = (): void => {
      g.fillStyle = kit.alpha(P.jade, out ? 0.12 : 0.26);
      g.fill(kit.circle(bx, by, 4.1 + Math.sin(t * 5) * 0.4));
      g.fillStyle = out ? '#7d9c98' : P.celadon;
      g.fill(kit.circle(bx, by, 2.3));
      g.fillStyle = P.white;
      g.fill(kit.circle(bx + 0.6, by - 0.7, 0.9));
    };
    const beadBehind = Math.sin(t * 1.3) < 0;
    if (beadBehind) bead();

    enter(g, m);
    const lift = -Math.abs(Math.sin(ph)) * 1.2 * run + m.breath * 0.3;
    const reach = dash * 4.5;
    // 속보: 대각선 다리가 짝을 이룬다
    const [as, al] = step(ph, 4.2 * run, 3.4 * run);
    const [bs, bl] = step(ph + Math.PI, 4.2 * run, 3.4 * run);
    const twitch = out ? Math.sin(t * 4.3) * 0.6 : 0;

    const hx = 12 + dash * 1.6 + limp * 2.5;
    const hy = -21.6 + lift * 0.7 + dash * 2.4 + limp * 9.6;
    const hrot = m.tilt * 0.26 + dash * 0.1 - m.recoil * 0.08 - limp * 0.55;

    // ── 먼 쪽 다리 ──
    kit.group(
      g,
      [
        { path: leg(kit, -6, -9, 2, -6.4 + bs - reach - limp * 2 + twitch, bl, 1.25, 1.9), fill: SOCK_FAR },
        { path: leg(kit, 5.6, -9.6, 1.9, 7.4 + as + reach + limp * 2.4, al, 1.2, 1.9), fill: SOCK_FAR },
      ],
      INK_W * 0.85,
    );

    // ── 꼬리: 몸보다 크다. 끝은 희다 ──
    const sway = Math.sin(t * (1.9 + 4 * run)) * (0.9 + 1.2 * run);
    const flat = Math.min(1, dash + limp);
    const tail = [
      -9.8, -12.2 + lift * 0.4,
      -14.6 - flat * 2, lerp(-15.4, -12.5, flat),
      -18 - flat * 5, lerp(-21, -12.6, flat) + sway * 0.5,
      -17 - flat * 11 + sway * 0.6, lerp(-27, -12.4, flat) + sway * 0.4,
      -12.6 - flat * 19 + sway, lerp(-31, -12, flat),
    ];
    const tailPath = tube(kit, tail, (u) => 2.3 + 3.4 * Math.sin(Math.min(1, u * 1.25) * Math.PI * 0.8) * (1 - 0.6 * u * u) - 1.6 * u * u * u, 5);
    kit.group(g, [{ path: tailPath, fill: FUR, shade: FUR_SHADE, shadeDx: 1.6, shadeDy: -0.4 }], INK_W);
    kit.clipped(g, tailPath, () => {
      g.fillStyle = WHITE;
      const tx = tail[8]!;
      const ty = tail[9]!;
      // 톱니진 경계: 붓으로 툭툭 찍은 털끝
      g.fill(kit.poly([tx - 8, ty + 7.2, tx - 4.4, ty + 4.4, tx - 2.8, ty + 7.2, tx - 0.4, ty + 4.2, tx + 1.6, ty + 6.8, tx + 4, ty + 3.6, tx + 8, ty + 4.4, tx + 8, ty - 6, tx - 8, ty - 6]));
    });

    // ── 몸통 ──
    const body = tube(
      kit,
      [-6.8, -11.6 + lift * 0.5, 0, -12.6 + lift, 5.4, -12.8 + lift * 0.8, 9 + limp, -17.6 + lift * 0.8 + limp * 4.4],
      (u) => (u < 0.6 ? lerp(5, 4.5, u / 0.6) : lerp(4.5, 3.1, (u - 0.6) / 0.4)),
    );
    const nearHind = leg(kit, -7, -8.6, 2.6, -7.6 + as - reach - limp * 2.6 - twitch, al, 1.4, 2.1);
    kit.group(g, [{ path: nearHind, fill: SOCK }, { path: body, fill: FUR, shade: FUR_SHADE, shadeDx: 0.8, shadeDy: -1.9 }], INK_W);
    kit.clipped(g, body, () => {
      g.fillStyle = WHITE;
      g.fill(kit.blob([13, -19, 13.5, -12, 8.5, -7, 4, -8.4, 7, -12.5, 8.6, -16]));
    });

    // ── 머리 ──
    g.save();
    g.translate(hx, hy);
    g.rotate(hrot);
    const head = kit.blob(HEAD, 0.45);
    const eb = dash * 0.55 + limp * 0.3;
    const ear = (x: number, tipX: number, tipY: number, x2: number): Path2D => kit.blob([x, -2.2, lerp(tipX, x - 3, eb), lerp(tipY, -5, eb), x2, -3.2], 0.25);
    const earNear = ear(-3.8, -3.2, -9.6, 0.1);
    const parts: Part[] = [
      { path: ear(-1.5, 0.1, -9.9, 2.4), fill: SOCK_FAR },
      { path: earNear, fill: SOCK },
      { path: head, fill: FUR, shade: FUR_SHADE, shadeDx: 0.9, shadeDy: -1.2 },
    ];
    kit.group(g, parts, INK_W);
    kit.clipped(g, earNear, () => {
      g.fillStyle = EAR_IN;
      g.fill(kit.blob([-2.9, -2.6, lerp(-2.7, -4, eb), lerp(-7.4, -4.6, eb), -0.9, -3.2], 0.25));
    });
    kit.clipped(g, head, () => {
      g.fillStyle = WHITE;
      g.fill(kit.blob(CHEEK));
    });
    g.fillStyle = P.ink;
    g.fill(kit.ellipse(7.7, 0.5, 1.15, 0.95));
    ink(g, kit, [7, 1.7, 5.2, 2.5, 3.4, 1.9], 0.6, 0.35);
    // 가늘게 뜬 눈: 눈꼬리가 치켜 올라간다
    if (m.mood === 'open') {
      g.fillStyle = P.ink;
      g.fill(kit.blob([-0.2, -0.1, 1.5, -1.9, 3.5, -1.7, 2.2, -0.2], 0.4));
      g.fillStyle = P.celadon;
      g.fill(kit.circle(1.9, -1.05, 0.55));
      ink(g, kit, [-0.2, -0.1, -1.5, 0.3], 0.7, 0.3);
    } else {
      eyeMark(g, kit, 1.7, -0.9, 1.2, m.mood);
    }
    g.restore();

    // ── 연장 쥔 앞발 ──
    const [px, py] = handIn(m, 12.4 - twitch, -4);
    arm(g, kit, 6.4, -12.2 + lift * 0.8, px, py, 2, 1.45, SOCK, SOCK);

    gust(g, kit, m, -18, -5, 19, P.celadon);
    g.restore();
    if (!beadBehind) bead();
  },
};

export default rig;
