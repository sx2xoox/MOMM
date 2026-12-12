/**
 * 도깨비. 땅딸막하고 어깨가 넓다. 뿔 하나, 삐죽한 머리털, 아래에서 올라온 송곳니.
 * 살빛은 푸르스름한 잿빛이고 방망이를 등에 멨다. 허리끈 매듭만 옥빛이다.
 */
import { P } from '../../palette';
import type { CreatureRig, G } from '../api';
import type { DrawKit, Part } from '../kit';
import { INK_W, arm, enter, eyeMark, gust, handIn, ink, leg, motion, step } from './_body';
import type { MotionSpec } from './_body';

const SKIN = '#7f9db2';
const SKIN_SHADE = '#5c7a91';
const SKIN_FAR = '#4b667b';
const HAIR = '#262d42';
const HORN = '#ece5d2';
const HORN_SHADE = '#b9ae92';
const CLOTH = '#34507f';
const CLOTH_SHADE = '#22355a';
const CLUB = '#57493f';
const CLUB_SHADE = '#3c322c';
const STUD = '#9aa3b0';

const HAND = { x: 11.5, y: -14 };
const SPEC: MotionSpec = { freq: 2.3, lie: { kind: 'topple', h: 30, back: 9.5 }, hand: HAND, seed: 5, soft: 0.75 };

const rig: CreatureRig = {
  height: 34,
  hand: HAND,
  draw(g, pose, kit) {
    const m = motion(pose, SPEC);
    const { run, ph, dash, t } = m;
    const out = m.downed;
    enter(g, m);

    // 쿵쿵 걷는다: 몸이 크게 오르내리고 좌우로 실린다
    const stomp = -Math.abs(Math.sin(ph)) * 1.7 * run + m.breath * 0.35;
    const sway = Math.sin(ph) * 0.05 * run;
    const [as, al] = step(ph, 3.6 * run, 3.2 * run);
    const [bs, bl] = step(ph + Math.PI, 3.6 * run, 3.2 * run);
    const splay = out ? 1.6 : 0;
    const kickUp = out ? Math.sin(t * 3.1) * 0.5 : 0;

    // ── 다리: 짧고 굵다 ──
    kit.group(g, [{ path: leg(kit, -3.4, -9, 3.1, -4.2 + bs - dash * 3 - splay, bl - kickUp, 2.5, 3.3), fill: SKIN_FAR }], INK_W * 0.9);

    g.save();
    g.translate(0, stomp);
    g.rotate(sway + dash * 0.1);

    // 등에 멘 방망이: 손잡이가 아래, 굵은 머리가 어깨 위로 솟는다
    if (!out) club(g, kit);

    // 먼 쪽 팔
    kit.group(g, [{ path: kit.limb(-4.6, -20, 3, -8.4 - dash * 2 + splay * 0.4, -12 + Math.sin(ph + Math.PI) * 1.6 * run, 2.5), fill: SKIN_FAR }], INK_W * 0.9);

    // 몸통
    const torso = kit.blob([-8.6, -19.6, -6, -24.2, 0.6, -25, 7, -23.4, 9.4, -18, 8.2, -11.6, 1, -9.4, -6.8, -10.8], 0.5);
    kit.group(g, [{ path: torso, fill: SKIN, shade: SKIN_SHADE, shadeDx: 1.5, shadeDy: -1.9 }], INK_W);
    // 배꼽 하나
    ink(g, kit, [3.6, -14.2, 4.4, -13.4], 0.9, 0.6, SKIN_SHADE, 2);
    g.restore();

    // 가까운 다리 (허리 가리개보다 먼저)
    kit.group(g, [{ path: leg(kit, 3, -9, 3.3, 3.4 + as + dash * 3 + splay, al + kickUp, 2.6, 3.4), fill: SKIN }], INK_W * 0.9);

    g.save();
    g.translate(0, stomp);
    g.rotate(sway + dash * 0.1);
    // 허리 가리개: 톱니진 단, 옥빛 끈
    const skirt = kit.poly([-8, -12.8, 8.6, -13.4, 9.4, -7.4, 6.6, -5.6, 4, -7.6, 1, -5.4, -2, -7.6, -5, -5.6, -8.4, -7.6]);
    kit.group(g, [{ path: skirt, fill: CLOTH, shade: CLOTH_SHADE, shadeDx: 1, shadeDy: -2.2 }], INK_W);
    g.fillStyle = P.jade;
    g.fill(kit.poly([-8.1, -13.2, 8.7, -13.9, 8.8, -12.3, -8.1, -11.6]));
    kit.group(g, [{ path: kit.circle(6.4, -12.6, 1.5), fill: P.jade }, { path: kit.limb(6.4, -12.4, 0.9, 7.4 + Math.sin(t * 3) * 0.5, -8.2, 0.6), fill: P.jade }], INK_W * 0.6);

    // ── 머리 ──
    const hx = 2.4;
    const hy = -27.4;
    g.translate(hx, hy);
    g.rotate(m.tilt * 0.2 - m.recoil * 0.06);
    // 머리털: 뒤통수에서 사방으로 뻗친다
    const hair = kit.poly([-7.4, 1.4, -10, -1.6, -7.6, -3, -10.4, -6.4, -6.6, -6.4, -7.4, -10, -3.4, -8, -2.4, -11.2, 0.4, -8, 3.4, -9.6, 3.6, -5.4, -2, -1.6]);
    const head = kit.blob([-6.4, -0.6, -5.6, -5, -1, -7.2, 4.4, -6.2, 7.2, -2.4, 7.4, 2.4, 4.4, 5.4, -1, 5.8, -5, 3.6], 0.5);
    // 뿔: 이마 한가운데서 앞으로 굽어 솟는다
    const horn = kit.blob([1.4, -6.2, 4.6, -12.6, 6.6, -13.4, 5.6, -5.6], 0.35);
    const ear = kit.blob([-5, -1.6, -8.4, -3.4, -6.4, 1.6], 0.4);
    const parts: Part[] = [
      { path: hair, fill: HAIR },
      { path: horn, fill: HORN, shade: HORN_SHADE, shadeDx: 1, shadeDy: 0.3 },
      { path: head, fill: SKIN, shade: SKIN_SHADE, shadeDx: 1.2, shadeDy: -1.5 },
      { path: ear, fill: SKIN },
    ];
    kit.group(g, parts, INK_W);
    // 앞머리 한 가닥
    kit.clipped(g, head, () => {
      g.fillStyle = HAIR;
      g.fill(kit.poly([-7, -3, -6, -8, 0, -8, 1.6, -5.4, -1.4, -6, -2.6, -3.4, -4.4, -5]));
    });
    // 눈: 흰자 큰 눈에 굵은 눈썹
    if (m.mood === 'open' || m.mood === 'blink') {
      g.fillStyle = P.ink;
      g.fill(kit.circle(3.2, -1.2, 2.55));
      g.fillStyle = P.white;
      g.fill(kit.circle(3.2, -1.2, 1.9));
      g.fillStyle = P.ink;
      g.fill(kit.circle(3.8, -1 + m.tilt * 0.5, 0.85));
      if (m.mood === 'blink') {
        g.fillStyle = SKIN;
        g.fill(kit.circle(3.2, -1.2, 1.95));
        ink(g, kit, [1.4, -0.9, 5, -0.9], 0.8, 0.8);
      }
    } else {
      eyeMark(g, kit, 3.2, -1.2, 1.7, m.mood);
    }
    ink(g, kit, [0.4, -4.6, 3.4, -4, 6.4, -2.4], 1.7, 0.9, HAIR, 6);
    // 코와 입: 아래턱에서 송곳니가 올라온다
    g.fillStyle = SKIN_SHADE;
    g.fill(kit.circle(6.9, 0.6, 1.3));
    ink(g, kit, [0.6, 2.6, 3.6, 3.5, 6.8, 2.8], 0.9, 0.6);
    kit.group(g, [{ path: kit.poly([2.4, 3.6, 3.2, 0.9, 4.2, 3.7]), fill: P.white }], INK_W * 0.4);
    g.restore();

    // ── 연장 쥔 팔 ──
    const [px, py] = handIn(m, 10, -5);
    arm(g, kit, 5.4, -20 + stomp, px, py, 3.2, 2.6, SKIN, SKIN);

    gust(g, kit, m, -26, -6, 15, P.celadon);
    g.restore();

    // 쓰러지면 방망이는 몸 앞 땅바닥에 굴러 있다
    if (out) {
      g.save();
      g.translate(-16, 12);
      g.rotate(1.45);
      club(g, kit);
      g.restore();
    }
  },
};

function club(g: G, kit: DrawKit): void {
  const path = kit.blob([-6.4, -11, -9, -11.6, -12.4, -22, -15.4, -29.4, -13.4, -33.2, -9.4, -32.6, -8.2, -27, -7.2, -18], 0.45);
  kit.group(g, [{ path, fill: CLUB, shade: CLUB_SHADE, shadeDx: 1.2, shadeDy: -0.6 }], INK_W);
  g.fillStyle = STUD;
  for (const [x, y] of [[-12.6, -30], [-10.6, -27.2], [-12.4, -24.6], [-10.2, -22]] as const) g.fill(kit.circle(x, y, 1.05));
}

export default rig;
