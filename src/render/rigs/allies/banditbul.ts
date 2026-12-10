/**
 * 반딧불 떼. 여덟 마리가 느슨한 무리로 맴돈다. 스스로 빛난다 — 벌레 몸은 먹 점 하나, 나머지는 빛이다.
 * 저마다 다른 박자로 켜졌다 꺼진다. 움직이면 무리가 뒤로 늘어지고, recoil(쏠 때)에 한꺼번에 환해지며 퍼진다.
 */
import { P } from '../../palette';
import type { AllyRig } from '../api';
import { TAU, clamp01 } from '../creatures/_body';

const GLOW = '#d6f7a8';
const LAMP = '#8fd65a';
const N = 8;

const rig: AllyRig = {
  height: 26,
  draw(g, pose, kit) {
    const t = pose.t;
    const run = clamp01(pose.move);
    const burst = clamp01(pose.recoil);
    const spread = 1 + 0.45 * burst * burst;
    g.save();

    // 바닥에 떨어진 빛. 무리를 감싸는 큰 원은 두지 않는다 — 비눗방울처럼 보인다
    g.fillStyle = kit.alpha(GLOW, 0.09 + 0.08 * burst);
    g.fill(kit.ellipse(-run * 2, 0, 9 * spread, 2.3));

    for (let i = 0; i < N; i++) {
      const h1 = kit.hash(i * 7 + 3);
      const h2 = kit.hash(i * 13 + 5);
      const h3 = kit.hash(i * 29 + 11);
      const w = 0.9 + h1 * 1.1;
      const a = t * w + h2 * TAU;
      const rx = (4.5 + h3 * 7.5) * spread;
      const ry = (3 + h1 * 6.5) * spread;
      // 8 자를 그리며 돈다. 뒤처진 놈일수록(lag) 달릴 때 더 뒤로 밀린다
      const lag = h2;
      const x = Math.cos(a) * rx - run * (2 + lag * 9);
      const y = -13 + Math.sin(a * 1.31 + h3 * 4) * ry + Math.sin(t * 5 + i) * 0.5;
      const on = Math.max(0, Math.sin(t * (2 + h3 * 2.2) + h1 * TAU));
      const lit = Math.min(1, 0.3 + 0.7 * on + burst);
      // 날아가는 쪽으로 빛이 짧게 끌린다
      const vx = -Math.sin(a) * rx * w;
      const vy = Math.cos(a * 1.31 + h3 * 4) * ry * w * 1.31;
      const vl = Math.hypot(vx, vy) || 1;
      const tx = (-vx / vl) * 2.6;
      const ty = (-vy / vl) * 2.6;

      g.fillStyle = kit.alpha(GLOW, 0.16 * lit);
      g.fill(kit.circle(x, y, 2.4 + 1.3 * lit));
      // 날개 둘: 종이 위에서도 벌레로 읽히게
      const nx = -ty / 2.6;
      const ny = tx / 2.6;
      const bx = x - tx * 0.42;
      const by = y - ty * 0.42;
      const beat = Math.sin(t * 38 + i * 2) > 0 ? 1.9 : 1.3;
      g.strokeStyle = kit.alpha(P.moon, 0.75);
      g.lineWidth = 0.7;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(bx + nx * beat - tx * 0.25, by + ny * beat - ty * 0.25);
      g.moveTo(bx, by);
      g.lineTo(bx - nx * beat - tx * 0.25, by - ny * beat - ty * 0.25);
      g.stroke();
      // 몸: 먹 알갱이. 꽁무니에 등불
      g.fillStyle = P.ink;
      g.fill(kit.ellipse(bx, by, 1.25, 0.85, Math.atan2(ty, tx)));
      g.fillStyle = kit.mix(LAMP, GLOW, lit);
      g.fill(kit.circle(x + tx * 0.12, y + ty * 0.12, 0.95 + 0.5 * lit));
      if (lit > 0.6) {
        g.fillStyle = P.white;
        g.fill(kit.circle(x + tx * 0.12, y + ty * 0.12, 0.5 * lit));
      }
    }
    g.restore();
  },
};

export default rig;
