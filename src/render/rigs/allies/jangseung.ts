/**
 * 장승. 통나무를 깎아 세운 지킴이 — 움직이지 않고 제자리에서 쏜다.
 * 퉁방울눈, 주먹코, 드러낸 이. 허리에 금줄을 둘렀고 옥빛 헝겊이 한 가닥 끼어 있다.
 * recoil(쏘는 순간)에 눈이 도깨비불 빛으로 번쩍이고 몸이 뒤로 젖혀진다.
 */
import { P } from '../../palette';
import type { AllyRig } from '../api';
import type { Part } from '../kit';
import { TAU, clamp01, ink } from '../creatures/_body';

const WOOD = '#8a7764';
const WOOD_SHADE = '#5f5145';
const WOOD_DARK = '#3d342f';
const WOOD_LIT = '#ab9a84';
const TOOTH = '#e8e2cf';
const ROPE = '#c2b27c';
const STONE = '#6a7080';
const STONE_SHADE = '#484d5b';
const W = 1.7;

const rig: AllyRig = {
  height: 46,
  draw(g, pose, kit) {
    const t = pose.t;
    const fire = clamp01(pose.recoil);
    const k = fire * fire;
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';

    // 밑동을 괸 돌 둘
    kit.group(
      g,
      [
        { path: kit.blob([-9.6, 1.6, -8.4, -2.6, -4.4, -3.4, -2.6, 0.6, -5, 2.4], 0.5), fill: STONE, shade: STONE_SHADE, shadeDx: 0.8, shadeDy: -0.9 },
        { path: kit.blob([3.4, 1.8, 4.4, -2, 8, -2.6, 9.8, 0.8, 7, 2.6], 0.5), fill: STONE, shade: STONE_SHADE, shadeDx: 0.8, shadeDy: -0.9 },
      ],
      W * 0.8,
    );

    // 쏘면 뒤로 젖혔다 돌아온다
    g.rotate(-0.07 * k);
    g.translate(-0.8 * k, 0);

    // ── 통나무 몸: 머리 쪽이 조금 굵다 ──
    const post = kit.blob([-5.6, 1.8, -5.9, -14, -6.9, -27, -7.6, -38.4, -6.4, -41.6, 6.8, -41.8, 7.9, -38.2, 7.3, -27, 6.3, -14, 6, 1.8, 0, 2.8], 0.42);
    // 벙거지: 머리 위에 얹은 넓적한 모자
    const hat = kit.blob([-10.6, -40.2, -8.6, -42.4, -5.4, -46.2, 5.8, -46.6, 9, -42.6, 11, -40.2, 0.2, -38.6], 0.42);
    const parts: Part[] = [
      { path: post, fill: WOOD, shade: WOOD_SHADE, shadeDx: 2.3, shadeDy: 0 },
      { path: hat, fill: WOOD_DARK, shade: '#2a2523', shadeDx: 1.5, shadeDy: -1.2 },
    ];
    kit.group(g, parts, W);

    kit.clipped(g, post, () => {
      // 나뭇결 몇 줄
      for (const [x, y0, y1, s] of [[-3.6, -12, -1, 3], [3.4, -9, 1, 5], [-1.4, -6, 0, 7]] as const) {
        kit.stroke(g, [x, y0, x + 0.4, (y0 + y1) / 2, x - 0.2, y1], 0.6, 0.3, { color: WOOD_SHADE, seed: s, wobble: 0.3 });
      }
      // 글씨를 새긴 자리: 세로로 먹 자국 넷(멀리서는 글씨로 읽힌다)
      g.fillStyle = WOOD_LIT;
      g.fill(kit.poly([-2.6, -19.4, 3.4, -19.6, 3, -3.6, -2.4, -3.4]));
    });
    for (let i = 0; i < 4; i++) {
      const y = -17.6 + i * 3.7;
      kit.stroke(g, [-1.2, y, 2.2, y + 0.2], 0.9, 0.7, { color: WOOD_DARK, smooth: false, seed: 20 + i, wobble: 0.2 });
      kit.stroke(g, [0.5, y - 1.1, 0.3 + (i % 2 ? 0.9 : -0.7), y + 1.5], 0.8, 0.4, { color: WOOD_DARK, smooth: false, seed: 30 + i, wobble: 0.2 });
    }

    // ── 금줄: 새끼줄에 흰 종이와 옥빛 헝겊 ──
    const rope = kit.limb(-7.4, -23.2, 1.15, 7.8, -22.2, 1.15);
    kit.group(g, [{ path: rope, fill: ROPE }], W * 0.8);
    for (let i = 0; i < 6; i++) {
      const x = -6 + i * 2.5;
      kit.stroke(g, [x, -23.8 + i * 0.07, x + 1, -21.8 + i * 0.07], 0.5, 0.5, { color: '#85774e', smooth: false, profile: 'even', wobble: 0 });
    }
    const flutter = (i: number): number => Math.sin(t * 2.4 + i * 1.9) * 0.5 + Math.sin(t * 40 + i) * 0.7 * k;
    const strip = (x: number, len: number, fill: string, i: number): Path2D => {
      const f = flutter(i);
      return kit.poly([x - 1, -22, x + 1, -22, x + 1.2 + f, -22 + len, x + f * 0.6, -22 + len - 1.1, x - 1 + f, -22 + len]);
    };
    kit.group(
      g,
      [
        { path: strip(-4, 4.2, P.paperLit, 0), fill: P.paperLit },
        { path: strip(4.6, 4.6, P.paperLit, 2), fill: P.paperLit },
        { path: strip(0.4, 5.4, P.jade, 1), fill: P.jade },
      ],
      W * 0.65,
    );

    // ── 얼굴 ──
    // 눈썹: 한 붓에 치켜 올렸다
    kit.stroke(g, [-6, -37.2, -2.4, -37.8, -0.4, -36], 1.5, 0.7, { color: WOOD_DARK, seed: 4, wobble: 0.2 });
    kit.stroke(g, [7, -37, 4, -37.8, 2, -36], 1.5, 0.7, { color: WOOD_DARK, seed: 6, wobble: 0.2 });
    // 눈: 평소에는 달빛, 쏠 때는 도깨비불
    const eyeFill = k > 0.05 ? kit.mix(P.moon, P.wisp, Math.min(1, k * 1.6)) : P.moon;
    const er = 2.7 + k * 0.7;
    if (k > 0.05) {
      g.fillStyle = kit.alpha(P.wisp, 0.35 * k);
      g.fill(kit.circle(-3.2, -33.6, er + 2.6));
      g.fill(kit.circle(4.2, -33.6, er + 2.6));
    }
    kit.group(g, [{ path: kit.circle(-3.2, -33.6, er), fill: eyeFill }, { path: kit.circle(4.2, -33.6, er), fill: eyeFill }], W * 0.75);
    if (k < 0.5) {
      g.fillStyle = P.ink;
      g.fill(kit.circle(-2.6, -33.4, 1.05));
      g.fill(kit.circle(4.8, -33.4, 1.05));
    } else {
      g.fillStyle = P.white;
      g.fill(kit.circle(-3.2, -33.6, er * 0.5));
      g.fill(kit.circle(4.2, -33.6, er * 0.5));
    }
    // 코: 길쭉한 주먹코
    const nose = kit.blob([0.6, -34.4, 2, -30.6, 2.6, -28.2, 0.5, -27.4, -1.6, -28.2, -0.9, -30.8], 0.5);
    kit.group(g, [{ path: nose, fill: WOOD_LIT, shade: WOOD, shadeDx: 0.7, shadeDy: -0.5 }], W * 0.7);
    // 입: 이를 드러냈다. 쏠 때 벌어진다
    const open = 1 + k * 0.9;
    const mouth = kit.poly([-4.8, -26.4, 5.8, -26.6, 5.2, -26.4 + 2.6 * open, -4.2, -26.2 + 2.6 * open]);
    kit.group(g, [{ path: mouth, fill: TOOTH }], W * 0.8);
    for (let i = 1; i < 5; i++) {
      const x = -4.8 + i * 2.1;
      kit.stroke(g, [x, -26.5, x + 0.1, -26.3 + 2.6 * open], 0.6, 0.6, { color: P.ink, smooth: false, profile: 'even', wobble: 0 });
    }
    ink(g, kit, [-4.6, -26.3 + 1.3 * open, 5.6, -26.5 + 1.3 * open], 0.55, 0.55);

    // 쏘는 순간 눈에서 튀는 빛살
    if (k > 0.1) {
      g.strokeStyle = kit.alpha(P.wisp, 0.9 * k);
      g.lineWidth = 1.1;
      for (let i = 0; i < 5; i++) {
        const a = -0.9 + i * 0.45;
        const r0 = er + 2.4;
        const r1 = r0 + 3.6 * k;
        g.beginPath();
        g.moveTo(4.2 + Math.cos(a) * r0, -33.6 + Math.sin(a) * r0);
        g.lineTo(4.2 + Math.cos(a) * r1, -33.6 + Math.sin(a) * r1);
        g.stroke();
      }
    }
    g.restore();
    void TAU;
  },
};

export default rig;
