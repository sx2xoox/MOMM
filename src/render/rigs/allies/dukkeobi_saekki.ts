/**
 * 새끼 두꺼비. 조약돌만 한 몸에 눈 하나가 불거졌다. 걷지 않고 폴짝 뛴다.
 * 12px 남짓으로 보이므로 덩어리 셋(몸, 눈, 접은 뒷다리)만 그린다. 등의 독샘 하나만 연둣빛.
 * recoil(뱉을 때)에 입을 벌리고 독 방울을 튀긴다.
 */
import { P } from '../../palette';
import type { AllyRig } from '../api';
import type { Part } from '../kit';
import { clamp01, lerp, tube } from '../creatures/_body';

const SKIN = '#93ad94';
const SKIN_SHADE = '#69856f';
const SKIN_FAR = '#4f6a57';
const BELLY = '#e4e8d6';
const EYE = '#f1ecd2';
const W = 1.35;

const rig: AllyRig = {
  height: 13,
  draw(g, pose, kit) {
    const t = pose.t;
    const run = clamp01(pose.move);
    const spit = clamp01(pose.recoil);
    const ph = t * 2.6 * Math.PI * 2;
    const s = Math.sin(ph);
    const air = Math.max(0, s) * run;
    const land = Math.max(0, -s) * run;
    const jump = -air * 4.4;
    const puff = 0.5 + 0.5 * Math.sin(t * 3);
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';

    // 먼 쪽 앞발 하나
    kit.group(g, [{ path: kit.limb(4.4, -2.6 + jump, 1, 6.2 + air, -0.7 + jump * 0.5, 0.85), fill: SKIN_FAR }], W * 0.85);

    g.save();
    g.translate(0, jump);
    g.scale(1 + land * 0.12, 1 - land * 0.18);
    g.rotate(-air * 0.22);

    // 몸: 뒤가 낮고 앞이 높은 조약돌
    const body = kit.blob([-6.8, -1.6, -6.4, -5.4, -2.8, -8.4, 2.4, -9, 6.2, -7, 7.6, -4, 6, -1, 1, -0.2, -3.8, -0.2], 0.5);
    const eyeBump = kit.circle(3.6, -8.8, 2.5);
    const parts: Part[] = [
      { path: body, fill: SKIN, shade: SKIN_SHADE, shadeDx: 0.9, shadeDy: -1.3 },
      { path: eyeBump, fill: SKIN },
    ];
    kit.group(g, parts, W);
    // 턱과 배: 밝은 면 하나
    kit.clipped(g, body, () => {
      g.fillStyle = BELLY;
      g.fill(kit.blob([8.2, -4.6, 7, 0.4, 0.6, 0.8, 2.6, -2.2 - puff * 0.5, 5.4, -4.2]));
    });
    // 독샘
    g.fillStyle = P.venom;
    g.fill(kit.ellipse(-1.2, -6.6, 1.6, 1, 0.3));
    // 입
    if (spit > 0.15) {
      g.fillStyle = P.ink;
      g.fill(kit.poly([7.5, -4.7, 3.6, -4.5, 6.2, -4.5 + 2.2 * spit]));
    } else {
      kit.stroke(g, [7.5, -4.6, 5.2, -4, 3.2, -4.6], 0.7, 0.45, { color: P.ink, wobble: 0.1 });
    }
    // 눈: 흰자에 가로 눈동자
    const blink = (t * 0.29 + 0.6) % 1 < 0.04;
    if (blink) {
      kit.stroke(g, [2.2, -8.7, 5, -8.7], 0.7, 0.7, { color: P.ink, smooth: false, profile: 'even', wobble: 0 });
    } else {
      g.fillStyle = EYE;
      g.fill(kit.circle(3.7, -8.8, 1.7));
      g.fillStyle = P.ink;
      g.fill(kit.ellipse(4, -8.8, 1.1, 0.55));
    }
    g.restore();

    // 가까운 뒷다리: 앉으면 몸 옆에 접힌 덩어리 하나, 뛰면 뒤로 펴진다
    const hipY = -2.8 + jump * 0.75;
    const hind = tube(kit, [-3.6, hipY, lerp(-0.6, -8, air), lerp(-1.6, -1.8, air) + jump * 0.35, lerp(-1.8, -11, air), -0.8 + jump * 0.12 * air], (u) => lerp(2.6, 1.1, u));
    kit.group(g, [{ path: hind, fill: SKIN, shade: SKIN_SHADE, shadeDx: 0.4, shadeDy: -0.7 }, { path: kit.limb(4.8, -2.4 + jump, 1.1, 6.8 + air * 1.4, -0.8 + jump * 0.5, 0.9), fill: SKIN }], W);

    // 뱉은 독 방울: 앞으로 포물선
    if (spit > 0.03) {
      const u = 1 - spit;
      for (let i = 0; i < 3; i++) {
        const x = 8.4 + u * (6 + i * 2.2);
        const y = -5 + jump - Math.sin(u * Math.PI) * (2.4 + i) + u * 2;
        g.fillStyle = kit.alpha(P.venom, 0.95 * spit + 0.05);
        g.fill(kit.circle(x, y, 1.2 - i * 0.22));
      }
    }
    g.restore();
  },
};

export default rig;
