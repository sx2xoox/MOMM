/**
 * 춤꾼(강강술래). 달빛으로 지은 작은 사람 꼴. 치마저고리에 쪽진 머리, 두 팔을 옆으로 벌려
 * 이웃 춤꾼과 손을 잡은 것처럼 서고, 손끝에 늘어뜨린 한삼이 춤을 따라 날린다.
 * 넷에서 여덟이 밤손님 둘레를 돌므로 하나하나는 작고 조용하게, 치마와 한삼의 흰 덩어리로 읽힌다.
 * recoil(닭을 밀어낼 때)에 한삼을 바깥으로 뿌린다.
 */
import { P } from '../../palette';
import type { AllyRig } from '../api';
import type { Part } from '../kit';
import { clamp01, dotEye, lerp } from '../creatures/_body';

const SILK = P.moon;
const SILK_SHADE = '#b8bfe2';
const JACKET = '#cfe0f4';
const JACKET_SHADE = '#a2b4d6';
const HAIR = '#1d2b4a';
const SKIN = '#f1f3f8';
const HANSAM = '#fbfcff';
const W = 1.3;

const rig: AllyRig = {
  height: 21,
  draw(g, pose, kit) {
    const t = pose.t;
    const run = clamp01(pose.move);
    const fling = clamp01(pose.recoil);
    const k = fling * (2 - fling);
    // 늦은 소리에서 잦은 소리로: 달릴수록 빨리 까딱인다
    const beat = t * (2.2 + 3.4 * run);
    const bob = -Math.abs(Math.sin(beat)) * (0.5 + 0.9 * run);
    const swing = Math.sin(beat) * (0.6 + 1.2 * run);
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';

    // ── 한삼: 손끝에서 늘어진 긴 소매. 몸 뒤에 먼저 깐다 ──
    const sleeve = (side: number): Part => {
      const hx = side * (8.4 + k * 1.2);
      const hy = -13.6 + bob - k * 2.2 + Math.sin(beat + side) * 0.5;
      const pts: number[] = [];
      for (let i = 0; i <= 4; i++) {
        const u = i / 4;
        // 가만있으면 아래로, 뿌리면 바깥 위로 휘어 나간다
        const out = side * (u * (1.2 + 2 * run) + k * u * 7);
        const down = u * lerp(7.4, 1.5, k) - k * u * u * 3;
        const wave = Math.sin(beat * 1.7 - u * 3.2 + side) * u * (0.8 + 1.2 * run);
        pts.push(hx + out + wave * 0.3, hy + down + wave);
      }
      return { path: kit.ribbon(pts, 1.9, 1.3), fill: HANSAM };
    };
    kit.group(g, [sleeve(-1), sleeve(1)], W * 0.8);

    // ── 팔: 어깨에서 옆으로 벌린다 ──
    const arm = (side: number): Part => ({
      path: kit.limb(side * 1.6, -14 + bob, 1.15, side * (8.2 + k * 1.2), -13.8 + bob - k * 2.2, 0.85),
      fill: JACKET,
    });

    // ── 치마: 허리에서 땅까지 퍼지는 종. 걸음에 밑단이 흔들린다 ──
    const hem = swing * 0.8;
    const skirt = kit.blob(
      [-2.3, -10.4 + bob, 2.3, -10.4 + bob, 4.4 + hem * 0.4, -5 + bob * 0.5, 6 + hem, -0.4, 3 + hem * 0.6, 0.3, -1 + hem * 0.2, 0.1, -5.6 + hem, -0.4, -4.2 + hem * 0.4, -5 + bob * 0.5],
      0.45,
    );
    // 저고리: 짧은 윗옷
    const jacket = kit.blob([-2.6, -9.6 + bob, -2.9, -13.2 + bob, -1.4, -15.2 + bob, 1.6, -15.2 + bob, 3, -13.2 + bob, 2.8, -9.6 + bob], 0.5);
    const head = kit.circle(0.6, -17.6 + bob, 2.9);
    const bun = kit.circle(-2.2, -17.4 + bob, 1.55);
    const parts: Part[] = [
      arm(-1),
      { path: skirt, fill: SILK, shade: SILK_SHADE, shadeDx: 1.6, shadeDy: -0.5 },
      { path: jacket, fill: JACKET, shade: JACKET_SHADE, shadeDx: 1, shadeDy: -0.4 },
      arm(1),
      { path: bun, fill: HAIR },
      { path: head, fill: SKIN, shade: SILK_SHADE, shadeDx: 0.7, shadeDy: -0.4 },
    ];
    kit.group(g, parts, W);
    // 머리: 가르마를 탄 쪽빛 머리가 이마를 덮는다
    kit.clipped(g, head, () => {
      g.fillStyle = HAIR;
      g.fill(kit.blob([-3.2, -17.6 + bob, -2.4, -20.8 + bob, 1.2, -21.2 + bob, 3.8, -19 + bob, 2.6, -18.6 + bob, 0.4, -19.2 + bob, -1.2, -17 + bob], 0.5));
    });
    dotEye(g, 2.2, -17.3 + bob, 0.55, P.ink, null);
    // 고름: 옥빛 한 가닥
    const tie: number[] = [];
    for (let i = 0; i <= 3; i++) {
      const u = i / 3;
      tie.push(1.4 - u * 1.2 + Math.sin(beat * 2 - u * 2) * u * 0.6, -12.6 + bob + u * 4);
    }
    kit.group(g, [{ path: kit.ribbon(tie, 0.9, 0.55), fill: P.jade }], W * 0.6);
    g.restore();
  },
};

export default rig;
