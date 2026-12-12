/**
 * 두꺼비. 납작하고 넓다. 눈은 머리 위로 불거졌고 입은 얼굴 끝에서 끝까지 일자다.
 * 걷지 않고 뛴다. 눈 뒤의 독샘만 연둣빛이다.
 */
import { P } from '../../palette';
import type { CreatureRig } from '../api';
import type { Part } from '../kit';
import { INK_W, arm, enter, eyeMark, gust, handIn, ink, lerp, motion, tube } from './_body';
import type { MotionSpec } from './_body';

const SKIN = '#7a917f';
const SKIN_SHADE = '#587060';
const SKIN_FAR = '#48604f';
const BELLY = '#dadfcb';
const BELLY_SHADE = '#b3ba9f';
const WART = '#9fb39a';
const EYE = '#ece6c8';

const HAND = { x: 11.5, y: -8 };
const SPEC: MotionSpec = { freq: 1.9, lie: { kind: 'flip', top: 16 }, hand: HAND, seed: 7 };

const rig: CreatureRig = {
  height: 24,
  hand: HAND,
  draw(g, pose, kit) {
    const m = motion(pose, SPEC);
    const { run, ph, dash, t } = m;
    const out = m.downed;
    const limp = out ? 1 : 0;
    enter(g, m);

    // 뜀: 한 바퀴에 한 번 뛴다. 솟는 동안 뒷다리가 펴지고, 내려앉으며 납작해진다
    const s = Math.sin(ph);
    const air = Math.max(0, s) * run;
    const land = Math.max(0, -s) * run;
    const jump = -air * 6.5 - dash * 2;
    const squat = 1 - land * 0.16;
    const stretch = Math.min(1, air + dash);
    const puff = 0.5 + 0.5 * Math.sin(t * 2.6);
    const twitch = out ? Math.sin(t * 4) * 0.6 : 0;

    // ── 먼 쪽 다리 ──
    const farHind = tube(kit, [-6, -4 + jump * 0.6, lerp(-2.4, -10, stretch), lerp(-2.6, -1.6, stretch) + jump * 0.3, lerp(-4, -13, stretch) - limp * 2, -1.2 + jump * 0.15 * (1 - stretch)], (u) => lerp(2.8, 1.5, u));
    const farFore = tube(kit, [7.6, -5 + jump, 9.6 + limp * 2 + twitch, -2.4 + jump * 0.5, 10.6 + stretch * 2 + limp * 2 + twitch, -1 + jump * 0.3], (u) => lerp(1.9, 1.3, u));
    kit.group(g, [{ path: farHind, fill: SKIN_FAR }, { path: farFore, fill: SKIN_FAR }], INK_W * 0.85);

    g.save();
    g.translate(0, jump);
    g.scale(1 + land * 0.1, squat);
    g.rotate(-air * 0.18 + land * 0.05);

    // ── 몸: 넓적한 덩어리 하나 ──
    const body = kit.blob([-12.6, -4, -12.2, -10.4, -7, -15.6, 1, -17, 8, -15, 13.4, -11, 14, -7.4, 10.6, -2.6 - puff * 0.4, 2, -1, -6, -0.8], 0.5);
    const eyeFar = kit.circle(3, -16.6, 2.9);
    const eyeNear = kit.circle(7.4, -15.8, 3.5);
    const parts: Part[] = [
      { path: eyeFar, fill: SKIN_FAR },
      { path: body, fill: SKIN, shade: SKIN_SHADE, shadeDx: 1.4, shadeDy: -2 },
      { path: eyeNear, fill: SKIN },
    ];
    kit.group(g, parts, INK_W);
    // 턱과 배: 숨 쉴 때마다 멱이 부푼다
    kit.clipped(g, body, () => {
      g.fillStyle = BELLY;
      g.fill(kit.blob([15, -8.2, 14, -1, 2, 1, -5, 0, -1, -3.4, 5, -5.4 - puff * 0.8, 10, -8.4]));
      g.fillStyle = BELLY_SHADE;
      g.fill(kit.blob([13, -2.6, 8, -0.6, 2, -0.4, 6, -2.4]));
    });
    // 등의 돌기와 눈 뒤 독샘
    g.fillStyle = WART;
    for (const [x, y, r] of [[-8.6, -10.4, 1.3], [-4.6, -13.2, 1.1], [-9.6, -6.2, 1], [-1.4, -11.2, 0.95], [-5.6, -8.4, 0.85]] as const) g.fill(kit.circle(x, y, r));
    kit.group(g, [{ path: kit.ellipse(1.2, -13.6, 2.7, 1.5, 0.25), fill: P.venom, shade: '#5fb878', shadeDx: 0.5, shadeDy: -0.7 }], INK_W * 0.55);
    // 입: 끝에서 끝까지, 살짝 처졌다
    ink(g, kit, [13.9, -8.6, 9, -7.6, 4.6, -8.2, 2.4, -9.4], 1, 0.6, P.ink, 2);
    // 눈: 가로로 누운 눈동자
    if (m.mood === 'open' || m.mood === 'blink') {
      g.fillStyle = P.ink;
      g.fill(kit.circle(7.8, -15.8, 2.75));
      g.fillStyle = EYE;
      g.fill(kit.circle(7.8, -15.8, 2.1));
      g.fillStyle = P.ink;
      g.fill(kit.ellipse(8, -15.8 + m.tilt * 0.4, 1.5, 0.62));
      if (m.mood === 'blink') {
        g.fillStyle = SKIN;
        g.fill(kit.circle(7.8, -15.8, 2.15));
        ink(g, kit, [5.8, -15.4, 9.8, -15.4], 0.8, 0.8);
      }
    } else {
      eyeMark(g, kit, 7.8, -15.8, 1.6, m.mood);
    }
    // 콧구멍
    g.fillStyle = P.ink;
    g.fill(kit.circle(13, -10.6, 0.5));
    g.restore();

    // ── 가까운 뒷다리: 접힌 허벅지, 긴 발 ──
    const hipY = -5 + jump * 0.75;
    const thigh = tube(kit, [-7.4, hipY, lerp(-2.4, -11.4, stretch), lerp(-4.4, -2.6, stretch) + jump * 0.4], (u) => lerp(4.3, 2.9, u));
    const shin = tube(
      kit,
      [lerp(-2.4, -11.4, stretch), lerp(-4.4, -2.6, stretch) + jump * 0.4, lerp(-6.6, -14.4, stretch) - limp * 2 - twitch, lerp(-1.4, -1.6, stretch) + jump * 0.2 * stretch, lerp(-0.6, -17.4, stretch) - limp * 2 - twitch, -1.1 + jump * 0.15 * stretch],
      (u) => lerp(2.3, 1.4, u),
    );
    kit.group(g, [{ path: shin, fill: SKIN }, { path: thigh, fill: SKIN, shade: SKIN_SHADE, shadeDx: 0.8, shadeDy: -1 }], INK_W);

    // ── 연장 쥔 앞발 ──
    const [px, py] = handIn(m, 12.6 + twitch, -2.6);
    arm(g, kit, 7.4, -5.6 + jump, px, py, 2.2, 1.6, SKIN, BELLY);

    gust(g, kit, m, -14, -4, 18, P.celadon);
    g.restore();
  },
};

export default rig;
