/** 탄 22가지. 닭의 탄 · 굵은 탄 · 밤손님의 탄. 전부 창고에서 구운 그림이다. */
import { createSpriteBank } from '@/render/bake';
import { BULLET_SHAPES } from '@/render/bullets';
import type { SpriteFrame } from '@/render/rigs/api';
import { cap, makeStage, wipe } from '../lib';
import type { GallerySection } from '../lib';

const CELL = 64;
const LEFT = 112;
const TOP = 26;
/** 큰 줄의 배율 */
const BIG = 2;

function stamp(g: CanvasRenderingContext2D, f: SpriteFrame, x: number, y: number, angle: number, zoom = 1): void {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(zoom, zoom);
  g.drawImage(f.img, -f.ax, -f.ay, f.w, f.h);
  g.restore();
}

export const section: GallerySection = {
  id: 'bullets',
  title: '탄',
  hint: '더운 색 = 닭의 탄, 찬 색 = 밤손님의 탄. 큰 줄은 반지름 6을 두 배로 본 것, 작은 줄은 제 크기(반지름 4 · 6 · 9).',
  order: 40,
  mount(host, env) {
    const ratio = env.dpr * BIG;
    const big = createSpriteBank(ratio);
    const bigBold = createSpriteBank(ratio, { boldBullets: true });
    const real = createSpriteBank(env.dpr);
    const realBold = createSpriteBank(env.dpr, { boldBullets: true });
    const rows = ['닭의 탄', '닭 · 굵은 탄', '밤손님의 탄', '제 크기 · 닭', '제 크기 · 굵은 탄', '제 크기 · 밤손님', '돌려 본 것'];
    const rowH = [50, 50, 50, 34, 34, 34, 40];
    const w = LEFT + BULLET_SHAPES.length * CELL + 150;
    let h = TOP;
    const ys: number[] = [];
    for (const rh of rowH) {
      ys.push(h + rh / 2);
      h += rh;
    }
    h += 10;
    const s = makeStage(host, w, h, env.dpr);
    BULLET_SHAPES.forEach((shape, i) => cap(s, shape, LEFT + i * CELL + CELL / 2, 8, 'center'));
    rows.forEach((r, i) => cap(s, r, 10, ys[i]! - 7, 'head'));
    cap(s, '종이 위', LEFT + BULLET_SHAPES.length * CELL + 75, 8, 'ink center');

    return (t) => {
      const { g } = s;
      const paperX = LEFT + BULLET_SHAPES.length * CELL;
      wipe(s, [paperX, 0, 150, h]);
      BULLET_SHAPES.forEach((shape, i) => {
        const x = LEFT + i * CELL + CELL / 2;
        const look = { shape };
        stamp(g, big.bullet(look, 1, 6), x, ys[0]!, 0, BIG);
        stamp(g, bigBold.bullet(look, 1, 6), x, ys[1]!, 0, BIG);
        stamp(g, big.bullet(look, 0, 6), x, ys[2]!, 0, BIG);
        const sizes = [4, 6, 9];
        sizes.forEach((r, k) => {
          const dx = (k - 1) * 19 + (k === 2 ? 4 : 0);
          stamp(g, real.bullet(look, 1, r), x + dx, ys[3]!, 0);
          stamp(g, realBold.bullet(look, 1, r), x + dx, ys[4]!, 0);
          stamp(g, real.bullet(look, 0, r), x + dx, ys[5]!, 0);
        });
        stamp(g, real.bullet(look, 1, 6), x - 11, ys[6]!, t * 3 + i);
        stamp(g, real.bullet(look, 0, 6), x + 11, ys[6]!, -t * 3 + i);
      });
      // 종이 위: 몇 가지만
      (['orb', 'egg', 'feather', 'flame'] as const).forEach((shape, i) => {
        const x = paperX + 24 + i * 34;
        stamp(g, real.bullet({ shape }, 1, 6), x, ys[3]!, 0);
        stamp(g, realBold.bullet({ shape }, 1, 6), x, ys[4]!, 0);
        stamp(g, real.bullet({ shape }, 0, 6), x, ys[5]!, 0);
      });
      (['orb', 'feather', 'blade'] as const).forEach((shape, i) => {
        const x = paperX + 30 + i * 46;
        stamp(g, big.bullet({ shape }, 1, 6), x, ys[0]!, 0, BIG);
        stamp(g, big.bullet({ shape }, 0, 6), x, ys[2]!, 0, BIG);
      });
    };
  },
};
