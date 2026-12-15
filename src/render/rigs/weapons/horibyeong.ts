/** 호리병. 허리를 끈으로 묶은 조롱박. 주둥이가 앞을 본다. 주둥이 앞에서 바람이 말려 들어간다. */
import { P } from '../../palette';
import type { HeldRig } from '../api';
import { HW, T, kick } from './_tool';

const GOURD = '#bfc9ae';
const GOURD_SHADE = '#93a085';

const rig: HeldRig = {
  muzzle: 15,
  draw(g, kit, t, recoil) {
    const k = kick(recoil);
    g.save();
    g.translate(-k * 1.6, 0);
    g.rotate(-k * 0.12);
    const body = kit.blob([-2.4, 0.4, -0.6, -4.2, 3.6, -4.6, 6.4, -2.2, 8.4, -2.9, 11, -2.6, 12.2, -1, 14.2, -1, 14.2, 1.2, 12.2, 1.2, 11, 2.8, 8.4, 3, 6.4, 2.4, 3.6, 5, -0.6, 4.8], 0.5);
    kit.group(g, [{ path: body, fill: GOURD, shade: GOURD_SHADE, shadeDx: 0.6, shadeDy: -1.6 }], HW);
    g.fillStyle = T.woodDark;
    g.fill(kit.ellipse(14.1, 0.1, 0.6, 1));
    // 허리끈과 술
    kit.clipped(g, body, () => {
      g.fillStyle = P.jade;
      g.fill(kit.poly([5.8, -4, 7.2, -4, 7.4, 4, 6, 4]));
    });
    kit.cased(g, [6.6, 2.6, 6 + Math.sin(t * 3) * 0.6, 5.6, 6.6 + Math.sin(t * 3) * 0.9, 7.4], 0.8, P.jade, 0.4, undefined, true);
    // 말려 드는 바람
    const spin = t * 5;
    const pull = 0.6 + k;
    for (let i = 0; i < 2; i++) {
      const a = spin + i * Math.PI;
      const pts: number[] = [];
      for (let j = 0; j <= 5; j++) {
        const u = j / 5;
        const r = (4.6 - u * 3.8) * pull;
        pts.push(17.4 - u * 2.6 + Math.cos(a + u * 2.6) * r * 0.5, 0.1 + Math.sin(a + u * 2.6) * r);
      }
      kit.stroke(g, pts, 0.4, 1.1, { color: kit.alpha(P.jade, 0.85), seed: i, wobble: 0.1 });
    }
    g.restore();
  },
};

export default rig;
