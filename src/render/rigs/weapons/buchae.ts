/** 부채. 반쯤 편 쥘부채. 부칠 때 활짝 펴지며 위에서 아래로 쓸어내린다. 가장자리에 옥빛 띠 한 줄. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import { HW, T, kick, lerp } from './_tool';

const FOLDS = 6;

const rig: HeldRig = {
  muzzle: 16,
  draw(g, kit, _t, recoil) {
    const k = kick(recoil);
    g.save();
    g.rotate(lerp(0.12, -0.7, k) + recoil * 0.5);
    const half = lerp(0.52, 1.02, Math.min(1, recoil * 1.6));
    const r0 = 5;
    const r1 = 15.5;
    const at = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
    // 종이: 주름마다 끝이 톱니진다
    const pts: number[] = [];
    for (let i = 0; i <= FOLDS * 2; i++) pts.push(...at(lerp(-half, half, i / (FOLDS * 2)), i % 2 ? r1 - 0.9 : r1));
    for (let i = FOLDS * 2; i >= 0; i--) pts.push(...at(lerp(-half, half, i / (FOLDS * 2)), r0));
    const paper = kit.poly(pts);
    // 겉살 둘
    const ribA = kit.limb(0, 0, 0.9, ...at(-half, r1 + 0.6), 0.75);
    const ribB = kit.limb(0, 0, 0.9, ...at(half, r1 + 0.6), 0.75);
    kit.group(g, [{ path: paper, fill: T.paper }, { path: ribA, fill: T.woodDark }, { path: ribB, fill: T.woodDark }], HW);
    kit.clipped(g, paper, () => {
      // 접힌 면은 하나 걸러 그늘진다
      g.fillStyle = '#cfc7b2';
      for (let i = 0; i < FOLDS; i++) {
        const a0 = lerp(-half, half, (i * 2) / (FOLDS * 2));
        const a1 = lerp(-half, half, (i * 2 + 1) / (FOLDS * 2));
        g.fill(kit.poly([0, 0, ...at(a0, r1 + 2), ...at(a1, r1 + 2)]));
      }
      // 옥빛 띠
      g.strokeStyle = P.jade;
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(0, 0, r1 - 3.2, -half - 0.1, half + 0.1);
      g.stroke();
    });
    // 속살
    for (let i = 1; i < FOLDS; i++) {
      const a = lerp(-half, half, i / FOLDS);
      kit.stroke(g, [0, 0, ...at(a, r0 + 1.2)], 0.7, 0.7, { color: T.woodDark, smooth: false, profile: 'even', wobble: 0 });
    }
    kit.group(g, [{ path: kit.circle(0, 0, 1.1), fill: T.ironLit }], HW * 0.6);
    g.restore();
  },
};

export default rig;
