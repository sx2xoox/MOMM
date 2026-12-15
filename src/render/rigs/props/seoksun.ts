/** 석순. 굴 바닥에서 솟은 돌기둥 셋. 젖어서 한쪽 면이 번들거린다. 부서지지 않는다. */
import type { PropRig } from '../api';
import type { Part } from '../kit';
import { R, begin, pw, vary } from './_prop';

const ROCK = '#6f7088';
const ROCK_SHADE = '#4a4b62';
const ROCK_LIT = '#9a9cb6';

const rig: PropRig = {
  w: 44,
  h: 58,
  draw(g, kit, seed, shake) {
    begin(g, seed, shake, 0.2);
    const W = pw(kit, 56);
    if (vary(kit, seed, 1) < 0.5) g.scale(-1, 1);
    const tall = 50 + vary(kit, seed, 2) * 8;
    const cone = (x: number, base: number, h: number, lean: number): Path2D =>
      kit.blob([x - base, 6, x - base * 0.72, -h * 0.3, x - base * 0.3 + lean * 0.5, -h * 0.72, x + lean, -h, x + base * 0.34 + lean * 0.5, -h * 0.7, x + base * 0.78, -h * 0.28, x + base, 6, x, 8.6], 0.4);
    const spires: { path: Path2D; x: number; base: number; h: number; lean: number }[] = [
      { x: -13, base: 8, h: 26 + vary(kit, seed, 3) * 8, lean: -1.6 },
      { x: 13.6, base: 7.6, h: 20 + vary(kit, seed, 4) * 7, lean: 1.4 },
      { x: 0, base: 12, h: tall, lean: -1.4 },
    ].map((s) => ({ ...s, path: cone(s.x, s.base, s.h, s.lean) }));
    const parts: Part[] = spires.map((s) => ({ path: s.path, fill: ROCK, shade: ROCK_SHADE, shadeDx: -s.base * 0.42, shadeDy: -1 }));
    kit.group(g, parts, W);
    for (const s of spires) {
      kit.clipped(g, s.path, () => {
        // 젖은 면의 빛과 층층이 쌓인 테
        kit.stroke(g, [s.x - s.base * 0.42, 0, s.x - s.base * 0.26 + s.lean * 0.4, -s.h * 0.5, s.x + s.lean * 0.9 - 0.6, -s.h * 0.9], 2.2, 0.5, { color: ROCK_LIT, seed: seed + s.x, wobble: 0.3 });
        for (let i = 1; i <= 3; i++) {
          const y = -s.h * (i / 4.2);
          const half = s.base * (1 - i / 4.4);
          kit.stroke(g, [s.x - half, y + 1.4, s.x + s.lean * (i / 4), y, s.x + half, y + 1.4], 0.9, 0.9, { color: ROCK_SHADE, profile: 'swell', seed: i, wobble: 0.3 });
        }
      });
    }
    // 고인 물
    g.fillStyle = R.stoneShade;
    g.fill(kit.ellipse(-20, 8, 5.6, 1.5));
    g.restore();
  },
};

export default rig;
