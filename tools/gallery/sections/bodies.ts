/** 몸 12가지 × 동작 10가지. 전부 바로 그린다(굽지 않는다). */
import type { ChickenBody, ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import { ANIMS } from '@/render/rigs/chicken';
import { ANIM_LABEL, cap, chickenAt, loopTime, makeStage, shadow, shadowRadius, wipe } from '../lib';
import type { GallerySection } from '../lib';

const BODIES: { body: ChickenBody; label: string; look: ChickenLook }[] = [
  { body: 'hen', label: 'hen 암탉', look: { body: 'hen', size: 44, palette: { body: P.henWhite } } },
  { body: 'rooster', label: 'rooster 장닭', look: { body: 'rooster', size: 48, palette: { body: P.henRust, wing: '#e2b85c', tail: P.henCream } } },
  { body: 'chick', label: 'chick 병아리', look: { body: 'chick', size: 30, palette: { body: P.chick } } },
  { body: 'egg', label: 'egg 알', look: { body: 'egg', size: 42, palette: { body: P.henWhite } } },
  { body: 'roast', label: 'roast 통닭', look: { body: 'roast', size: 44, palette: { body: P.batter } } },
  { body: 'bone', label: 'bone 뼈닭', look: { body: 'bone', size: 44, palette: { body: P.bone } } },
  { body: 'ghost', label: 'ghost 넋', look: { body: 'ghost', size: 46, palette: { body: '#dfe3dc' } } },
  { body: 'feet', label: 'feet 닭발', look: { body: 'feet', size: 42, palette: { body: P.leg } } },
  { body: 'head', label: 'head 닭대가리', look: { body: 'head', size: 44, palette: { body: P.henWhite } } },
  { body: 'fat', label: 'fat 씨암탉', look: { body: 'fat', size: 50, palette: { body: P.henCream } } },
  { body: 'tall', label: 'tall 싸움닭', look: { body: 'tall', size: 56, palette: { body: P.henBrown } } },
  { body: 'serpent', label: 'serpent 뱀꼬리', look: { body: 'serpent', size: 36, palette: { body: P.henGrey } } },
];

const CELL_W = 118;
const CELL_H = 104;
const LEFT = 104;
const TOP = 26;
const PAPER_W = 2 * CELL_W;

export const section: GallerySection = {
  id: 'bodies',
  title: '몸과 동작',
  hint: '몸 12가지가 동작 10가지를 한다. 오른쪽 두 칸은 종이 위에서 본 모습(가만히 · 걷기).',
  order: 10,
  mount(host, env) {
    const w = LEFT + ANIMS.length * CELL_W + PAPER_W;
    const h = TOP + BODIES.length * CELL_H + 8;
    const s = makeStage(host, w, h, env.dpr);
    ANIMS.forEach((a, i) => cap(s, ANIM_LABEL[a], LEFT + i * CELL_W + CELL_W / 2, 7, 'head center'));
    cap(s, '종이 위', LEFT + ANIMS.length * CELL_W + PAPER_W / 2, 7, 'ink center');
    BODIES.forEach((b, r) => cap(s, b.label, 10, TOP + r * CELL_H + CELL_H / 2 - 6, 'head'));

    return (t) => {
      const { g } = s;
      wipe(s, [LEFT + ANIMS.length * CELL_W, 0, PAPER_W, h]);
      BODIES.forEach((b, r) => {
        const feet = TOP + (r + 1) * CELL_H - 20;
        const wide = b.body === 'serpent' ? 22 : 0;
        ANIMS.forEach((a, c) => {
          const x = LEFT + c * CELL_W + CELL_W / 2 - 4 + wide;
          shadow(g, x, feet, shadowRadius(b.look));
          chickenAt(g, b.look, x, feet, a, loopTime(a, t));
        });
        (['idle', 'walk'] as const).forEach((a, c) => {
          const x = LEFT + (ANIMS.length + c) * CELL_W + CELL_W / 2 - 4 + wide;
          shadow(g, x, feet, shadowRadius(b.look), true);
          chickenAt(g, b.look, x, feet, a, t);
        });
      });
    };
  },
};
