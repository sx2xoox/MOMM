/**
 * 부엉이. 꼿꼿이 서서 눈만 크게 뜨고 있다. 발은 거의 움직이지 않는다 — 걸을 때는 몸을 좌우로 흔들 뿐이다.
 * 청자빛 눈 두 개가 이 몸의 전부다.
 */
import { P } from '../../palette';
import type { CreatureRig } from '../api';
import type { Part } from '../kit';
import { INK_W, arm, enter, eyeMark, gust, handIn, ink, motion } from './_body';
import type { MotionSpec } from './_body';

const PLUME = '#75819f';
const PLUME_SHADE = '#56617f';
const WING = '#4d5775';
const WING_SHADE = '#3b4460';
const FACE = '#e3e8f0';
const CHEST = '#cfd6e2';
const FOOT = '#b9b3a2';
const BEAK = '#3a3d48';

const HAND = { x: 10, y: -11.5 };
const SPEC: MotionSpec = { freq: 2.4, lie: { kind: 'topple', h: 28, back: 9 }, hand: HAND, seed: 3, soft: 0.9 };

const rig: CreatureRig = {
  height: 31,
  hand: HAND,
  draw(g, pose, kit) {
    const m = motion(pose, SPEC);
    const { run, ph, dash, t } = m;
    const out = m.downed;
    enter(g, m);

    // 걸음: 종종걸음에 몸이 좌우로 기운다
    const rock = Math.sin(ph) * 0.09 * run;
    const hop = -Math.abs(Math.sin(ph)) * 1.3 * run;
    const fa = Math.max(0, Math.sin(ph)) * 1.8 * run;
    const fb = Math.max(0, -Math.sin(ph)) * 1.8 * run;
    const up = out ? 2.4 : 0;

    // 발: 발가락 셋
    const foot = (x: number, y: number, far: boolean): void => {
      const c = far ? '#8f8a7c' : FOOT;
      kit.group(
        g,
        [
          { path: kit.limb(x, y - 2.6 - up, 1.2, x + 0.2, y - 0.9, 1), fill: c },
          { path: kit.limb(x, y - 0.9, 0.95, x + 3.3, y - 0.6, 0.7), fill: c },
          { path: kit.limb(x, y - 0.9, 0.95, x - 2.2, y - 0.55, 0.7), fill: c },
          { path: kit.limb(x, y - 0.9, 0.95, x + 1.2, y - 0.2, 0.7), fill: c },
        ],
        INK_W * 0.75,
      );
    };
    foot(-3.6, -fb - up * 0.4, true);
    foot(3, -fa, false);

    g.save();
    g.translate(0, hop + m.breath * 0.3);
    g.rotate(rock);

    // 꽁지깃
    kit.group(
      g,
      [
        { path: kit.feather(-5, -5.5, 7.5, 3.4, 2.05, 0.1), fill: WING_SHADE },
        { path: kit.feather(-4, -5, 7, 3.4, 1.75, 0), fill: WING },
      ],
      INK_W,
    );

    // 몸과 머리: 덩어리 하나
    const body = kit.egg(-0.4, -11.4, 18.6, 20.4, 0.35, Math.PI);
    const head = kit.ellipse(0.8, -21.4, 9.4, 8.2);
    const tuft = (x: number, lean: number): Path2D => kit.blob([x - 2.3, -26.4, x + lean * (1 + dash), -32.2 + dash * 2.5, x + 2.3, -26.8], 0.3);
    const parts: Part[] = [
      { path: tuft(-5.4, -1.6), fill: PLUME_SHADE },
      { path: tuft(6.2, 1.4), fill: PLUME },
      { path: body, fill: PLUME, shade: PLUME_SHADE, shadeDx: 1.5, shadeDy: -2 },
      { path: head, fill: PLUME, shade: PLUME_SHADE, shadeDx: 1.4, shadeDy: -1.4 },
    ];
    kit.group(g, parts, INK_W);
    // 가슴: 밝은 바탕에 갈매기 무늬 석 줄
    const chest = kit.blob([10, -17, 9.6, -8, 4.6, -1.8, -1.6, -2.4, 0.6, -9, 2.6, -15]);
    kit.clipped(g, body, () => {
      g.fillStyle = CHEST;
      g.fill(chest);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3 - (r === 2 ? 1 : 0); c++) {
          const x = 2.6 + c * 2.9 + (r % 2) * 1.3;
          const y = -13.2 + r * 3.4;
          ink(g, kit, [x - 1.1, y - 0.7, x, y + 0.5, x + 1.1, y - 0.7], 0.75, 0.75, PLUME_SHADE, r * 3 + c);
        }
      }
    });

    // 얼굴: 밝은 낯에 큰 눈 둘. 몸이 오른쪽을 보므로 먼 눈이 부리 너머에 있다
    const disc = kit.blob([-5.6, -22, -3.4, -26.6, 2.2, -27.4, 7.6, -26.2, 9.9, -22, 8.6, -17.6, 4.4, -15.4, -1.6, -16.4, -5, -18.6], 0.5);
    kit.clipped(g, head, () => {
      g.fillStyle = FACE;
      g.fill(disc);
    });
    const look = m.tilt * 0.7;
    const eye = (x: number, y: number, r: number): void => {
      g.fillStyle = P.ink;
      g.fill(kit.circle(x, y, r + 0.8));
      if (m.mood === 'out') {
        g.fillStyle = FACE;
        g.fill(kit.circle(x, y, r));
        eyeMark(g, kit, x, y, r * 0.5, 'out');
        return;
      }
      if (m.mood === 'wince') {
        g.fillStyle = PLUME;
        g.fill(kit.circle(x, y, r));
        eyeMark(g, kit, x, y, r * 0.55, 'wince', P.ink);
        return;
      }
      g.fillStyle = P.celadon;
      g.fill(kit.circle(x, y, r));
      g.fillStyle = P.ink;
      g.fill(kit.circle(x + r * 0.16, y + look * r * 0.3, r * 0.54));
      g.fillStyle = P.white;
      g.fill(kit.circle(x + r * 0.42, y - r * 0.36 + look * r * 0.3, r * 0.22));
      if (m.mood === 'blink') {
        // 눈꺼풀이 위에서 내려온다
        g.save();
        g.clip(kit.circle(x, y, r));
        g.fillStyle = PLUME;
        g.fillRect(x - r, y - r, r * 2, r * 1.5);
        g.restore();
        ink(g, kit, [x - r, y + r * 0.5, x + r, y + r * 0.5], 0.8, 0.8);
      }
    };
    eye(7.3, -21.6, 2.7);
    eye(0.6, -21.6, 3.9);
    // 눈썹처럼 내려온 깃: 늘 못마땅한 낯
    ink(g, kit, [-4, -26.4, 0.6, -26.6, 4.4, -24.6], 1.5, 0.7, PLUME_SHADE, 4);
    ink(g, kit, [10, -25.2, 7.4, -25.6, 5, -24.4], 1.2, 0.6, PLUME_SHADE, 5);
    // 부리
    kit.group(g, [{ path: kit.blob([3.6, -20.4, 6.2, -20.2, 5.4, -16.9], 0.3), fill: BEAK }], INK_W * 0.55);

    // 접은 날개
    const wing = kit.blob([-7.6, -17, -3, -18.4, -0.4, -13, -2.2, -6, -6.4, -1.6, -9.2, -7.6, -9.4, -13], 0.5);
    kit.group(g, [{ path: wing, fill: WING, shade: WING_SHADE, shadeDx: 1.1, shadeDy: -1.2 }], INK_W);
    kit.clipped(g, wing, () => {
      ink(g, kit, [-7.6, -12, -5.6, -8.8, -5.2, -5], 0.8, 0.4, WING_SHADE, 7);
      ink(g, kit, [-4.6, -13.4, -2.8, -10, -3, -6.4], 0.8, 0.4, WING_SHADE, 8);
    });
    g.restore();

    // ── 연장 쥔 날개 끝 ──
    const [px, py] = handIn(m, 9, -6);
    arm(g, kit, 3.4, -13.6 + hop, px, py, 2.9, 1.7, WING, PLUME);

    gust(g, kit, m, -24, -6, 13, P.celadon);
    g.restore();
  },
};

export default rig;
