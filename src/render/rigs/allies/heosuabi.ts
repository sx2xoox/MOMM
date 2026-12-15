/**
 * 허수아비. 닭의 눈길을 대신 받는 미끼다 — 살아 있는 것처럼 보이면 안 된다.
 * 장대 하나에 가로대, 삼베 저고리, 자루 머리에 꿰맨 ×자 눈. 팔 끝에 방울을 달아 닭을 부른다.
 * recoil(맞거나 부를 때)이 오면 통째로 떨고 방울이 운다.
 */
import { P } from '../../palette';
import type { AllyRig } from '../api';
import type { Part } from '../kit';
import { clamp01, ink } from '../creatures/_body';

const HEMP = '#cdc8b4';
const HEMP_SHADE = '#9c9988';
const PATCH = '#34507f';
const SACK = '#c7bd96';
const SACK_SHADE = '#9a9070';
const STRAW = '#b9a873';
const STRAW_DARK = '#85774e';
const POLE = '#7a6958';
const POLE_SHADE = '#54483e';
const BELL = '#9c9068';
const W = 1.55;

const rig: AllyRig = {
  height: 42,
  draw(g, pose, kit) {
    const t = pose.t;
    const jolt = clamp01(pose.recoil);
    // 바람에 조금 기울고, 맞으면 잘게 떤다
    const sway = Math.sin(t * 1.3) * 0.03 + Math.sin(t * 46) * 0.07 * jolt;
    const flap = Math.sin(t * 2.9);
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';

    // 장대를 박은 자리의 흙무지
    kit.group(g, [{ path: kit.blob([-5.4, 1.2, -2.6, -1.6, 2.4, -1.8, 5.6, 1, 2, 2.2, -2.4, 2.2], 0.5), fill: '#4b4a52' }], W * 0.8);

    g.rotate(sway);

    // ── 뒤에 깔리는 것: 장대, 가로대 ──
    const pole = kit.limb(0, 0.6, 1.35, 0.4, -31, 1.15);
    const bar = kit.limb(-14.4, -22.6 + flap * 0.25, 1, 14.6, -25.4, 1);
    kit.group(g, [{ path: pole, fill: POLE, shade: POLE_SHADE, shadeDx: 0.7, shadeDy: 0 }, { path: bar, fill: POLE }], W);

    // 소매 끝과 목에서 삐져나온 짚
    const tuft = (x: number, y: number, a: number, seed: number): void => {
      for (let i = -2; i <= 2; i++) {
        const aa = a + i * 0.3;
        const len = 4.4 - Math.abs(i) * 0.7;
        kit.stroke(g, [x, y, x + Math.cos(aa) * len, y + Math.sin(aa) * len], 1.9, 0.5, { color: P.ink, smooth: false, seed: seed + i, wobble: 0.1 });
        kit.stroke(g, [x, y, x + Math.cos(aa) * (len - 0.5), y + Math.sin(aa) * (len - 0.5)], 1, 0.35, { color: i % 2 ? STRAW : STRAW_DARK, smooth: false, seed: seed + i, wobble: 0.1 });
      }
    };
    tuft(-11.6, -22.8 + flap * 0.25, Math.PI + 0.25, 3);
    tuft(11.8, -25, -0.2, 9);

    // ── 저고리: 가로대에 걸려 축 늘어졌다. 밑단은 해졌다 ──
    const hem = flap * 0.7;
    const coat = kit.poly([
      -12.4, -24.6 + flap * 0.25, -4.6, -27.8, 4.8, -28.4, 12.6, -27.2,
      12.2, -22.6, 7.2, -22, 7.8, -12.4 + hem, 5.2, -10 + hem, 3.4, -12.6, 1, -9 - hem, -1.6, -12.4, -4.2, -9.6 + hem, -7, -12.8,
      -6.6, -20.4, -12, -19.4 + flap * 0.4,
    ]);
    kit.group(g, [{ path: coat, fill: HEMP, shade: HEMP_SHADE, shadeDx: 1.6, shadeDy: -1.2 }], W);
    kit.clipped(g, coat, () => {
      // 기운 자리 하나
      g.fillStyle = PATCH;
      g.fill(kit.poly([-4.6, -19.4, -0.4, -20, 0, -15.8, -4.2, -15.4]));
    });
    // 깃과 기운 자리의 바늘땀
    ink(g, kit, [-2.6, -27.6, 1.2, -22.4, 0.9, -13.4], 0.75, 0.5, P.ink, 4);
    for (const [x0, y0, x1, y1] of [[-5.3, -18.2, -3.9, -18.4], [-2.4, -20.6, -2.2, -19.2], [0.7, -17.6, -0.7, -17.4], [-2.2, -14.9, -2.4, -16.2]] as const) {
      kit.stroke(g, [x0, y0, x1, y1], 0.6, 0.6, { color: P.paperLit, smooth: false, profile: 'even', wobble: 0 });
    }
    tuft(0.4, -27.4, -Math.PI / 2 - 0.9, 15);

    // ── 방울: 낮은 쪽 팔 끝에 매달려 흔들린다 ──
    const bx = -13.4;
    const by = -22.4 + flap * 0.25;
    const swing = Math.sin(t * 2.3 + 0.6) * 0.3 + Math.sin(t * 31) * 0.5 * jolt;
    g.save();
    g.translate(bx, by);
    g.rotate(swing);
    kit.cased(g, [0, 0, 0, 4.4], 0.55, '#d2cab6', 0.4);
    const bell = kit.blob([-2.3, 4.6, 0, 3.6, 2.3, 4.6, 2.5, 7.4, 0, 8.6, -2.5, 7.4], 0.55);
    kit.group(g, [{ path: bell, fill: BELL, shade: '#6f6648', shadeDx: 0.7, shadeDy: -0.8 }], W * 0.8);
    ink(g, kit, [-1.3, 7.1, 1.3, 7.1], 0.6, 0.6);
    g.restore();
    if (jolt > 0.02) {
      // 방울 소리: 닭을 부르는 고리 둘
      g.strokeStyle = kit.alpha(P.celadon, 0.85 * jolt);
      g.lineWidth = 1.1;
      for (let i = 0; i < 2; i++) {
        const r = 4.5 + (1 - jolt) * 7 + i * 3.4;
        g.beginPath();
        g.arc(bx, by + 6, r, Math.PI * 0.62, Math.PI * 1.32);
        g.stroke();
      }
    }

    // ── 머리: 짚을 채운 자루. 눈은 ×, 입은 꿰맨 일자 ──
    const nod = Math.sin(t * 1.3 + 0.8) * 0.05;
    g.save();
    g.translate(0.5, -32.6);
    g.rotate(nod + 0.06);
    const head = kit.blob([-5.2, -0.6, -4, -4.6, 0.4, -5.6, 4.6, -4.2, 5.4, 0, 3.6, 4, 0.2, 5.2, -3.6, 4], 0.5);
    const brim = kit.ellipse(0.2, -3.9, 10.4, 2.5, -0.07);
    const crown = kit.blob([-5, -4.4, -3.6, -8.6, 0.4, -10, 4.2, -8.6, 5.4, -4.8, 0, -3.4], 0.5);
    const parts: Part[] = [
      { path: head, fill: SACK, shade: SACK_SHADE, shadeDx: 1.1, shadeDy: -1.1 },
      { path: crown, fill: STRAW, shade: STRAW_DARK, shadeDx: 1, shadeDy: -0.8 },
      { path: brim, fill: STRAW, shade: STRAW_DARK, shadeDx: 0, shadeDy: -1.1 },
    ];
    kit.group(g, parts, W);
    // 밀짚 결
    kit.clipped(g, crown, () => {
      for (let i = -2; i <= 2; i++) kit.stroke(g, [i * 1.9, -10, i * 2.3, -4], 0.5, 0.5, { color: STRAW_DARK, smooth: false, profile: 'even', wobble: 0 });
    });
    // 얼굴
    const eye = (x: number, y: number): void => {
      kit.stroke(g, [x - 1.1, y - 1.1, x + 1.1, y + 1.1], 0.85, 0.85, { color: P.ink, smooth: false, profile: 'even', wobble: 0 });
      kit.stroke(g, [x - 1.1, y + 1.1, x + 1.1, y - 1.1], 0.85, 0.85, { color: P.ink, smooth: false, profile: 'even', wobble: 0 });
    };
    eye(-1.3, 0);
    eye(2.9, -0.2);
    ink(g, kit, [-2, 2.9, 0.8, 3.3, 3.6, 2.7], 0.7, 0.7, P.ink, 2);
    for (const x of [-0.9, 0.8, 2.5]) kit.stroke(g, [x, 2.3, x + 0.1, 3.9], 0.5, 0.5, { color: P.ink, smooth: false, profile: 'even', wobble: 0 });
    g.restore();

    // 목에 맨 옥빛 끈: 바람에 한 가닥 날린다
    const rib: number[] = [];
    for (let i = 0; i <= 4; i++) {
      const u = i / 4;
      rib.push(1.4 - u * 7.4, -27.4 + u * 2.4 + Math.sin(t * 3.4 - u * 3 + 1) * (0.5 + jolt) * u * 2);
    }
    kit.group(g, [{ path: kit.ribbon(rib, 1.7, 0.9), fill: P.jade }, { path: kit.circle(1.2, -27.5, 1.3), fill: P.jade }], W * 0.75);

    g.restore();
  },
};

export default rig;
