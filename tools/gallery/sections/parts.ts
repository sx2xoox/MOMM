/** 부품 견본: 볏 · 꼬리 · 눈 · 부리 · 무늬 · 장신구 · 기운. 이름은 look.ts 에 적는 값 그대로다. */
import type { Anim, AuraKind, BeakStyle, ChickenLook, CombStyle, EyeStyle, FeatherPattern, TailStyle } from '@/render/look';
import { P } from '@/render/palette';
import { AURA_KINDS } from '@/render/rigs/chicken/aura';
import { EXTRA_KINDS } from '@/render/rigs/chicken/extras';
import { cap, chickenAt, loopTime, makeStage, shadow, shadowRadius, wipe } from '../lib';
import type { GallerySection } from '../lib';

interface Item {
  label: string;
  look: ChickenLook;
  anim?: Anim;
  note?: string;
}

interface Row {
  title: string;
  items: Item[];
  /** 칸 크기 */
  w: number;
  h: number;
  perRow?: number;
}

const hen = (over: Partial<ChickenLook>): ChickenLook => ({ body: 'hen', size: 60, palette: { body: P.henWhite }, ...over });
const roo = (over: Partial<ChickenLook>): ChickenLook => ({ body: 'rooster', size: 64, palette: { body: P.henCream, wing: P.ochre, tail: P.henRust }, ...over });

const COMBS: CombStyle[] = ['none', 'single', 'rose', 'crown', 'spike', 'flame', 'droop', 'twin'];
const TAILS: TailStyle[] = ['none', 'stub', 'fan', 'sickle', 'long', 'flame', 'bone'];
const EYES: EyeStyle[] = ['dot', 'angry', 'crazed', 'hollow', 'closed', 'none', 'cross', 'glow', 'sleepy'];
const BEAKS: BeakStyle[] = ['short', 'hook', 'long', 'broken', 'none', 'saw'];
const PATTERNS: FeatherPattern[] = ['solid', 'barred', 'speckled', 'laced', 'patchy', 'naked', 'charred', 'batter', 'glaze', 'frost', 'bone'];

const PATTERN_PALETTE: Partial<Record<FeatherPattern, ChickenLook['palette']>> = {
  barred: { body: P.henGrey, mark: P.henWhite },
  laced: { body: P.henBrown, wing: P.henRust },
  patchy: { body: P.henCream },
  naked: { body: '#e3b39a', wing: '#d9a58c' },
  charred: { body: P.henCream },
  batter: { body: P.batter },
  glaze: { body: P.batter },
  frost: { body: P.henGrey },
  bone: { body: P.henBlack },
};

/** 장신구마다 어울리는 몸 위에 올려 본다 */
function extraLook(kind: (typeof EXTRA_KINDS)[number]): ChickenLook {
  switch (kind) {
    case 'crack':
      return { body: 'egg', size: 58, palette: { body: P.henWhite }, extras: [{ kind }] };
    case 'spurs':
      return { body: 'tall', size: 76, palette: { body: P.henRust }, extras: [{ kind }] };
    case 'wingBlade':
    case 'secondHead':
    case 'crownGold':
    case 'sack':
      return roo({ extras: [{ kind }] });
    case 'halo':
      return { body: 'ghost', size: 62, palette: { body: '#dfe3dc' }, extras: [{ kind }] };
    case 'gat':
    case 'talisman':
    case 'mask':
      return hen({ extras: [{ kind }], eye: 'dot' });
    default:
      return hen({ extras: [{ kind }], palette: { body: kind === 'blindfold' || kind === 'bandana' ? P.henBrown : P.henWhite } });
  }
}

const ROWS: Row[] = [
  { title: '볏 comb', w: 112, h: 112, items: COMBS.map((comb) => ({ label: comb, look: hen({ comb }), anim: 'idle' })) },
  { title: '꼬리 tail', w: 150, h: 122, items: TAILS.map((tail) => ({ label: tail, look: roo({ tail, palette: { body: P.henCream, wing: P.ochre, tail: tail === 'flame' ? P.persimmon : P.henRust } }), anim: 'walk' })) },
  { title: '눈 eye', w: 112, h: 112, items: EYES.map((eye) => ({ label: eye, look: { body: 'head', size: 62, palette: { body: P.henWhite, eye: eye === 'glow' ? P.dawn : undefined }, eye }, anim: 'idle' })) },
  { title: '부리 beak', w: 126, h: 112, items: BEAKS.map((beak) => ({ label: beak, look: hen({ beak }), anim: 'crow' })) },
  { title: '무늬 pattern', w: 112, h: 112, items: PATTERNS.map((pattern) => ({ label: pattern, look: hen({ pattern, palette: PATTERN_PALETTE[pattern] ?? { body: P.henWhite } }), anim: 'walk' })) },
  { title: '장신구 extra', w: 134, h: 128, perRow: 8, items: EXTRA_KINDS.map((kind) => ({ label: kind, look: extraLook(kind), anim: 'walk' })) },
  {
    title: '기운 aura',
    w: 150,
    h: 130,
    items: AURA_KINDS.map((kind: AuraKind) => {
      const color = { glow: P.dawn, flame: P.persimmon, frost: P.ice, shadow: P.shade, spark: P.gardeniaLit, poison: P.venom, dawn: P.dawn }[kind];
      return { label: kind, look: hen({ aura: { kind, color }, palette: { body: kind === 'shadow' ? P.henBlack : P.henWhite } }), anim: 'idle' as Anim };
    }),
  },
];

const LEFT = 14;
const ROW_GAP = 30;

export const section: GallerySection = {
  id: 'parts',
  title: '부품',
  hint: '칸 아래 이름이 look 에 적는 값이다. 맨 아래 띠는 같은 부품을 종이 위에서 본 것.',
  order: 20,
  mount(host, env) {
    // 줄마다 높이가 다르므로 먼저 자리를 잰다
    let y = 8;
    let width = 0;
    const places: { row: Row; item: Item; x: number; feet: number }[] = [];
    for (const row of ROWS) {
      const per = row.perRow ?? row.items.length;
      const lines = Math.ceil(row.items.length / per);
      width = Math.max(width, LEFT + per * row.w + 10);
      row.items.forEach((item, i) => {
        const cx = LEFT + (i % per) * row.w + row.w / 2;
        const feet = y + ROW_GAP + Math.floor(i / per) * row.h + row.h - 26;
        places.push({ row, item, x: cx, feet });
      });
      (row as Row & { y: number }).y = y;
      y += ROW_GAP + lines * row.h + 4;
    }
    const paperY = y + 6;
    const paperH = 118;
    const h = paperY + paperH;
    const s = makeStage(host, width, h, env.dpr);
    for (const row of ROWS) cap(s, row.title, LEFT, (row as Row & { y: number }).y + 8, 'head');
    for (const p of places) cap(s, p.item.label, p.x, p.feet + 9, 'center');
    cap(s, '종이 위', LEFT, paperY + 6, 'ink');

    // 종이 위에서 볼 견본: 줄마다 둘씩
    const onPaper: Item[] = [];
    for (const row of ROWS) onPaper.push(row.items[1]!, row.items[Math.min(row.items.length - 1, 4)]!);

    return (t) => {
      const { g } = s;
      wipe(s, [0, paperY, width, paperH]);
      for (const p of places) {
        const anim = env.anim ?? p.item.anim ?? 'idle';
        shadow(g, p.x, p.feet, shadowRadius(p.item.look));
        chickenAt(g, p.item.look, p.x - 6, p.feet, anim, loopTime(anim, t));
      }
      onPaper.forEach((item, i) => {
        const x = 70 + i * ((width - 100) / onPaper.length);
        shadow(g, x, paperY + paperH - 22, shadowRadius(item.look), true);
        chickenAt(g, item.look, x, paperY + paperH - 22, 'idle', t);
      });
    };
  },
};
