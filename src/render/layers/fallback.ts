/**
 * 이름에 맞는 리그가 없을 때 쓰는 그림. 새 밤손님·소품·아군을 정의만 먼저 넣고 그림을 아직 안 그렸을 때
 * 화면이 깨지지 않게 한다(개발 중에는 콘솔에 한 번 알린다). 같은 먹선·평면 문법으로 그린다.
 */
import { TAU } from '@/core/math';
import { P } from '../palette';
import type { AllyRig, CreatureRig, HeldRig, PropRig } from '../rigs/api';

const warned = new Set<string>();

export function warnMissing(kind: string, id: string): void {
  const key = `${kind}:${id}`;
  if (warned.has(key)) return;
  warned.add(key);
  if (import.meta.env?.DEV) console.warn(`[render] ${kind} 리그가 없다: ${id}`);
}

/** 두건 쓴 그림자 하나 */
export const fallbackCreature: CreatureRig = {
  height: 30,
  hand: { x: 8, y: -13 },
  draw(g, pose) {
    g.save();
    const bob = Math.sin(pose.t * 9) * 1.2 * pose.move;
    if (pose.downed) {
      g.translate(0, -5);
      g.rotate(Math.PI / 2);
    }
    g.translate(0, bob);
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(-9, 0);
    g.quadraticCurveTo(-11, -18, 0, -29);
    g.quadraticCurveTo(11, -18, 9, 0);
    g.closePath();
    g.strokeStyle = P.black;
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = P.indigoLit;
    g.fill();
    g.fillStyle = P.indigo;
    g.beginPath();
    g.moveTo(2, -1);
    g.quadraticCurveTo(10, -16, 2, -27);
    g.quadraticCurveTo(12, -18, 9, 0);
    g.closePath();
    g.fill();
    g.fillStyle = P.celadon;
    g.fillRect(1, -21, 2.2, 3);
    g.fillRect(5.4, -21, 2.2, 3);
    g.restore();
  },
};

export const fallbackHeld: HeldRig = {
  muzzle: 16,
  draw(g, _kit, _t, recoil) {
    g.save();
    g.translate(-recoil * 3, 0);
    g.strokeStyle = P.black;
    g.lineWidth = 4.4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(15, 0);
    g.stroke();
    g.strokeStyle = P.celadon;
    g.lineWidth = 2;
    g.stroke();
    g.restore();
  },
};

/** 이끼 낀 돌 */
export const fallbackProp: PropRig = {
  w: 40,
  h: 30,
  draw(g, _kit, seed, shake) {
    g.save();
    g.translate(Math.sin(seed * 12.9 + shake * 40) * shake * 2.5, 0);
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(-18, 0);
    g.lineTo(-15, -17);
    g.lineTo(-4, -27);
    g.lineTo(10, -24);
    g.lineTo(18, -11);
    g.lineTo(17, 0);
    g.closePath();
    g.strokeStyle = P.black;
    g.lineWidth = 3.2;
    g.stroke();
    g.fillStyle = P.ash;
    g.fill();
    g.fillStyle = P.ashDark;
    g.beginPath();
    g.moveTo(17, 0);
    g.lineTo(18, -11);
    g.lineTo(10, -24);
    g.lineTo(4, -10);
    g.lineTo(-2, 0);
    g.closePath();
    g.fill();
    g.restore();
  },
};

/** 떠 있는 작은 불 */
export const fallbackAlly: AllyRig = {
  height: 22,
  draw(g, pose) {
    g.save();
    const y = -13 + Math.sin(pose.t * 4) * 2;
    g.beginPath();
    g.moveTo(0, y - 10);
    g.quadraticCurveTo(8, y - 2, 6, y + 4);
    g.arc(0, y + 3, 6, 0, Math.PI);
    g.quadraticCurveTo(-8, y - 2, 0, y - 10);
    g.strokeStyle = P.black;
    g.lineWidth = 2.6;
    g.stroke();
    g.fillStyle = P.wisp;
    g.fill();
    g.fillStyle = P.white;
    g.beginPath();
    g.arc(0, y + 3, 2.6, 0, TAU);
    g.fill();
    g.restore();
  },
};
