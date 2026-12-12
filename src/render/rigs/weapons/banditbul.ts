/** 반딧불 호롱. 막대에 건 얇은 종이 주머니에 반딧불을 모았다. 몇 마리는 밖에서 맴돈다. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import { HW, T, kick } from './_tool';

const GLOW = '#d6f7a8';

const rig: HeldRig = {
  muzzle: 13,
  draw(g, kit, t, recoil) {
    const k = kick(recoil);
    g.save();
    kit.group(g, [{ path: kit.limb(-3, 0.8, 1, 8.6, -3.2, 0.75), fill: T.bamboo }], HW);
    const sw = Math.sin(t * 2.1 + 1) * 0.14 - k * 0.5;
    g.translate(8.6, -3.2);
    g.rotate(sw);
    kit.cased(g, [0, 0, 0, 1.8], 0.6, T.cord, 0.4);
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.1);
    g.fillStyle = kit.alpha(GLOW, 0.14 + 0.1 * pulse);
    g.fill(kit.circle(0, 6.2, 6.6 + k * 2));
    const bag = kit.blob([-1.3, 2, 1.3, 2, 4.2, 5.4, 3.4, 9.2, 0, 10.4, -3.4, 9.2, -4.2, 5.4], 0.5);
    kit.group(g, [{ path: bag, fill: '#eef3d6', shade: '#c5cfa6', shadeDx: 0.9, shadeDy: -1 }, { path: kit.poly([-1.6, 1.2, 1.6, 1.2, 1.2, 2.6, -1.2, 2.6]), fill: P.jade }], HW);
    // 안의 반딧불 넷
    for (let i = 0; i < 4; i++) {
      const a = t * (1.1 + i * 0.37) + i * 1.7;
      const x = Math.cos(a) * 1.9;
      const y = 6.4 + Math.sin(a * 1.3 + i) * 2.2;
      const on = 0.55 + 0.45 * Math.sin(t * 4.3 + i * 2.2);
      g.fillStyle = kit.alpha('#8fd65a', 0.5 + 0.5 * on);
      g.fill(kit.circle(x, y, 1));
      g.fillStyle = P.white;
      g.fill(kit.circle(x, y, 0.4 * on));
    }
    g.restore();
    // 밖에서 맴도는 둘
    g.save();
    for (let i = 0; i < 2; i++) {
      const a = t * (1.6 + i * 0.5) + i * 3;
      const x = 9 + Math.cos(a) * (7 + i * 2);
      const y = 2 + Math.sin(a * 1.2) * (5 + i);
      g.fillStyle = kit.alpha(GLOW, 0.3);
      g.fill(kit.circle(x, y, 1.9));
      g.fillStyle = GLOW;
      g.fill(kit.circle(x, y, 0.85));
    }
    g.restore();
  },
};

export default rig;
