/**
 * 도깨비불. 땅에서 한 뼘 떠서 따라다니는 푸른 불. 스스로 빛난다 — 먹 테두리 없이 빛 세 겹.
 * 눈 두 점이 있어 어느 쪽을 보는지 안다. 움직이면 불꼬리가 뒤로 눕고, recoil(쏠 때)에 확 커진다.
 */
import { P } from '../../palette';
import type { AllyRig } from '../api';
import { clamp01 } from '../creatures/_body';

const DEEP = '#2f8fd6';
const MID = P.wisp;
const CORE = '#f2fdff';

const rig: AllyRig = {
  height: 24,
  draw(g, pose, kit) {
    const t = pose.t;
    const run = clamp01(pose.move);
    const flare = clamp01(pose.recoil);
    const f = 0.96 + 0.1 * kit.noise(t * 8, 3) + 0.05 * kit.noise(t * 21, 9) + 0.22 * flare;
    const cy = -11.5 + Math.sin(t * 2.6) * 1.4;
    // 불꼬리가 눕는 쪽: 달리면 뒤(-x)로
    const lean = -run * 6 + kit.noise(t * 4, 5) * 1.6;
    const r = 5.6 * f;
    const top = cy - r * 2.05 - run * 0.6;
    g.save();

    // 바닥에 떨어진 빛
    g.fillStyle = kit.alpha(MID, 0.16 + 0.1 * flare);
    g.fill(kit.ellipse(0, 0, 7.5 + flare * 3, 2.2 + flare * 0.8));
    // 둘레의 빛무리
    g.fillStyle = kit.alpha(MID, 0.13 + 0.12 * flare);
    g.fill(kit.circle(0, cy - 1, r * 2.1));

    // 떨어져 나가는 불티 셋: 위로 오르며 작아진다
    for (let i = 0; i < 3; i++) {
      const u = (t * 0.9 + i / 3) % 1;
      const sx = lean * (0.5 + u * 0.9) + Math.sin(t * 3 + i * 2.1) * 1.6 + (i - 1) * 2.4;
      const sy = top + 3 - u * 8;
      g.fillStyle = kit.alpha(MID, 0.9 * (1 - u));
      g.fill(kit.circle(sx, sy, 1.15 * (1 - u * 0.7)));
    }

    // 겉불: 방울 꼴, 꼬리가 위로 뾰족하다
    const flame = (rr: number, tip: number, ln: number): Path2D =>
      kit.blob(
        [
          0, cy + rr,
          rr * 0.98, cy + rr * 0.1,
          rr * 0.62 + ln * 0.3, cy - rr * 0.95,
          ln * 0.75 + Math.sin(t * 9) * 0.5, tip,
          -rr * 0.5 + ln * 0.45, cy - rr * 0.8,
          -rr, cy + rr * 0.05,
        ],
        0.6,
      );
    g.fillStyle = DEEP;
    g.fill(flame(r, top, lean));
    // 옆으로 갈라진 작은 혀 하나
    const lick = Math.sin(t * 5.3) * 0.9;
    g.fill(kit.blob([-r * 0.9, cy - r * 0.2, -r * 0.2, cy - r * 0.6, -r * 0.75 + lean * 0.5 + lick, cy - r * 1.55, -r * 1.05 + lean * 0.2, cy - r * 0.8], 0.6));
    g.fillStyle = MID;
    g.fill(flame(r * 0.76, top + r * 0.62, lean * 0.7));
    g.fillStyle = CORE;
    g.fill(kit.blob([0.4, cy + r * 0.52, r * 0.5, cy + r * 0.08, r * 0.2 + lean * 0.15, cy - r * 0.5, -r * 0.42, cy + r * 0.02], 0.6));

    // 눈: 먹 점 둘. 쏠 때는 가늘게 뜬다
    g.fillStyle = P.ink;
    const ey = cy + r * 0.05;
    const eh = 1.25 * (1 - 0.55 * flare);
    g.fill(kit.ellipse(0.6, ey, 0.85, eh));
    g.fill(kit.ellipse(3.4, ey - 0.1, 0.85, eh));
    g.restore();
  },
};

export default rig;
