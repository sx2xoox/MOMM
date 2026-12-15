/** 방울. 자루 끝에 달빛 방울 다섯이 뭉쳐 있다. 가만있어도 조금씩 떨고, 울리면 크게 흔들린다. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import type { Part } from '../kit';
import { HW, T, kick } from './_tool';

const BELLS: readonly (readonly [number, number])[] = [
  [8.2, -3.9],
  [12, -2.4],
  [12.6, 1.8],
  [9.2, 4],
  [9.8, 0.1],
];
const BELL = '#dfe6f4';
const BELL_SHADE = '#a4b0c8';

const rig: HeldRig = {
  muzzle: 14,
  draw(g, kit, t, recoil) {
    const k = kick(recoil);
    g.save();
    g.rotate(Math.sin(recoil * 20) * recoil * 0.25);
    // 자루와 옥빛 끈
    kit.cased(g, [-1.4, 0.8, -3.6, 3.4 + Math.sin(t * 3) * 0.6, -5.4, 2.6], 0.8, P.jade, 0.45, undefined, true);
    kit.group(g, [{ path: kit.limb(-2.4, 0.4, 1.25, 5.6, 0, 1.1), fill: T.wood, shade: T.woodShade, shadeDx: 0, shadeDy: -0.9 }], HW);
    const shake = 0.22 + k * 1.5;
    const parts: Part[] = [];
    const at: [number, number][] = [];
    BELLS.forEach(([x, y], i) => {
      const bx = x + Math.sin(t * 15 + i * 2.1) * shake;
      const by = y + Math.cos(t * 13 + i * 1.3) * shake;
      at.push([bx, by]);
      parts.push({ path: kit.circle(bx, by, 2.35), fill: BELL, shade: BELL_SHADE, shadeDx: 0.6, shadeDy: -0.9 });
    });
    kit.group(g, parts, HW);
    // 방울 입: 짧은 틈과 구멍 하나
    g.fillStyle = T.ironDark;
    at.forEach(([bx, by], i) => {
      const a = Math.atan2(by, bx - 6) + (i === 4 ? 0 : 0.2);
      const c = Math.cos(a);
      const s = Math.sin(a);
      g.fill(kit.ellipse(bx + c * 0.9, by + s * 0.9, 1.25, 0.42, a));
      g.fill(kit.circle(bx - c * 0.3, by - s * 0.3, 0.42));
    });
    g.restore();
  },
};

export default rig;
