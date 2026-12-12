/**
 * 팽이. 채로 쳐서 돌린 나무 팽이가 닭 사이를 돌아다닌다.
 * 도는 것은 몸통의 줄무늬가 옆으로 흘러서, 그리고 축이 끄덕끄덕 세차운동을 해서 보인다.
 * recoil(부딪칠 때)에 한 번 크게 기울고 불티가 튄다. 수명이 1초 아래로 남으면 힘이 빠져 크게 비틀거린다.
 */
import { P } from '../../palette';
import type { AllyRig, G } from '../api';
import type { Part } from '../kit';
import { TAU, clamp01 } from '../creatures/_body';

const WOOD = '#a08b72';
const WOOD_SHADE = '#74624f';
const BAND = '#34507f';
const BAND_DARK = '#1d2b4a';
const IRON = '#808a9a';
const W = 1.5;

const rig: AllyRig = {
  height: 19,
  draw(g, pose, kit) {
    const t = pose.t;
    const run = clamp01(pose.move);
    const hit = clamp01(pose.recoil);
    const spin = t * 17;
    // 다 돌아 간다(남은 수명 1초 아래): 0 → 1 로 커지며 축이 크게 휘청이고 몸이 옆으로 비틀거린다
    const tired = pose.life !== undefined && pose.life < 1 ? 1 - clamp01(pose.life) : 0;
    // 축이 원을 그리며 끄덕인다. 달리면 앞으로 쏠린다
    const tilt = Math.sin(t * 2.7) * 0.09 + run * 0.16 + Math.sin(t * 30) * 0.2 * hit + Math.sin(t * 6.5) * 0.42 * tired;
    g.save();
    if (tired > 0) g.translate(Math.sin(t * 6.5 + 0.6) * 2.2 * tired, 0);
    g.lineJoin = 'round';
    g.lineCap = 'round';

    // 땅을 긁는 자국: 끝이 닿은 자리에서 도는 방향으로 짧은 호
    g.strokeStyle = kit.alpha(P.celadon, 0.5 + 0.4 * hit);
    g.lineWidth = 0.9;
    for (let i = 0; i < 2; i++) {
      const a = spin * 0.5 + i * Math.PI;
      g.beginPath();
      g.ellipse(0, 0.2, 6.4 + hit * 3, 1.7 + hit * 0.6, 0, a, a + 1.5);
      g.stroke();
    }

    g.rotate(tilt);

    // ── 몸: 위는 둥근 어깨, 아래는 뾰족한 원뿔 ──
    const body = kit.blob([0, -0.4, 4.2, -6, 7.4, -10.4, 7.6, -14, 5.4, -16.6, -5.4, -16.6, -7.6, -14, -7.4, -10.4, -4.2, -6], 0.38);
    const top = kit.ellipse(0, -16.4, 5.6, 1.7);
    const knob = kit.limb(0, -16.6, 1.2, 0, -18.8, 1);
    const tip = kit.poly([-1.2, -2.4, 1.2, -2.4, 0, 0.6]);
    const parts: Part[] = [
      { path: tip, fill: IRON },
      { path: knob, fill: WOOD_SHADE },
      { path: body, fill: WOOD, shade: WOOD_SHADE, shadeDx: 1.9, shadeDy: -0.6 },
      { path: top, fill: '#b8a58c' },
    ];
    kit.group(g, parts, W);

    kit.clipped(g, body, () => {
      // 쪽빛 띠와 옥빛 줄: 띠는 그대로 있고, 그 위의 흰 금이 옆으로 흐른다
      g.fillStyle = BAND;
      g.fill(kit.poly([-8, -14.2, 8, -14.2, 8, -10.6, -8, -10.6]));
      g.fillStyle = BAND_DARK;
      g.fill(kit.poly([3.6, -14.2, 8, -14.2, 8, -10.6, 3.6, -10.6]));
      g.fillStyle = P.jade;
      g.fill(kit.poly([-8, -9.8, 8, -9.8, 6.4, -8.4, -6.4, -8.4]));
      for (let i = 0; i < 4; i++) {
        const a = spin + (i * TAU) / 4;
        if (Math.cos(a) <= 0.05) continue;
        const x = Math.sin(a) * 7.4;
        const w = 0.5 + Math.cos(a) * 1.1;
        g.fillStyle = P.paperLit;
        g.fill(kit.poly([x - w, -14.2, x + w, -14.2, x + w, -10.6, x - w, -10.6]));
      }
      // 원뿔의 나이테 금 둘
      g.fillStyle = WOOD_SHADE;
      g.fill(kit.poly([-6, -6.9, 6, -6.9, 5.4, -6.2, -5.4, -6.2]));
      g.fill(kit.poly([-3.6, -4.2, 3.6, -4.2, 3, -3.6, -3, -3.6]));
    });
    seam(g, -7.6, -14.2, 7.6, -14.2);
    seam(g, -7.5, -10.6, 7.5, -10.6);

    // 도는 바람: 어깨 양옆에서 번갈아 스치는 금
    g.strokeStyle = kit.alpha(P.celadon, 0.75);
    g.lineWidth = 1;
    const side = Math.floor(t * 9) % 2 ? 1 : -1;
    g.beginPath();
    g.moveTo(side * 9.4, -15);
    g.quadraticCurveTo(side * 11.6, -12.6, side * 9.8, -10);
    g.stroke();
    g.beginPath();
    g.moveTo(-side * 9, -9.6);
    g.quadraticCurveTo(-side * 10.4, -8, -side * 8.2, -6.4);
    g.stroke();

    // 부딪친 순간의 불티
    if (hit > 0.05) {
      g.fillStyle = kit.alpha(P.wisp, hit);
      for (let i = 0; i < 4; i++) {
        const a = -0.5 + i * 0.33;
        const r = 9 + (1 - hit) * 7;
        g.fill(kit.circle(Math.cos(a) * r, -11 + Math.sin(a) * r, 1.1 * hit + 0.3));
      }
    }
    g.restore();
  },
};

/** 띠의 위아래 먹 금 */
function seam(g: G, x0: number, y0: number, x1: number, y1: number): void {
  g.strokeStyle = P.ink;
  g.lineWidth = 0.7;
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
}

export default rig;
