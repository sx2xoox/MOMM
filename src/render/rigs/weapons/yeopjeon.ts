/** 엽전 꾸러미. 끈에 꿴 엽전 한 줄. 푸른 녹이 슬었다. 던지면 맨 앞 닢이 빠져나간다. */
import type { HeldRig } from '../api';
import type { Part } from '../kit';
import { HW, T, kick } from './_tool';

const rig: HeldRig = {
  muzzle: 14,
  draw(g, kit, t, recoil) {
    const k = kick(recoil);
    g.save();
    g.translate(-k * 1.5, 0);
    // 끈 꼬리와 매듭
    kit.cased(g, [0.6, 0.4, -2.6, 2.4 + Math.sin(t * 3.4) * 0.5, -4.6, 1.4], 0.8, T.cord, 0.45, undefined, true);
    // 옆으로 선 엽전 여섯 닢: 살짝 처진 줄
    const parts: Part[] = [];
    for (let i = 0; i < 6; i++) {
      const x = 1.6 + i * 1.65;
      const y = Math.sin((i / 5) * Math.PI) * 0.9 + Math.sin(t * 6 + i) * 0.12;
      parts.push({ path: kit.ellipse(x, y, 1.15, 3.3, 0.12), fill: i % 2 ? T.patina : T.patinaShade });
    }
    kit.group(g, parts, HW);
    // 맨 앞 닢은 얼굴을 보인다: 네모 구멍
    const fx = 12.6 + k * 4;
    kit.group(g, [{ path: kit.circle(fx, 0.3, 3.3), fill: T.patina, shade: T.patinaShade, shadeDx: 0.7, shadeDy: -0.9 }], HW);
    g.strokeStyle = T.bronzeLit;
    g.lineWidth = 0.55;
    g.stroke(kit.circle(fx, 0.3, 2.45));
    g.fillStyle = T.ironDark;
    g.fillRect(fx - 0.95, 0.3 - 0.95, 1.9, 1.9);
    g.restore();
  },
};

export default rig;
