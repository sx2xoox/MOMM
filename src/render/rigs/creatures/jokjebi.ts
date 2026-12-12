/**
 * 족제비. 길고 낮고 빠르다. 이마에 검은 띠를 맸고 매듭에 옥 구슬 하나.
 * 등이 자벌레처럼 굽었다 펴지며 달린다. 꼬리는 위로 말려 S 자를 그린다.
 */
import { P } from '../../palette';
import type { CreatureRig } from '../api';
import type { Part } from '../kit';
import { INK_W, arm, dotEye, enter, eyeMark, gust, handIn, ink, leg, lerp, motion, step, streamer, tube } from './_body';
import type { MotionSpec } from './_body';

const FUR = '#a9b6cc';
const FUR_SHADE = '#7f8ca6';
const FUR_FAR = '#66728c';
const BIB = '#eef2f6';
const TIP = '#4c566e';
const BAND = '#1b2540';
const BAND_LIT = '#3b4c74';

const HAND = { x: 12.5, y: -10.5 };
const SPEC: MotionSpec = { freq: 3.1, lie: { kind: 'flip', top: 14.5 }, hand: HAND, seed: 1 };

const HEAD = [-4.6, 0.4, -3.7, -3.2, 0, -4.2, 3.6, -2.9, 6.9, -0.2, 4.7, 2.3, 0.5, 3.4, -3.3, 2.9];
const MUZZLE = [1.2, 0.5, 7.4, -0.1, 5.2, 4, 0, 5, -3.4, 3.2];

const rig: CreatureRig = {
  height: 26,
  hand: HAND,
  draw(g, pose, kit) {
    const m = motion(pose, SPEC);
    const { run, ph, dash } = m;
    const out = m.downed;
    const limp = out ? 1 : 0;
    enter(g, m);

    // 등이 굽는 정도: 뒷발이 앞으로 올 때 솟는다
    const arch = run * Math.sin(ph + 0.6) * (1 - dash) - dash * 0.8;
    const lift = -Math.abs(Math.sin(ph)) * 1.1 * run + m.breath * 0.25;
    // 회피 중에는 다리를 앞뒤로 쭉 뻗는다
    const reach = dash * 5;
    const [hs, hl] = step(ph, 4.6 * run, 3.2 * run);
    const [hs2, hl2] = step(ph + 0.55, 4.6 * run, 3.2 * run);
    const [fs, fl] = step(ph + Math.PI * 0.9, 4.4 * run, 3 * run);
    const twitch = out ? Math.sin(m.t * 5) * 0.5 : 0;

    const haunch: [number, number] = [-9.6, -6.8 + lift * 0.4];
    const mid: [number, number] = [-1.5, -10.4 - arch * 1.8 + lift];
    const chest: [number, number] = [6.6, -10.4 + lift * 0.7];
    const neck: [number, number] = [10.8 + limp, -15.4 + lift * 0.7 + limp * 4.6];
    const hx = 14.2 + dash * 1.5 + limp * 1.6;
    const hy = -19.2 + lift * 0.6 + dash * 2.2 + limp * 10.4;
    const hrot = m.tilt * 0.28 + dash * 0.12 - m.recoil * 0.08 - limp * 0.5;

    // ── 먼 쪽 다리 ──
    const farHind = leg(kit, -8.2, -5.4, 2.3, -7.4 + hs2 - reach - limp * 1.5 + twitch, hl2, 1.5, 2.3);
    const farFore = leg(kit, 6.8, -7.4, 2, 8.4 + fs + reach + limp * 2, fl, 1.4, 2.1);
    kit.group(g, [{ path: farHind, fill: FUR_FAR }, { path: farFore, fill: FUR_FAR }], INK_W * 0.85);

    // ── 꼬리 ──
    const sway = Math.sin(m.t * (2.2 + 5 * run)) * (0.6 + 0.9 * run);
    const flat = Math.min(1, dash * 0.9 + limp);
    const tail = [
      -13, -8.6 + lift * 0.4,
      -17.4 - flat * 1.5, lerp(-11, -9.4, flat),
      -19.4 - flat * 2.5, lerp(-16.4, -10.4, flat) + sway * 0.4,
      -17.6 - flat * 6, lerp(-21, -11.4, flat) + sway,
      -14.2 - flat * 10 + sway * 0.8, lerp(-23.6, -12, flat) + sway * 0.5,
    ];
    const tailPath = tube(kit, tail, (u) => 2 + 0.9 * Math.sin(u * Math.PI * 0.85) - 1.2 * u * u);
    kit.group(g, [{ path: tailPath, fill: FUR, shade: FUR_SHADE, shadeDx: 0.9, shadeDy: -0.3 }], INK_W);
    // 꼬리 끝은 붓에 먹을 찍은 듯 어둡다
    kit.clipped(g, tailPath, () => {
      g.fillStyle = TIP;
      g.fill(kit.circle(tail[8]!, tail[9]!, 4.4));
    });

    // ── 몸통 ──
    const body = tube(kit, [...haunch, ...mid, ...chest, ...neck], (u) => (u < 0.5 ? lerp(4.8, 3.6, u * 2) : u < 0.8 ? lerp(3.6, 4.1, (u - 0.5) / 0.3) : lerp(4.1, 3.2, (u - 0.8) / 0.2)));
    const nearHind = leg(kit, -9.4, -5.8, 2.9, -8.8 + hs - reach - limp * 2.5 - twitch, hl, 1.7, 2.6);
    kit.group(g, [{ path: nearHind, fill: FUR }, { path: body, fill: FUR, shade: FUR_SHADE, shadeDx: 0.7, shadeDy: -1.7 }], INK_W);
    // 턱에서 가슴으로 내려오는 흰 털
    kit.clipped(g, body, () => {
      g.fillStyle = BIB;
      g.fill(kit.blob([neck[0] + 3, neck[1] - 2.4, 14.4, -10.4, 10.5, -5.6, 5.2, -6.2, 7.4, -9.2, neck[0] - 1.2, neck[1] + 2]));
    });

    // ── 머리 ──
    g.save();
    g.translate(hx, hy);
    g.rotate(hrot);
    const head = kit.blob(HEAD, 0.5);
    const earBack = dash * 1.4;
    const parts: Part[] = [
      { path: kit.circle(0.2 - earBack, -4.3 + earBack * 0.6, 1.8), fill: FUR_FAR },
      { path: kit.circle(-2.7 - earBack, -3.6 + earBack * 0.8, 2), fill: FUR },
      { path: head, fill: FUR, shade: FUR_SHADE, shadeDx: 0.9, shadeDy: -1.3 },
    ];
    kit.group(g, parts, INK_W);
    kit.clipped(g, head, () => {
      g.fillStyle = BIB;
      g.fill(kit.blob(MUZZLE));
    });
    g.fillStyle = FUR_SHADE;
    g.fill(kit.circle(-2.6 - earBack, -3.5 + earBack * 0.8, 0.9));
    // 코와 입꼬리
    g.fillStyle = P.ink;
    g.fill(kit.ellipse(6.6, -0.3, 1.1, 0.9));
    ink(g, kit, [6, 0.9, 4.6, 1.9, 3.2, 1.5], 0.6, 0.35);
    // 머리띠: 눈 위를 비스듬히 가로지른다. 매듭은 뒤통수
    kit.clipped(g, head, () => {
      g.fillStyle = BAND;
      g.fill(kit.poly([-4.9, -2.2, 3.4, -4.2, 4.1, -2.6, -4.6, -0.5]));
      g.fillStyle = BAND_LIT;
      g.fill(kit.poly([-4.9, -2.2, 3.4, -4.2, 3.55, -3.75, -4.85, -1.7]));
    });
    if (m.mood === 'open') dotEye(g, 2, -0.7, 1.15);
    else eyeMark(g, kit, 2, -0.7, 1.1, m.mood);
    g.restore();

    // 매듭과 끈 두 가닥. 뒤집혀 누우면 끈은 땅 쪽(몸 좌표로는 위)으로 늘어진다
    const kx = hx - 4.9 * Math.cos(hrot) + 1.3 * Math.sin(hrot);
    const ky = hy - 4.9 * Math.sin(hrot) - 1.3 * Math.cos(hrot);
    const a1 = out ? -1.9 : Math.PI - 1.2;
    const a2 = out ? -2.5 : Math.PI - 0.7;
    kit.group(
      g,
      [
        { path: streamer(kit, kx, ky, 7.6, a1, m, 0, 0.95, 0.6), fill: BAND },
        { path: streamer(kit, kx, ky, 5.6, a2, m, 1.7, 0.95, 0.6), fill: BAND_LIT },
        { path: kit.circle(kx, ky, 1.25), fill: P.jade },
      ],
      INK_W * 0.7,
    );

    // ── 연장 쥔 앞발 ──
    const [px, py] = handIn(m, 13.5 - twitch, -3.4);
    arm(g, kit, 7.6, -10.6 + lift * 0.7, px, py, 2.1, 1.6, FUR, BIB);

    gust(g, kit, m, -15, -4, 19, P.celadon);
    g.restore();
  },
};

export default rig;
