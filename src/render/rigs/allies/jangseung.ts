/**
 * 장승. 통나무를 깎아 세운 지킴이 — 움직이지 않고 제자리에서 쏜다.
 * 퉁방울눈, 주먹코, 드러낸 이. 허리에 금줄을 둘렀고 옥빛 헝겊이 한 가닥 끼어 있다.
 * recoil(쏘는 순간)에 눈이 도깨비불 빛으로 번쩍이고 몸이 뒤로 젖혀진다.
 */
import { P } from '../../palette';
import type { AllyRig } from '../api';
import type { Part } from '../kit';
import { clamp01, ink } from '../creatures/_body';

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
      g.fill(kit.poly([-2.8, -15.2, 3.6, -15.4, 3.2, -2.6, -2.6, -2.4]));
    });
    // 획의 짜임을 글자마다 달리한다: 가로·세로, 두 가로, 삐침 둘, 네모
    const GLYPHS: readonly (readonly number[])[] = [
      [-1.4, -0.8, 1.6, -0.9, 0.1, -1.5, 0, 1.3],
      [-1.3, -1.1, 1.5, -1.2, -1.5, 0.6, 1.7, 0.5],
      [0.2, -1.5, -1.5, 1.2, 0.2, -0.4, 1.7, 1.2],
      [-1.2, -1.2, 1.4, -1.2, 1.4, -1.2, 1.3, 1.1, -1.2, 1.1, 1.3, 1.1],
    ];
    GLYPHS.forEach((gl, i) => {
      const y = -13.2 + i * 3.1;
      for (let j = 0; j + 3 < gl.length; j += 4) {
        kit.stroke(g, [0.4 + gl[j]!, y + gl[j + 1]!, 0.4 + gl[j + 2]!, y + gl[j + 3]!], 0.8, 0.5, { color: WOOD_DARK, smooth: false, seed: 20 + i * 3 + j, wobble: 0.15 });
      }
    });

    // ── 금줄: 새끼줄에 흰 종이와 옥빛 헝겊. 입 바로 밑이면 혀로 읽히므로 허리께에 두른다 ──
    const RY = -18.6;
    const rope = kit.limb(-7.2, RY - 0.4, 1.15, 7.4, RY + 0.4, 1.15);
    const flutter = (i: number): number => Math.sin(t * 2.4 + i * 1.9) * 0.5 + Math.sin(t * 40 + i) * 0.7 * k;
    const strip = (x: number, len: number, i: number): Path2D => {
      const f = flutter(i);
      return kit.poly([x - 1, RY, x + 1, RY, x + 1.2 + f, RY + len, x + f * 0.6, RY + len - 1.1, x - 1 + f, RY + len]);
    };
    kit.group(
      g,
      [
        { path: strip(-0.6, 3.6, 0), fill: P.paperLit },
        { path: strip(5.2, 4.2, 2), fill: P.paperLit },
        { path: strip(-4.6, 5.2, 1), fill: P.jade },
      ],
      W * 0.65,
    );
    kit.group(g, [{ path: rope, fill: ROPE }], W * 0.8);
    for (let i = 0; i < 6; i++) {
      const x = -6 + i * 2.5;
      kit.stroke(g, [x, RY - 0.9 + i * 0.13, x + 1, RY + 0.7 + i * 0.13], 0.5, 0.5, { color: '#85774e', smooth: false, profile: 'even', wobble: 0 });
    }

    // ── 얼굴 ──
    // 눈: 평소에는 달빛, 쏠 때는 도깨비불
    const eyeFill = k > 0.05 ? kit.mix(P.moon, P.wisp, Math.min(1, k * 1.6)) : P.moon;
    const er = 2.7 + k * 0.7;
    if (k > 0.05) {
      g.fillStyle = kit.alpha(P.wisp, 0.35 * k);
      g.fill(kit.circle(-3.2, -33.6, er + 2.6));
      g.fill(kit.circle(4.2, -33.6, er + 2.6));
    }
    kit.group(g, [{ path: kit.circle(-3.2, -33.6, er), fill: eyeFill }, { path: kit.circle(4.2, -33.6, er), fill: eyeFill }], W * 0.75);
    // 눈꺼풀: 안쪽이 처진 빗금 — 눈썹 없이도 노려본다. 쏠 때는 치켜뜬다
    if (k < 0.5) {
      const lid = 1 - k * 2;
      for (const [ex, dir] of [[-3.2, -1], [4.2, 1]] as const) {
        kit.clipped(g, kit.circle(ex, -33.6, er - 0.1), () => {
          g.fillStyle = WOOD_DARK;
          g.fill(kit.poly([ex - 4, -38, ex + 4, -38, ex + 4, -34.6 - dir * 1.2 * lid - (1 - lid) * 2, ex - 4, -34.6 + dir * 1.2 * lid - (1 - lid) * 2]));
        });
      }
      g.fillStyle = P.ink;
      g.fill(kit.circle(-2.6, -32.9, 1.05));
      g.fill(kit.circle(4.8, -32.9, 1.05));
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
  },
};

export default rig;
