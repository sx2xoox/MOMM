/**
 * 호랑이. 민화 속 까치호랑이 그대로다: 몸보다 큰 머리, 어디를 보는지 모를 옥빛 눈, 이를 드러낸 웃음.
 * 앉은 채로 껑충껑충 뛴다. 털은 달빛에 바랜 흰빛이고 줄무늬는 먹이다.
 */
import { P } from '../../palette';
import type { CreatureRig } from '../api';
import type { Part } from '../kit';
import { INK_W, arm, bar, enter, eyeMark, gust, handIn, ink, leg, lerp, motion, tube } from './_body';
import type { MotionSpec } from './_body';

const FUR = '#e5e8ee';
const FUR_SHADE = '#b3bac8';
const FUR_FAR = '#98a0b0';
const STRIPE = '#22242d';
const MUZZLE = '#fbfbf8';
const NOSE = '#7d6a72';

const HAND = { x: 12, y: -12.5 };
const SPEC: MotionSpec = { freq: 2.2, lie: { kind: 'topple', h: 30, back: 9 }, hand: HAND, seed: 8, soft: 0.8 };

const rig: CreatureRig = {
  height: 34,
  hand: HAND,
  draw(g, pose, kit) {
    const m = motion(pose, SPEC);
    const { run, ph, dash, t } = m;
    const out = m.downed;
    enter(g, m);

    // 흔들목마처럼 앞뒤로 구르며 뛴다
    const s = Math.sin(ph);
    const rock = s * 0.11 * run - dash * 0.12;
    const hop = -Math.abs(s) * 2.2 * run + m.breath * 0.3;
    const fore = Math.max(0, s) * run;
    const hind = Math.max(0, -s) * run;
    const kickUp = out ? Math.sin(t * 3.4) * 0.6 : 0;

    // ── 꼬리: 등 뒤에서 S 자로 선다 ──
    const sw = Math.sin(t * (1.7 + 3 * run)) * (0.8 + run);
    const flat = dash * 0.8;
    // 벌렁 누우면 꼬리는 발 쪽 땅바닥에 늘어진다(몸 좌표로는 아래쪽)
    const tail = out
      ? [-10.6, -5, -9.2, -1, -8, 3.4, -7.6, 7.4, -7.8, 11, -7.4 + sw * 0.3, 14]
      : [
          -10.6, -5 + hop * 0.4,
          -15.4 - flat * 2, lerp(-7.4, -4.4, flat),
          -18.4 - flat * 4, lerp(-13.6, -4, flat) + sw * 0.4,
          -15.6 - flat * 8 + sw * 0.5, lerp(-19.6, -3.6, flat),
          -16.6 - flat * 11 + sw, lerp(-25.6, -3.6, flat),
          -19.6 - flat * 12 + sw * 1.3, lerp(-28.6, -4.4, flat),
        ];
    const tailPath = tube(kit, tail, (u) => 2.2 - 0.5 * u, 5);
    kit.group(g, [{ path: tailPath, fill: FUR, shade: FUR_SHADE, shadeDx: 0.8, shadeDy: -0.4 }], INK_W);
    kit.clipped(g, tailPath, () => {
      for (const i of [1, 2, 3, 4]) {
        const x = tail[i * 2]!;
        const y = tail[i * 2 + 1]!;
        const dx = tail[i * 2 + 2]! - tail[i * 2 - 2]!;
        const dy = tail[i * 2 + 3]! - tail[i * 2 - 1]!;
        const dl = Math.hypot(dx, dy) || 1;
        bar(g, kit, [x - (dy / dl) * 3, y + (dx / dl) * 3, x + (dy / dl) * 3, y - (dx / dl) * 3], 1.5, STRIPE, i);
      }
      g.fillStyle = STRIPE;
      g.fill(kit.circle(tail[10]!, tail[11]!, 2.4));
    });

    // ── 먼 쪽 앞다리 ──
    kit.group(g, [{ path: leg(kit, 5.4, -12 + hop, 2.6, 7.6 + fore * 3 + dash * 4 + (out ? 2 : 0), -fore * 3 - kickUp, 2.1, 2.7), fill: FUR_FAR }], INK_W * 0.9);

    g.save();
    g.translate(-4, 0);
    g.rotate(rock);
    g.translate(4, hop);

    // ── 앉은 몸: 엉덩이와 가슴 ──
    const haunch = kit.ellipse(-5.4, -7.6 - hind * 1.6, 8.2, 7.6, -0.15);
    const chest = tube(kit, [-3.4, -8.4, 1.4, -13.4, 3.6, -18.6], (u) => lerp(7, 5.8, u));
    const hindFoot = kit.ellipse(-2.4 - hind * 3 - dash * 4, -1.5 - hind * 2.4 + kickUp, 4.2, 1.7);
    const parts: Part[] = [
      { path: hindFoot, fill: FUR },
      { path: chest, fill: FUR, shade: FUR_SHADE, shadeDx: 1.2, shadeDy: -1.5 },
      { path: haunch, fill: FUR, shade: FUR_SHADE, shadeDx: 1.3, shadeDy: -1.7 },
    ];
    kit.group(g, parts, INK_W);
    // 줄무늬: 등에서 배 쪽으로 내려 긋는다
    kit.clipped(g, haunch, () => {
      bar(g, kit, [-11, -14, -8.6, -10, -9.6, -5.6], 1.7, STRIPE, 1);
      bar(g, kit, [-6.4, -15.6, -4.4, -11, -5, -6.6], 1.7, STRIPE, 2);
      bar(g, kit, [-1.6, -14.6, -0.4, -10.6, -1, -7], 1.5, STRIPE, 3);
    });
    kit.clipped(g, chest, () => {
      bar(g, kit, [-4.6, -19, -2, -16.4, -1.4, -13], 1.6, STRIPE, 4);
      g.fillStyle = MUZZLE;
      g.fill(kit.blob([10, -20, 9.6, -12, 5.6, -7, 2.4, -9, 4.6, -13, 5.6, -18]));
    });
    g.restore();

    // ── 가까운 앞다리: 곧게 짚는다 ──
    const foreLeg = leg(kit, 2.6, -11.6 + hop, 3, 3.4 + fore * 3.4 + dash * 4 + (out ? 2.4 : 0), -fore * 3.4 + kickUp, 2.4, 3);
    kit.group(g, [{ path: foreLeg, fill: FUR }], INK_W * 0.9);
    kit.clipped(g, foreLeg, () => {
      bar(g, kit, [0.4, -8, 5.6, -7.4], 1.2, STRIPE, 6);
      bar(g, kit, [1, -4.6, 6.4, -4.2], 1.1, STRIPE, 7);
    });

    // ── 머리: 몸보다 크다 ──
    g.save();
    g.translate(-4, 0);
    g.rotate(rock * 1.3);
    g.translate(4 + 5.4, hop - 24);
    g.rotate(m.tilt * 0.16 - m.recoil * 0.06 + Math.sin(t * 1.3) * 0.03);
    const head = kit.blob([-9.4, 0.6, -8.4, -5.4, -3.4, -8.6, 3.4, -8.4, 8.4, -5, 9.4, 0.6, 7.4, 5.6, 2, 8, -4.4, 7.4, -8.4, 4.6], 0.5);
    const hp: Part[] = [
      { path: kit.circle(6.4, -8, 2.8), fill: FUR_FAR },
      { path: kit.circle(-6.4, -7.6, 3), fill: FUR },
      { path: head, fill: FUR, shade: FUR_SHADE, shadeDx: 1.5, shadeDy: -1.7 },
    ];
    kit.group(g, hp, INK_W);
    g.fillStyle = FUR_SHADE;
    g.fill(kit.circle(-6.3, -7.5, 1.4));
    kit.clipped(g, head, () => {
      // 이마의 임금 왕(王) 자와 볼의 줄
      bar(g, kit, [-2.4, -7.4, 4, -7.6], 1.2, STRIPE, 11);
      bar(g, kit, [-1.6, -5.4, 3.4, -5.6], 1.1, STRIPE, 12);
      bar(g, kit, [0.9, -8.6, 0.9, -4.4], 1, STRIPE, 13);
      bar(g, kit, [-10, -1.6, -6.4, -0.6], 1.5, STRIPE, 14);
      bar(g, kit, [-9.6, 2, -6.4, 2], 1.4, STRIPE, 15);
      bar(g, kit, [-8, 5.4, -5.4, 4.4], 1.2, STRIPE, 16);
      // 주둥이
      g.fillStyle = MUZZLE;
      g.fill(kit.ellipse(3.6, 4.2, 5.6, 3.9));
    });
    // 눈: 크고 둥글다. 두 눈동자가 딴 데를 본다
    const eye = (x: number, y: number, r: number, px: number, py: number): void => {
      g.fillStyle = P.ink;
      g.fill(kit.circle(x, y, r + 0.75));
      if (m.mood === 'out' || m.mood === 'wince') {
        g.fillStyle = MUZZLE;
        g.fill(kit.circle(x, y, r));
        eyeMark(g, kit, x, y, r * 0.52, m.mood);
        return;
      }
      g.fillStyle = P.celadon;
      g.fill(kit.circle(x, y, r));
      g.strokeStyle = P.jade;
      g.lineWidth = 0.7;
      g.stroke(kit.circle(x, y, r * 0.62));
      g.fillStyle = P.ink;
      g.fill(kit.circle(x + px * r, y + py * r + m.tilt * r * 0.2, r * 0.3));
      if (m.mood === 'blink') {
        g.fillStyle = FUR;
        g.fill(kit.circle(x, y, r + 0.05));
        ink(g, kit, [x - r, y + 0.2, x + r, y + 0.2], 0.8, 0.8);
      }
    };
    eye(-2.6, -1.4, 3, 0.2, -0.22);
    eye(5.6, -1.6, 2.6, 0.26, 0.24);
    // 코, 이를 드러낸 입, 수염
    g.fillStyle = NOSE;
    g.fill(kit.blob([1.9, 2, 5.4, 1.9, 3.7, 4], 0.35));
    const mouth = kit.blob([-0.6, 5, 3.7, 5.9, 7.6, 4.8, 6.4, 7.1, 3.4, 7.7, 0.4, 7], 0.45);
    kit.group(g, [{ path: mouth, fill: STRIPE }], INK_W * 0.4);
    kit.clipped(g, mouth, () => {
      g.fillStyle = P.white;
      g.fill(kit.poly([0.2, 4.8, 1.4, 6.9, 2.4, 5.4, 3.5, 7.2, 4.6, 5.5, 5.7, 6.9, 6.9, 4.7]));
    });
    ink(g, kit, [-1.4, 4.4, -6.4, 3.6], 0.55, 0.2, STRIPE, 21);
    ink(g, kit, [-1.4, 5.6, -6, 6.4], 0.55, 0.2, STRIPE, 22);
    ink(g, kit, [8.4, 4.2, 11.6, 3.4], 0.55, 0.2, STRIPE, 23);
    g.restore();

    // ── 연장 쥔 앞발 ──
    const [px, py] = handIn(m, 10.4, -5.4);
    arm(g, kit, 5.6, -14.6 + hop, px, py, 2.9, 2.2, FUR, FUR);

    gust(g, kit, m, -26, -6, 17, P.celadon);
    g.restore();
  },
};

export default rig;
