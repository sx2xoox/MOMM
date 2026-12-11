/**
 * 새 아군 다섯(춤꾼 · 동채 · 연 · 굴렁쇠 · 사자탈), 고누판 장판과 딱지 탄, HUD 의 작은 표식들.
 * 위: 세 배로 키운 모습. 아래: 제 크기(1배).
 */
import { createSpriteBank } from '@/render/bake';
import { drawGaugeRow, drawLock, drawMoon, drawRope, drawSealPlate, gaugeRects, moonPhaseAt, sealText, sealWidth } from '@/render/hud/marks';
import { layoutHud, type Rect } from '@/render/hud/layout';
import { TextPainter } from '@/render/hud/text';
import { drawZone } from '@/render/layers/zones';
import type { CreaturePose } from '@/render/look';
import { mix, P } from '@/render/palette';
import type { AllyRig, SpriteFrame } from '@/render/rigs/api';
import { allyRigs, creatureRigs, heldRigs } from '@/render/rigs/index';
import { kit } from '@/render/rigs/kit';
import type { PlayerGauge, Zone, ZoneShape } from '@/sim/types';
import { guestAt, lazy, poseAt, pulse } from '../guests';
import { cap, makeStage, shadow, wipe } from '../lib';
import type { GallerySection } from '../lib';

const NEW_ALLIES: readonly { id: string; name: string }[] = [
  { id: 'chumkkun', name: '춤꾼' },
  { id: 'dongchae', name: '동채' },
  { id: 'yeon', name: '연' },
  { id: 'gulleongsoe', name: '굴렁쇠' },
  { id: 'sajatal', name: '사자탈' },
];

const BIG = 3;
const LEFT = 92;
const CELL_W = 196;
const CELL_H = 176;
const TOP = 26;
const COLS = ['가만히', '움직임', '왼쪽 · 가만히', '왼쪽 · 움직임', '공격', '그 밖'];
/** '그 밖' 칸: 굴렁쇠는 기운을 모은 꼴(windup) · 누운 꼴(stun)을 번갈아, 연은 짧은 줄, 나머지는 왼쪽 공격 */
const STRIP = 92;

/** 렌더러(drawAlly)와 같은 변환. 연줄은 몸보다 먼저, 뒤집지 않고 그린다 */
function allyAt(g: CanvasRenderingContext2D, rig: AllyRig, x: number, y: number, pose: CreaturePose, zoom: number, owner: { x: number; y: number } | null, data: Record<string, number> = {}): void {
  if (owner && rig.tether) {
    g.save();
    g.translate(x, y);
    g.scale(zoom, zoom);
    rig.tether(g, (owner.x - x) / zoom, (owner.y - y) / zoom, pose, kit, data);
    g.restore();
  }
  g.save();
  g.translate(x, y);
  g.scale(zoom * pose.facing, zoom);
  rig.draw(g, pose, kit);
  g.restore();
}

/** 연의 주인: 족제비가 새총을 쥐고 선다. 손 자리를 돌려준다 */
function ownerAt(g: CanvasRenderingContext2D, x: number, y: number, t: number, zoom: number, facing: 1 | -1): { x: number; y: number } {
  const rig = creatureRigs['jokjebi'];
  if (!rig) return { x, y: y - 6 * zoom };
  shadow(g, x, y, 7 * zoom);
  guestAt(g, rig, heldRigs['saechong'], x, y, poseAt(t, { aim: facing > 0 ? 0 : Math.PI }), zoom);
  return { x: x + rig.hand.x * facing * zoom, y: y + rig.hand.y * zoom };
}

function zoneOf(id: number, shape: ZoneShape, age: number, team: 0 | 1, delay = 0.4): Zone {
  return { id, team, ownerId: 0, auth: true, x: 0, y: 0, angle: 0, shape, visual: 'gonu', color: null, age, delay, duration: 5, pulse: 0, dead: false };
}

function stamp(g: CanvasRenderingContext2D, f: SpriteFrame, x: number, y: number, angle: number, zoom = 1): void {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(zoom, zoom);
  g.drawImage(f.img, -f.ax, -f.ay, f.w, f.h);
  g.restore();
}

/** 낙관 같은 칸(실제 HUD 의 drawTile 과 같은 꼴, 도안 대신 먹 점 하나) */
function mockTile(g: CanvasRenderingContext2D, R: Rect, u: number, level: number, cd = 0): void {
  const b = Math.max(1.5, 2 * u);
  g.fillStyle = P.ink;
  g.fillRect(R.x, R.y, R.w, R.h);
  g.fillStyle = P.paperLit;
  g.fillRect(R.x + b, R.y + b, R.w - b * 2, R.h - b * 2);
  g.fillStyle = mix(P.ink, P.indigo, 0.5);
  g.beginPath();
  g.arc(R.x + R.w / 2, R.y + R.h / 2 - 1.5 * u, R.w * 0.22, 0, Math.PI * 2);
  g.fill();
  const pw = (R.w - b * 2 - 6 * u) / 5;
  const ph = Math.max(2, 2.6 * u);
  const py = R.y + R.h - b - ph - 1.5 * u;
  for (let i = 0; i < 5; i++) {
    g.fillStyle = i < level ? P.ink : P.paperShade;
    g.fillRect(R.x + b + 3 * u + i * pw, py, pw - Math.max(1, u), ph);
  }
  if (cd > 0) {
    g.fillStyle = 'rgba(21,17,15,0.74)';
    g.fillRect(R.x + b, R.y + b, R.w - b * 2, (R.h - b * 2) * cd);
  }
}

const GAUGES: readonly PlayerGauge[] = [
  { value: 3, max: 5, style: 'pips' },
  { value: 0.62, max: 1, style: 'bar' },
  { value: 3, max: 3, style: 'pips' },
];

export const section: GallerySection = {
  id: 'wave0',
  title: '새 아군 · 고누판 · 딱지 · HUD 표식',
  hint: '세 배와 제 크기. 연줄은 주인(족제비)의 손까지 잇는다. 장판과 탄은 밤손님 것이라 찬 색이다.',
  order: 101,
  mount(host, env) {
    const painter = new TextPainter();
    const gridH = TOP + NEW_ALLIES.length * CELL_H;
    const patY = gridH + STRIP * 2 + 8;
    const patH = 300;
    const hudY = patY + patH;
    const hudH = 840;
    const w = 1280;
    const h = hudY + hudH;
    const s = makeStage(host, w, h, env.dpr);
    const bank = createSpriteBank(env.dpr * BIG);
    const real = createSpriteBank(env.dpr);

    COLS.forEach((c, i) => cap(s, c, LEFT + i * CELL_W + CELL_W / 2, 6, 'head center'));
    NEW_ALLIES.forEach((a, i) => {
      const rig = allyRigs[a.id];
      const y = TOP + i * CELL_H + 10;
      cap(s, a.name, 10, y, 'head');
      cap(s, rig ? `키 ${rig.height}` : '리그 없음', 10, y + 16, 'dim');
    });
    cap(s, '제 크기', 10, gridH + 4, 'head');
    cap(s, '제 크기 · 종이 위', 10, gridH + STRIP + 4, 'ink');
    cap(s, '고누판 (재주 고누) · 세 배 아님, 제 크기', 10, patY + 4, 'head');
    cap(s, '그어지는 중', 130, patY + 26, 'dim center');
    cap(s, '깔린 판 · 돌 셋이 뛴다', 390, patY + 26, 'dim center');
    cap(s, '네모 · 막대 꼴', 640, patY + 26, 'dim center');
    cap(s, '딱지 탄 · 세 배 / 제 크기', 960, patY + 26, 'dim center');
    cap(s, 'HUD 표식 · 제 크기 (1280×720 의 HUD 단위): 눈금 셋 · 모으기 번쩍 · 자물쇠 · 달 · 금줄 · 머리 숫자', 10, hudY + 4, 'head');
    cap(s, '세 배', 10, hudY + 226, 'head');

    // 가짜 HUD: 1280×720 배치를 그대로 가져와 아래 칸 줄만 쓴다
    const lay = layoutHud(1280, 720);
    const u = lay.u;
    const shiftY = 60 - lay.weapon.y;
    const shiftX = 20 - lay.weapon.x;
    const mv = (R: Rect): Rect => ({ x: R.x + shiftX, y: R.y + shiftY, w: R.w, h: R.h });
    const weapon = mv(lay.weapon);
    const skills = lay.skills.map(mv);
    const active = mv(lay.active);
    const gl = { mode: 'wide' as const, u, weapon };

    return lazy(s, (t) => {
      const { g } = s;
      wipe(s, [0, gridH + STRIP, w, STRIP]);

      // ── 세 배 ──
      NEW_ALLIES.forEach((a, i) => {
        const rig = allyRigs[a.id];
        if (!rig) return;
        const feet = TOP + (i + 1) * CELL_H - 16;
        const cx = (col: number): number => LEFT + col * CELL_W + CELL_W / 2;
        const tt = t + i * 0.7;
        const rx = Math.max(6, rig.height * 0.3) * BIG;
        const kite = a.id === 'yeon';
        const cell = (col: number, pose: CreaturePose, data: Record<string, number> = {}): void => {
          const x = cx(col) + (kite ? 26 * pose.facing : 0);
          let owner: { x: number; y: number } | null = null;
          if (kite) owner = ownerAt(g, x - 52 * pose.facing, feet, tt, 1.6, pose.facing);
          shadow(g, x, feet, rx);
          allyAt(g, rig, x, feet, pose, BIG, owner, data);
        };
        cell(0, poseAt(tt, { move: 0 }));
        cell(1, poseAt(tt, { move: 1 }));
        cell(2, poseAt(tt, { move: 0, aim: Math.PI, facing: -1 }));
        cell(3, poseAt(tt, { move: 1, aim: Math.PI, facing: -1 }));
        cell(4, poseAt(tt, { recoil: pulse(tt, 1.2, 0.35) }));
        if (a.id === 'gulleongsoe') {
          const lying = Math.floor(t / 2) % 2 === 1;
          cell(5, poseAt(tt, lying ? { downed: true } : { dash: 0.5 }));
        } else if (kite) {
          cell(5, poseAt(tt, { move: 0.5 }), { short: 1, c: 0 });
        } else {
          cell(5, poseAt(tt, { recoil: pulse(tt + 0.5, 1.2, 0.35), aim: Math.PI, facing: -1 }));
        }
      });

      // ── 제 크기 (밤 · 종이) ──
      for (let k = 0; k < 2; k++) {
        const y = gridH + STRIP * k + STRIP - 16;
        NEW_ALLIES.forEach((a, i) => {
          const rig = allyRigs[a.id];
          if (!rig) return;
          const x0 = 130 + i * 230;
          const sr = Math.max(5, rig.height * 0.3);
          const kite = a.id === 'yeon';
          const own = kite ? ownerAt(g, x0 - 70, y, t + i, 1, 1) : null;
          shadow(g, x0, y, sr, k === 1);
          allyAt(g, rig, x0, y, poseAt(t + i, { recoil: pulse(t + i * 0.3, 1.4, 0.3) }), 1, own);
          const own2 = kite ? ownerAt(g, x0 + 160, y, t + i, 1, -1) : null;
          shadow(g, x0 + 60, y, sr, k === 1);
          allyAt(g, rig, x0 + 60, y, poseAt(t + i + 2, { move: 1, aim: Math.PI, facing: -1 }), 1, own2);
        });
      }

      // ── 고누판 ──
      const py = patY + 170;
      g.save();
      g.translate(130, py);
      drawZone(g, zoneOf(3, { kind: 'circle', r: 110 }, 0.4 + ((t * 0.5) % 1) * 0.5, 0), t, false);
      g.restore();
      g.save();
      g.translate(390, py);
      drawZone(g, zoneOf(7, { kind: 'circle', r: 110 }, 2 + (t % 3), 0), t, false);
      g.restore();
      g.save();
      g.translate(640, py - 50);
      drawZone(g, zoneOf(11, { kind: 'rect', w: 120, h: 90 }, 2 + (t % 3), 0), t, false);
      g.restore();
      g.save();
      g.translate(560, py + 70);
      drawZone(g, zoneOf(12, { kind: 'line', len: 170, width: 44 }, 2 + (t % 3), 0), t, false);
      g.restore();
      // 딱지
      for (let i = 0; i < 3; i++) {
        stamp(g, bank.bullet({ shape: 'ttakji' }, 0, 6 + i * 2), 860 + i * 80, patY + 110, t * 2.2 + i, BIG);
      }
      for (let i = 0; i < 3; i++) stamp(g, real.bullet({ shape: 'ttakji' }, 0, 4 + i * 2.5), 880 + i * 40, patY + 200, -t * 3 + i);
      stamp(g, real.bullet({ shape: 'ttakji' }, 1, 7), 1050, patY + 200, t * 2);
      cap(s, '닭 쪽(쓰지 않음)', 1050, patY + 222, 'dim center');

      // ── HUD 표식 ──
      const drawHud = (ox: number, oy: number, z: number): void => {
        g.save();
        g.translate(ox, oy);
        g.scale(z, z);
        mockTile(g, weapon, u, 5);
        skills.forEach((R, i) => mockTile(g, R, u, i === 1 ? 5 : 2 + i, i === 2 ? 0.4 : 0));
        mockTile(g, active, u, 0);
        // 눈금 셋
        const rects = gaugeRects(gl, GAUGES);
        GAUGES.forEach((gv, i) => drawGaugeRow(g, rects[i]!, gv, u, i === 2 ? pulse(t, 2, 0.28) : 0));
        // 모으기 번쩍: 2초마다
        const fl = pulse(t + 1, 2, 0.2);
        if (fl > 0) {
          const b = Math.max(1.5, 2 * u);
          if (fl > 0.9) {
            g.globalAlpha = 0.85;
            g.fillStyle = P.white;
            g.fillRect(weapon.x + b, weapon.y + b, weapon.w - b * 2, weapon.h - b * 2);
          }
          const grow = (1 - fl) * 8 * u;
          g.globalAlpha = fl;
          g.strokeStyle = P.celadon;
          g.lineWidth = Math.max(1, 3 * u * fl);
          g.strokeRect(weapon.x - grow, weapon.y - grow, weapon.w + grow * 2, weapon.h + grow * 2);
          g.globalAlpha = 1;
        }
        // 자물쇠: 다 키운 연장과 둘째 재주
        for (const R of [weapon, skills[1]!]) {
          const sz = Math.round(R.w * 0.34);
          drawLock(g, R.x + R.w - sz * 0.72, R.y + sz * 0.62, sz);
        }
        // 달: 지금 차오름
        const phase = moonPhaseAt(t * 2, false);
        const waxing = (t * 2) % 24 < 12;
        const r = Math.round(11 * u);
        drawMoon(g, active.x + active.w + Math.round(10 * u) + r, active.y + active.h / 2, r, phase, waxing, Math.max(0, (phase - 0.9) / 0.1));
        // 달의 차례: 그믐 → 보름 → 그믐, 공산명월
        const steps = [0, 0.25, 0.5, 0.75, 1];
        steps.forEach((ph, i) => drawMoon(g, 30 + i * 30, active.y + 76, 10, ph, true, ph >= 1 ? 1 : 0));
        steps.slice(0, 4).forEach((ph, i) => drawMoon(g, 30 + (5 + i) * 30, active.y + 76, 10, 0.75 - i * 0.25, false));
        // 금줄: 남은 내성 1 → 0
        [1, 0.7, 0.4, 0.15].forEach((k, i) => drawRope(g, 40 + i * 54, active.y + 120, 1.2, k, t));
        // 머리 숫자 도장 (글은 아래에서 기기 픽셀로 얹는다)
        [3, 12, 108].forEach((n, i) => {
          const hh = 13;
          const label = String(n);
          const px = Math.round(hh * 0.78 * z * env.dpr);
          const st = sealText(px);
          const sw = sealWidth(hh, painter.width(label, st) / (z * env.dpr));
          const cx = 270 + i * 40;
          const cy = active.y + 118;
          drawSealPlate(g, cx, cy, sw, hh);
          g.save();
          g.setTransform(1, 0, 0, 1, 0, 0);
          painter.draw(g, label, (ox + cx * z) * env.dpr, (oy + cy * z) * env.dpr, st, 0.5);
          g.restore();
        });
        g.restore();
      };
      // 밤 바탕 위 (판 안과 같다)
      drawHud(0, hudY + 14, 1);
      drawHud(10, hudY + 236, BIG);
    });
  },
};
