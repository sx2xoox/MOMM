/**
 * 삵. 엉덩이를 치켜들고 앞을 낮춘 채 다닌다 — 늘 덮치기 직전이다.
 * 점박이 몸, 이마의 흰 줄 둘, 고리 진 꼬리. 눈만 옥빛으로 빛난다.
 */
import { P } from '../../palette';
import type { CreatureRig } from '../api';
import type { Part } from '../kit';
import { INK_W, arm, bar, enter, eyeMark, gust, handIn, ink, leg, lerp, motion, spots, step, tube } from './_body';
import type { MotionSpec } from './_body';

const FUR = '#b1ab9e';
const FUR_SHADE = '#8a8477';
const FUR_FAR = '#6f6a60';
const PALE = '#eeeae0';
const MARK = '#35312d';
const NOSE = '#8c6f72';

const HAND = { x: 15, y: -4.6 };
const SPEC: MotionSpec = { freq: 3, lie: { kind: 'flip', top: 17 }, hand: HAND, seed: 4 };

const rig: CreatureRig = {
  height: 26,
  hand: HAND,
  draw(g, pose, kit) {
    const m = motion(pose, SPEC);
    const { run, ph, dash, t } = m;
    const out = m.downed;
    const limp = out ? 1 : 0;
    enter(g, m);

    const lift = -Math.abs(Math.sin(ph)) * 1 * run + m.breath * 0.25;
    const arch = run * Math.sin(ph + 0.5) * (1 - dash);
    const reach = dash * 5;
    const [hs, hl] = step(ph, 4.4 * run, 3 * run);
    const [hs2, hl2] = step(ph + 0.6, 4.4 * run, 3 * run);
    const [fs, fl] = step(ph + Math.PI * 0.85, 4.6 * run, 3 * run);
    const twitch = out ? Math.sin(t * 4.7) * 0.5 : 0;
    // 회피하면 낮게 펴지고, 쓰러지면 엉덩이가 내려온다
    const low = dash * 2.2 + limp * 2;

    const hx = 14.4 + dash * 2 + limp;
    const hy = -12 + lift * 0.6 + dash * 0.6 + limp * 2;
    const hrot = m.tilt * 0.3 + 0.08 - m.recoil * 0.08 - limp * 0.4;

    // ── 먼 쪽 다리 ──
    kit.group(
      g,
      [
        { path: tube(kit, [-7.4, -8, -4, -4.6, -7 + hs2 - reach - limp * 2, -1.6 + hl2], (u) => lerp(2.6, 1.5, u)), fill: FUR_FAR },
        { path: leg(kit, 6.6, -6.6, 2.1, 9.6 + fs + reach + limp * 2 + twitch, fl, 1.5, 2.2), fill: FUR_FAR },
      ],
      INK_W * 0.85,
    );

    // ── 꼬리: 낮게 끌다가 끝만 든다 ──
    const sway = Math.sin(t * (1.8 + 4 * run)) * (0.7 + run);
    // 꼬리는 갈고리처럼 위로 든다. 회피하면 뒤로 곧게 펴지고, 뒤집히면 땅에 늘어진다
    const flat = dash;
    const tail = out
      ? [-12.6, -11.4 + low, -16.6, -13.6, -20, -15.2, -23, -15.4 + sway * 0.2, -25.4, -15.2 + sway * 0.3]
      : [
          -12.6, -11.4 + low + lift * 0.4,
          -17 - flat * 2, lerp(-10, -10.6, flat) + low * 0.5,
          -20.6 - flat * 4, lerp(-12.4, -10, flat) + sway * 0.3,
          -21.8 - flat * 7 + sway * 0.4, lerp(-17, -9.6, flat) + sway * 0.4,
          -19.4 - flat * 12 + sway, lerp(-20.8, -9.4, flat),
        ];
    const tailPath = tube(kit, tail, (u) => 2 - 0.2 * u, 5);
    kit.group(g, [{ path: tailPath, fill: FUR, shade: FUR_SHADE, shadeDx: 0.7, shadeDy: -0.7 }], INK_W);
    kit.clipped(g, tailPath, () => {
      // 고리 무늬 셋과 검은 끝
      for (const i of [1, 2, 3]) {
        const x = tail[i * 2]!;
        const y = tail[i * 2 + 1]!;
        const dx = tail[i * 2 + 2]! - tail[i * 2 - 2]!;
        const dy = tail[i * 2 + 3]! - tail[i * 2 - 1]!;
        const dl = Math.hypot(dx, dy) || 1;
        bar(g, kit, [x - (dy / dl) * 3, y + (dx / dl) * 3, x + (dy / dl) * 3, y - (dx / dl) * 3], 1.5, MARK, i);
      }
      g.fillStyle = MARK;
      g.fill(kit.circle(tail[8]!, tail[9]!, 2.6));
    });

    // ── 몸통: 엉덩이가 높다 ──
    const body = tube(
      kit,
      [-8, -11.6 + low + lift * 0.4, -1, -10.6 - arch * 1.4 + low * 0.6 + lift, 6, -8.8 + lift * 0.7, 10.4, -10.2 + lift * 0.7 + limp],
      (u) => (u < 0.45 ? lerp(5.6, 4.7, u / 0.45) : u < 0.8 ? lerp(4.7, 4.5, (u - 0.45) / 0.35) : lerp(4.5, 3.6, (u - 0.8) / 0.2)),
    );
    // 가까운 뒷다리: 접힌 허벅지가 크다
    const thigh = kit.ellipse(-8, -7.6 + low * 0.6, 4.4, 5.2, -0.3);
    const shin = tube(kit, [-8, -5.6 + low * 0.5, -4.6, -3.2, -8.6 + hs - reach - limp * 2.4 - twitch, -1.5 + hl], (u) => lerp(2.5, 1.6, u));
    const hindFoot = kit.ellipse(-7.2 + hs - reach - limp * 2.4 - twitch, -1.3 + hl, 2.8, 1.35);
    kit.group(
      g,
      [
        { path: shin, fill: FUR },
        { path: hindFoot, fill: FUR },
        { path: body, fill: FUR, shade: FUR_SHADE, shadeDx: 0.7, shadeDy: -1.8 },
        { path: thigh, fill: FUR, shade: FUR_SHADE, shadeDx: 0.9, shadeDy: -1 },
      ],
      INK_W,
    );
    kit.clipped(g, body, () => {
      g.fillStyle = PALE;
      g.fill(kit.blob([14, -12, 14, -5, 9, -3.4, 3, -3.6, 6, -6, 10, -8.4]));
    });
    spots(g, kit, body, [-9, -14 + low, 1.5, 0.9, 0.2, -5, -13.6 + low, 1.6, 0.9, -0.1, -1, -13, 1.5, 0.85, 0.1, 3, -11.4, 1.4, 0.8, 0.3, -7, -10.6 + low, 1.3, 0.8, 0, -2.6, -9.8, 1.5, 0.8, 0.2, 2, -8, 1.2, 0.7, 0.2, 6.4, -10.4, 1.2, 0.7, 0.4], MARK);
    spots(g, kit, thigh, [-9.6, -8.6 + low * 0.6, 1.3, 0.8, 0.5, -6.6, -6.4 + low * 0.6, 1.3, 0.75, 0.3, -9.4, -4.8 + low * 0.6, 1.1, 0.7, 0.2], MARK);

    // ── 머리: 둥글고 낮다 ──
    g.save();
    g.translate(hx, hy);
    g.rotate(hrot);
    const head = kit.blob([-5.4, 0.4, -4.6, -3.4, -1, -5, 2.8, -4.4, 5.6, -1.6, 6.4, 1.2, 4.2, 3.6, 0.2, 4.4, -3.8, 3.4], 0.5);
    const eb = dash * 0.6;
    const ear = (x: number, y: number): Path2D => kit.blob([x - 2.1, y + 2.2, x - 0.6 - eb * 2.4, y - 2.5 + eb * 1.6, x + 1.9, y + 1.6], 0.55);
    const parts: Part[] = [
      { path: ear(1.4, -5.4), fill: FUR_FAR },
      { path: ear(-2.8, -4.8), fill: FUR },
      { path: head, fill: FUR, shade: FUR_SHADE, shadeDx: 0.9, shadeDy: -1.3 },
    ];
    kit.group(g, parts, INK_W);
    kit.clipped(g, head, () => {
      // 흰 턱과 주둥이
      g.fillStyle = PALE;
      g.fill(kit.blob([1, 0.6, 7, 0, 5.4, 5, -1, 5.4, -4, 3.6, -1.2, 2.2]));
      // 이마의 흰 줄 둘과 그 사이 검은 줄
      g.fill(kit.poly([0.8, -1.6, -0.4, -6, 0.8, -6, 1.9, -1.9]));
      g.fill(kit.poly([3.4, -2, 2.6, -6, 3.8, -6, 4.5, -2.3]));
      bar(g, kit, [-1.2, -1.2, -2.4, -5.6], 1.1, MARK, 2);
      bar(g, kit, [2.5, -2.2, 1.5, -6], 1, MARK, 3);
      bar(g, kit, [-2.6, 1, -5.4, 1.6], 1, MARK, 4);
    });
    // 코와 입
    g.fillStyle = NOSE;
    g.fill(kit.blob([5.5, -0.5, 6.8, -0.3, 6.1, 0.9], 0.3));
    ink(g, kit, [6.1, 0.9, 5.4, 2.2, 3.8, 2.2], 0.6, 0.35);
    // 눈: 옥빛 바탕에 세로로 찢어진 눈동자
    if (m.mood === 'open') {
      g.fillStyle = P.ink;
      g.fill(kit.ellipse(2.5, -1, 2.1, 1.75, -0.2));
      g.fillStyle = P.jade;
      g.fill(kit.ellipse(2.5, -1, 1.5, 1.2, -0.2));
      g.fillStyle = P.ink;
      g.fill(kit.ellipse(2.7, -1, 0.42, 1.1));
    } else {
      eyeMark(g, kit, 2.5, -1, 1.25, m.mood);
    }
    g.restore();

    // ── 연장 쥔 앞발 ──
    const [px, py] = handIn(m, 14 - twitch, -3);
    arm(g, kit, 8, -7 + lift * 0.7, px, py, 2.3, 1.7, FUR, PALE);

    gust(g, kit, m, -14, -4, 20, P.celadon);
    g.restore();
  },
};

export default rig;
