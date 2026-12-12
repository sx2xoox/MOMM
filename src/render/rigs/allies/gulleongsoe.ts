/**
 * 굴렁쇠. 서서 구르는 쇠테 하나. 원점은 테가 땅에 닿는 점이다.
 * 구르는 것은 테에 박힌 이음쇠와 두 줄의 흰 금이 테를 따라 도는 것으로 보인다. 빠를수록 빨리 돌고 뒤로 바람 금이 끌린다.
 * 누우면(anim 'stun' → pose.downed) 땅에 엎어진 납작한 타원. 감기면(anim 'windup' → pose.dash) 테를 따라 흰 보랏빛 번개가 돈다.
 * recoil(닭을 칠 때)에 닿은 자리에서 불티가 튄다.
 */
import { P } from '../../palette';
import type { AllyRig } from '../api';
import { TAU, clamp01 } from '../creatures/_body';

const IRON = '#8d97a8';
const IRON_SHADE = '#5d6678';
const IRON_LIT = '#c9d1de';
const R = 11;
/** 테의 굵기(먹 테 빼고) */
const BAND = 2.3;
const W = 1.35;

const rig: AllyRig = {
  height: 24,
  draw(g, pose, kit) {
    const t = pose.t;
    const run = clamp01(pose.move);
    const hit = clamp01(pose.recoil);
    const wound = pose.dash > 0;
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';

    if (pose.downed) {
      // 누운 테: 땅 위의 납작한 고리. 막 쓰러져 잘게 떤다
      const wob = Math.sin(t * 9) * 0.25;
      const ring = new Path2D();
      ring.ellipse(0, -1.6, R + 0.6, 3.6 + wob, 0, 0, TAU);
      ring.ellipse(0, -1.6, R - BAND, 3.6 - BAND * 0.45 + wob, 0, 0, TAU);
      g.fillStyle = P.ink;
      g.lineWidth = W * 2;
      g.strokeStyle = P.ink;
      g.stroke(ring);
      g.fillStyle = IRON;
      g.fill(ring, 'evenodd');
      // 그림자 면: 앞쪽 반
      kit.clipped(g, ring, () => {
        g.fillStyle = IRON_SHADE;
        g.fillRect(-R - 2, -1.2, R * 2 + 4, 6);
      });
      g.restore();
      return;
    }

    // 달릴수록 앞으로 조금 기운다. 느릴 때는 비틀거린다
    const lean = run * 0.12 + (1 - run) * Math.sin(t * 2.1) * 0.05;
    g.rotate(lean);
    const cy = -R - 0.4;
    // 도는 각도: 가만있어도 아주 천천히 흔들린다
    const spin = t * (0.6 + 15 * run) + Math.sin(t * 1.3) * 0.2 * (1 - run);

    // 바람 금: 뒤로 끌린다
    if (run > 0.2) {
      g.strokeStyle = kit.alpha(P.celadon, 0.5 * run);
      g.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        const y = cy - 5 + i * 5;
        const len = 5 + 5 * run + (i === 1 ? 3 : 0);
        g.beginPath();
        g.moveTo(-R - 2.5, y);
        g.lineTo(-R - 2.5 - len, y);
        g.stroke();
      }
    }

    // 쇠테: 먹 테를 두른 고리 하나
    const ring = new Path2D();
    ring.arc(0, cy, R, 0, TAU);
    ring.arc(0, cy, R - BAND, 0, TAU, true);
    g.strokeStyle = P.ink;
    g.lineWidth = W * 2;
    g.stroke(ring);
    g.fillStyle = IRON;
    g.fill(ring, 'evenodd');
    // 그림자 면: 아래 · 뒤쪽 테가 어둡다
    kit.clipped(g, ring, () => {
      g.fillStyle = IRON_SHADE;
      g.beginPath();
      g.arc(1.4, cy + 1.6, R + 1, 0, TAU);
      g.arc(0, cy, R + 4, 0, TAU, true);
      g.fill('evenodd');
      g.fillStyle = IRON_LIT;
      g.beginPath();
      g.arc(0, cy, R - BAND * 0.55, Math.PI * 1.08, Math.PI * 1.42);
      g.lineWidth = 0.7;
      g.strokeStyle = IRON_LIT;
      g.stroke();
    });
    // 구르는 표: 이음쇠 하나와 흰 금 둘이 테를 따라 돈다
    const mid = R - BAND / 2;
    const joint = spin;
    g.fillStyle = P.ink;
    g.fill(kit.ellipse(Math.cos(joint) * mid, cy + Math.sin(joint) * mid, 1.7, 1.25, joint));
    g.fillStyle = IRON_LIT;
    g.fill(kit.ellipse(Math.cos(joint) * mid, cy + Math.sin(joint) * mid, 0.8, 0.6, joint));
    g.strokeStyle = P.paperLit;
    g.lineWidth = 0.75;
    for (let i = 1; i <= 2; i++) {
      const a = spin + (i * TAU) / 3;
      g.beginPath();
      g.arc(0, cy, mid, a - 0.32, a + 0.32);
      g.stroke();
    }

    // 감긴 테: 번개가 테를 따라 돈다
    if (wound) {
      const n = 3;
      g.lineJoin = 'miter';
      for (let pass = 0; pass < 2; pass++) {
        g.strokeStyle = pass === 0 ? P.ink : P.violet;
        g.lineWidth = pass === 0 ? 2.4 : 1.1;
        g.beginPath();
        for (let i = 0; i < n; i++) {
          const a0 = -spin * 1.3 + (i * TAU) / n;
          for (let j = 0; j <= 4; j++) {
            const a = a0 + j * 0.22;
            const r = R + 1.8 + (j % 2 ? 2.2 : 0) * (0.6 + 0.4 * Math.sin(t * 31 + i));
            const x = Math.cos(a) * r;
            const y = cy + Math.sin(a) * r;
            if (j === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
          }
        }
        g.stroke();
      }
      g.lineJoin = 'round';
    }

    // 친 순간: 닿은 앞쪽에서 불티
    if (hit > 0.05) {
      g.fillStyle = kit.alpha(P.violet, hit);
      for (let i = 0; i < 4; i++) {
        const a = -0.9 + i * 0.5;
        const rr = R + 2 + (1 - hit) * 7;
        g.fill(kit.circle(Math.cos(a) * rr, cy + Math.sin(a) * rr, 0.9 + hit * 0.7));
      }
    }
    g.restore();
  },
};

export default rig;
