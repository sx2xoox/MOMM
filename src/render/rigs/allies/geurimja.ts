/**
 * 그림자 분신. 밤손님의 그림자가 일어선 것 — 누구의 분신이든 귀 둘 달린 머리에 어깨 좁은 몸 하나로 그린다.
 * 다리가 없고 아랫도리가 연기처럼 풀려 땅의 그림자 웅덩이로 이어진다. 눈만 청자빛으로 켜져 있다.
 * recoil(벨 때)에 발톱 달린 앞발이 위에서 아래로 호를 긋는다.
 */
import { P } from '../../palette';
import type { AllyRig } from '../api';
import type { Part } from '../kit';
import { clamp01, lerp, tube } from '../creatures/_body';

const BODY = '#625ec0';
const BODY_DARK = '#3d3a86';
const RIM = '#a9a6ee';
const INK = '#1c1a44';
const W = 1.6;

const rig: AllyRig = {
  height: 30,
  draw(g, pose, kit) {
    const t = pose.t;
    const run = clamp01(pose.move);
    const cut = clamp01(pose.recoil);
    const k = cut * cut;
    const bob = Math.sin(t * 2.2) * 0.8;
    // 달리면 앞으로 쏠리고 연기 꼬리가 길어진다
    const lean = run * 3 + k * 2.4;
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    // 그림자라서 살짝 비친다
    g.globalAlpha *= 0.94;

    // 땅에 남은 웅덩이 그림자
    g.fillStyle = kit.alpha(BODY_DARK, 0.8);
    g.fill(kit.ellipse(-2 - run * 2.5, 0.2, 7.6 + run * 2.5, 1.9));

    // ── 몸: 어깨에서 내려와 뒤로 풀리는 연기 한 줄기 ──
    const w1 = Math.sin(t * 3.1) * 1.2;
    const w2 = Math.sin(t * 3.1 - 1.3) * 1.7;
    const sx = 1.6 + lean;
    const sy = -15.4 + bob;
    const body = tube(
      kit,
      [sx, sy, sx - 1.2 - lean * 0.3, -10.6 + bob * 0.7, -1.6 + w1 * 0.4, -5.6 + bob * 0.3, -5.2 - run * 3 + w1, -2.4, -9.4 - run * 6 + w2, -0.9],
      (u) => (u < 0.3 ? lerp(4.5, 4.9, u / 0.3) : lerp(4.9, 0.6, Math.pow((u - 0.3) / 0.7, 0.75))),
    );
    // 떨어져 나간 조각 둘
    const d1 = (t * 0.7) % 1;
    const d2 = (t * 0.7 + 0.5) % 1;
    const drop = (u: number, x: number): Path2D => kit.circle(x - run * 4 - u * (3 + run * 5), -3 - u * 5.5 + Math.sin(t * 4 + x) * 0.6, 1.4 * (1 - u));

    // ── 머리: 둥근 머리에 뾰족한 귀 둘. 주둥이는 없다 — 누구의 그림자인지 모르게 ──
    const hx = 3 + lean * 1.25;
    const hy = -21.6 + bob;
    const head = kit.blob([hx - 5.2, hy + 0.4, hx - 4, hy - 3.9, hx, hy - 5, hx + 4.2, hy - 3.7, hx + 5.6, hy + 0.2, hx + 3.9, hy + 3.9, hx - 0.2, hy + 4.6, hx - 3.9, hy + 3.6], 0.5);
    const twitch = Math.sin(t * 1.7) > 0.93 ? 0.6 : 0;
    const earA = kit.poly([hx - 4.4, hy - 2.4, hx - 3.4 - twitch, hy - 8.4, hx - 0.4, hy - 4.6]);
    const earB = kit.poly([hx + 0.8, hy - 4.6, hx + 3.6 + twitch, hy - 8.8, hx + 4.9, hy - 2.6]);
    const parts: Part[] = [
      { path: drop(d1, -7), fill: BODY_DARK },
      { path: drop(d2, -10), fill: BODY_DARK },
      { path: earA, fill: BODY_DARK },
      { path: earB, fill: BODY },
      { path: body, fill: BODY, shade: BODY_DARK, shadeDx: 1.8, shadeDy: -1.2 },
      { path: head, fill: BODY, shade: BODY_DARK, shadeDx: 1.6, shadeDy: -1.8 },
    ];
    kit.group(g, parts, W, INK);
    // 뒤통수에서 등으로 달빛 한 줄
    kit.stroke(g, [hx - 3.6, hy + 1.6, hx - 3.4, hy - 2.2, hx - 0.8, hy - 3.9], 1, 0.4, { color: RIM, seed: 5, wobble: 0.2 });
    kit.stroke(g, [sx - 3.6, sy + 1, sx - 4.6 - lean * 0.3, -10.4 + bob * 0.7, -4.6 + w1 * 0.4, -6.4], 0.9, 0.3, { color: RIM, seed: 7, wobble: 0.2 });

    // ── 앞발: 어깨에서 나온다(눈보다 한참 아래). 벨 때 위에서 아래로 긋는다 ──
    const ax = sx + 2.2;
    const ay = sy + 2.2;
    const reach = 7.4 + k * 3.4;
    const ang = cut > 0 ? lerp(-0.9, 0.95, 1 - cut) : 0.32 + Math.sin(t * 2.2 + 1) * 0.14;
    const ex = ax + Math.cos(ang - 0.5) * reach * 0.5;
    const ey = ay + Math.sin(ang - 0.5) * reach * 0.5 + 1.2;
    const px = ax + Math.cos(ang) * reach;
    const py = ay + Math.sin(ang) * reach;
    const armPath = tube(kit, [ax - 1.4, ay, ex, ey, px, py], (u) => lerp(2.2, 1.5, u));
    // 발톱 셋: 손끝에서 부채꼴로
    const claws = new Path2D();
    for (let i = -1; i <= 1; i++) {
      const a = ang + i * 0.5 - 0.15;
      claws.addPath(kit.poly([px + Math.cos(a + 1.5) * 0.9, py + Math.sin(a + 1.5) * 0.9, px + Math.cos(a) * 3.4, py + Math.sin(a) * 3.4, px + Math.cos(a - 1.5) * 0.9, py + Math.sin(a - 1.5) * 0.9]));
    }
    kit.group(g, [{ path: claws, fill: RIM }, { path: armPath, fill: BODY }], W * 0.85, INK);
    if (cut > 0.02) {
      // 벤 자국: 초승달 하나
      const r = reach + 4;
      const a1 = lerp(-0.9, 1.1, 1 - cut);
      const arc: number[] = [];
      for (let i = 0; i <= 8; i++) {
        const a = lerp(-1.05, a1, i / 8);
        arc.push(ax + Math.cos(a) * r, ay + Math.sin(a) * r);
      }
      kit.stroke(g, arc, 0.5, 2.8, { color: kit.alpha(P.celadon, 0.9 * cut), wobble: 0, profile: 'swell' });
    }

    // ── 눈: 청자빛 틈 둘. 빛이 살짝 번진다 ──
    g.fillStyle = kit.alpha(P.celadon, 0.28);
    g.fill(kit.ellipse(hx + 2, hy + 0.3, 4.3, 2.1));
    g.fillStyle = P.celadon;
    const blink = (t * 0.27) % 1 < 0.04 ? 0.25 : 1;
    g.fill(kit.ellipse(hx + 0.3, hy + 0.2, 1.35, 0.9 * blink, -0.3));
    g.fill(kit.ellipse(hx + 3.7, hy + 0.5, 1.25, 0.85 * blink, -0.3));
    g.restore();
  },
};

export default rig;
