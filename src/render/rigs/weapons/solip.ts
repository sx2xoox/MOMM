/** 솔잎 다발. 끈으로 묶은 솔잎 한 줌. 바늘 끝이 앞을 본다. 쏟아 낼 때 부채꼴로 벌어지며 떤다. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import { HW, T, kick } from './_tool';

const N = 9;
const DARK = '#2f5a4a';
const MID = '#4f8a70';

const rig: HeldRig = {
  muzzle: 16,
  draw(g, kit, t, recoil) {
    const k = kick(recoil);
    g.save();
    const spread = 0.3 + k * 0.22;
    const lines: number[][] = [];
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1) - 0.5;
      const a = u * 2 * spread + Math.sin(t * 22 + i * 1.9) * 0.05 * (0.3 + recoil * 2);
      const len = 14.6 - Math.abs(u) * 5 + kit.hash(i * 7 + 3) * 2;
      lines.push([-2.6 - kit.hash(i) * 1.2, -u * 2.2, 1.4, u * 0.9, 1.4 + Math.cos(a) * len, u * 0.9 + Math.sin(a) * len]);
    }
    // 먹을 먼저 깔고 잎을 올린다
    for (const l of lines) kit.stroke(g, l, 1.3 + HW * 1.5, 0.5 + HW * 1.2, { smooth: false, profile: 'even', wobble: 0 });
    lines.forEach((l, i) => {
      kit.stroke(g, l, 1.3, 0.5, { color: i % 2 ? MID : DARK, smooth: false, seed: i, wobble: 0.2 });
      g.fillStyle = P.venom;
      g.fill(kit.circle(l[4]!, l[5]!, 0.5));
    });
    // 묶은 끈
    kit.group(g, [{ path: kit.poly([0.2, -2.5, 2.6, -2.2, 2.6, 2.2, 0.2, 2.5]), fill: T.cord }], HW * 0.8);
    g.restore();
  },
};

export default rig;
