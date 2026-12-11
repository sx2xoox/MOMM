/**
 * 연(방패연). 땅에서 한 길 위에 떠서 밤손님 뒤를 끌려 다닌다. 원점은 연 바로 밑의 땅이다(그림자가 거기 진다).
 * 종이 연에 대살 넷, 가운데 둥근 방구멍, 이마에 옥빛 꼭지, 아랫단에 쪽빛 치마, 아래 두 귀에 짧은 꼬리.
 * 연줄은 몸 칸 밖에 그린다(tether): 주인 손까지 한 가닥. 팽팽하면 곧고, 느슨하면 처진다.
 * recoil(내리꽂을 때)에 머리를 박고 곤두박질친다.
 */
import { P } from '../../palette';
import type { CreaturePose } from '../../look';
import type { AllyRig } from '../api';
import type { Part } from '../kit';
import { clamp01, lerp } from '../creatures/_body';

const PAPER = '#ece6d6';
const PAPER_SHADE = '#c3bfb4';
const RIB = '#8f8a7c';
const SKIRT = '#34507f';
const SKIRT_SHADE = '#24395e';
const STRING = '#e4e8ef';
const W = 1.4;

/** 연의 몸통 크기(가운데에서 가장자리까지) */
const HW = 8.2;
const HH = 11;
/** 땅에서 연의 가운데까지 */
const LIFT = 31;
/** 줄 길이(짧은 줄 연은 data.short = 1) */
const LONG = 200;
const SHORT = 130;

/** 연의 가운데 자리와 기울기. 몸과 줄이 같은 값을 쓴다 */
function kiteAt(pose: CreaturePose): { x: number; y: number; rot: number } {
  const t = pose.t;
  const run = clamp01(pose.move);
  const dive = clamp01(pose.recoil);
  const k = dive * dive;
  return {
    x: k * 3,
    y: -LIFT + Math.sin(t * 1.7) * 1.8 + Math.sin(t * 4.3) * 0.5 + k * 13,
    rot: Math.sin(t * 1.1) * 0.1 - run * 0.16 + k * 1.05,
  };
}

/** 연줄이 몸에 매인 자리(가운데보다 조금 아래). 리그 좌표 */
export function bridle(pose: CreaturePose): { x: number; y: number } {
  const c = kiteAt(pose);
  return { x: c.x - Math.sin(c.rot) * 2, y: c.y + Math.cos(c.rot) * 2 };
}

/**
 * 연줄이 얼마나 처지는가(월드 단위). d = 연과 손 사이 거리.
 * 줄 길이에 닿으면 팽팽하고(조금만 휜다), 가까울수록 많이 처진다. 우는 닭을 쫓는 동안(c ≥ 0)은 늘 팽팽하다.
 */
export function stringSag(d: number, data: Readonly<Record<string, number>>): number {
  const len = data.short === 1 ? SHORT : LONG;
  const chasing = data.c !== undefined && data.c >= 0;
  const slack = chasing ? 0 : clamp01((len * 0.92 - d) / (len * 0.6));
  return 2 + slack * Math.min(64, d * 0.34);
}

const rig: AllyRig = {
  height: 34,
  draw(g, pose, kit) {
    const t = pose.t;
    const run = clamp01(pose.move);
    const dive = clamp01(pose.recoil);
    const c = kiteAt(pose);
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.translate(c.x, c.y);
    g.rotate(c.rot);

    // 꼬리 둘: 아래 두 귀에서 뒤로 비스듬히 나부낀다(땅까지 늘어지면 다리로 읽힌다). 달리면 더 눕는다
    for (let side = -1; side <= 1; side += 2) {
      const pts: number[] = [];
      const lean = lerp(0.9, 1.3, run) + dive * 0.4;
      for (let i = 0; i <= 4; i++) {
        const u = i / 4;
        const wave = Math.sin(t * (4 + 6 * run) - u * 4 + side) * (0.8 + 1.4 * u) * (0.6 + run);
        pts.push(side * HW * 0.82 - u * 12 * lean + wave * 0.2, HH - 0.5 + u * (4.5 - 2 * run) + wave * 0.7);
      }
      kit.group(g, [{ path: kit.ribbon(pts, 1.7, 0.7), fill: side < 0 ? P.jade : P.celadon }], W * 0.7);
    }

    // 몸: 종이 한 장. 가운데에 방구멍
    const body = new Path2D();
    body.addPath(kit.poly([-HW, -HH, HW, -HH + 0.3, HW - 0.2, HH, -HW + 0.3, HH - 0.2]));
    const hole = kit.circle(0, 0.6, 3.7);
    const parts: Part[] = [{ path: body, fill: PAPER, shade: PAPER_SHADE, shadeDx: 2.2, shadeDy: 0 }];
    kit.group(g, parts, W);
    kit.clipped(g, body, () => {
      // 치마: 아랫단 쪽빛
      g.fillStyle = SKIRT;
      g.fill(kit.poly([-HW - 1, HH * 0.42, HW + 1, HH * 0.42, HW + 1, HH + 1, -HW - 1, HH + 1]));
      g.fillStyle = SKIRT_SHADE;
      g.fill(kit.poly([HW - 2.2, HH * 0.42, HW + 1, HH * 0.42, HW + 1, HH + 1, HW - 2.2, HH + 1]));
      // 대살: 머릿살 · 장살 · 허릿살 · 엇살 둘
      g.strokeStyle = RIB;
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(-HW, -HH + 1);
      g.lineTo(HW, -HH + 1.2);
      g.moveTo(0, -HH);
      g.lineTo(0, HH);
      g.moveTo(-HW, -1.6);
      g.lineTo(HW, -1.4);
      g.moveTo(-HW, -HH);
      g.lineTo(HW, HH);
      g.moveTo(HW, -HH);
      g.lineTo(-HW, HH);
      g.stroke();
    });
    // 방구멍: 뚫린 자리로 밤이 보인다
    g.fillStyle = P.night;
    g.fill(hole);
    kit.stroke(g, kit.ring(0, 0.6, 3.7, 3.7, 10), 0.75, 0.75, { color: P.ink, smooth: true, profile: 'even', wobble: 0.1, seed: 4 });
    // 꼭지: 이마의 옥빛 동그라미
    kit.group(g, [{ path: kit.circle(0, -6.6, 2.5), fill: P.jade, shade: '#3c9a82', shadeDx: 0.8, shadeDy: 0 }], W * 0.7);

    // 내리꽂을 때: 연 뒤로 바람 금 셋
    if (dive > 0.05) {
      g.strokeStyle = kit.alpha(P.celadon, 0.85 * dive);
      g.lineWidth = 1.1;
      for (let i = -1; i <= 1; i++) {
        g.beginPath();
        g.moveTo(i * 4.5, -HH - 2);
        g.lineTo(i * 4.5, -HH - 2 - 6 * dive - (i === 0 ? 3 : 0));
        g.stroke();
      }
    }
    g.restore();
  },
  tether(g, ox, oy, pose, kit, data) {
    const b = bridle(pose);
    // 셀은 facing 으로 뒤집혀 그려지므로 매인 자리도 같은 쪽으로 옮긴다
    const bx = b.x * pose.facing;
    const by = b.y;
    const dx = ox - bx;
    const dy = oy - by;
    const d = Math.hypot(dx, dy);
    if (!(d > 1)) return;
    const sag = stringSag(d, data);
    const flutter = Math.sin(pose.t * 2.3) * Math.min(3, d * 0.02);
    // 처짐은 화면 아래로: 가운데 조절점을 내린다
    const cx = bx + dx * 0.5 + flutter;
    const cy = by + dy * 0.5 + sag * 2;
    g.save();
    g.lineCap = 'round';
    // 먹 테 한 겹 위에 밝은 실: 어두운 바닥에서도, 밝은 장판 위에서도 보인다
    g.strokeStyle = kit.alpha(P.ink, 0.55);
    g.lineWidth = 1.9;
    g.beginPath();
    g.moveTo(bx, by);
    g.quadraticCurveTo(cx, cy, ox, oy);
    g.stroke();
    g.strokeStyle = STRING;
    g.lineWidth = 0.85;
    g.stroke();
    g.restore();
  },
};

export default rig;
