/**
 * 자리 재기. src/render/rigs/chicken/bounds.ts 의 네모가 실제 그림을 다 품는지 잰다.
 * 닭을 동작마다 그려 불투명한 픽셀의 범위를 구하고, chickenBounds 가 준 네모와 견준다.
 * 몸의 비율·장신구·기운을 고친 뒤에 ?only=bounds 로 열어 "넘친 곳 0" 을 확인한다(수십 초 걸린다).
 * 넘친 줄이 나오면 그 값만큼 bounds.ts 의 표를 키운다.
 */
import type { Anim, BeakStyle, ChickenBody, ChickenLook, CombStyle, TailStyle } from '@/render/look';
import { P } from '@/render/palette';
import { ANIMS, ANIM_FRAMES, chickenBounds, drawChicken, frameTime } from '@/render/rigs/chicken';
import { AURA_KINDS } from '@/render/rigs/chicken/aura';
import { EXTRA_KINDS } from '@/render/rigs/chicken/extras';
import { CAST } from '../cast';
import { cap, makeStage, wipe } from '../lib';
import type { GallerySection } from '../lib';

const BODIES: readonly ChickenBody[] = ['hen', 'rooster', 'chick', 'egg', 'roast', 'bone', 'ghost', 'feet', 'head', 'fat', 'tall', 'serpent'];
const TAILS: readonly TailStyle[] = ['none', 'stub', 'fan', 'sickle', 'long', 'flame', 'bone'];
const COMBS: readonly CombStyle[] = ['single', 'rose', 'crown', 'spike', 'flame', 'droop', 'twin'];
const BEAKS: readonly BeakStyle[] = ['short', 'hook', 'long', 'broken', 'saw'];

/** 굽는 장의 시각 말고도 사이사이를 본다(우두머리는 굽지 않고 바로 그리므로) */
const BETWEEN: Record<Anim, readonly number[]> = {
  idle: [0.8, 1.25, 1.4, 1.7],
  walk: [0.05, 0.21, 0.33],
  windup: [0.06, 0.09, 0.14],
  attack: [0.02, 0.08, 0.1, 0.16, 0.2],
  crow: [0.05, 0.1, 0.2, 0.33, 0.47],
  stun: [0.1, 0.3, 0.5, 0.7],
  hurt: [0, 0.05, 0.08, 0.2],
  spawn: [0, 0.3, 0.33, 0.36, 0.45, 0.5],
  fly: [0.04, 0.12, 0.2, 0.28],
  burrow: [0, 0.03, 0.1, 0.15, 0.3, 0.52, 0.74],
};

const SIZE = 40;
const SIDES = ['왼쪽', '오른쪽', '위', '아래'] as const;

function subjects(): [string, ChickenLook][] {
  const list: [string, ChickenLook][] = [];
  const plain = (body: ChickenBody, more: Partial<ChickenLook> = {}): ChickenLook => ({ body, size: SIZE, palette: { body: P.henWhite }, ...more });
  for (const c of CAST) list.push([`출연진 ${c.name}`, c.look.size > 96 ? { ...c.look, size: 64 } : c.look]);
  for (const body of BODIES) list.push([`몸 ${body}`, plain(body)]);
  for (const kind of EXTRA_KINDS) for (const body of BODIES) list.push([`장신구 ${kind} / ${body}`, plain(body, { extras: [{ kind, amount: 1 }] })]);
  for (const kind of AURA_KINDS) for (const body of BODIES) list.push([`기운 ${kind} / ${body}`, plain(body, { aura: { kind, color: P.dawn } })]);
  for (const tail of TAILS) for (const body of BODIES) list.push([`꼬리 ${tail} / ${body}`, plain(body, { tail })]);
  for (const comb of COMBS) for (const body of BODIES) list.push([`볏 ${comb} / ${body}`, plain(body, { comb })]);
  for (const beak of BEAKS) for (const body of BODIES) list.push([`부리 ${beak} / ${body}`, plain(body, { beak })]);
  return list;
}

export const section: GallerySection = {
  id: 'bounds',
  title: '자리 재기',
  hint: '그림이 차지하는 네모(chickenBounds)가 모자라지 않은지 잰다. 주소에 ?only=bounds 를 붙였을 때만 돈다.',
  order: 70,
  mount(host, env) {
    const s = makeStage(host, 720, 44, env.dpr);
    const status = cap(s, '', 12, 14, 'head');
    const asked = (env.query.get('only') ?? '').split(',').includes('bounds');
    if (!asked) {
      status.textContent = '쉬는 중. ?only=bounds 로 열면 잰다.';
      return () => wipe(s);
    }

    const report = document.createElement('pre');
    report.className = 'spills';
    host.appendChild(report);

    const jobs: [string, ChickenLook, Anim][] = [];
    for (const [name, look] of subjects()) for (const anim of ANIMS) jobs.push([name, look, anim]);
    const probe = document.createElement('canvas');
    const pg = probe.getContext('2d', { willReadFrequently: true })!;
    let next = 0;
    let spills = 0;
    let tightest = Infinity;
    const lines: string[] = [];

    const measure = (name: string, look: ChickenLook, anim: Anim): void => {
      const size = look.size;
      const w = Math.ceil(size * 12);
      const h = Math.ceil(size * 9);
      const ox = w * 0.55;
      const oy = h * 0.72;
      if (probe.width !== w || probe.height !== h) {
        probe.width = w;
        probe.height = h;
      }
      const times: number[] = [...BETWEEN[anim]];
      for (let f = 0; f < ANIM_FRAMES[anim]; f++) times.push(frameTime(look, anim, f));
      let x0 = w;
      let y0 = h;
      let x1 = -1;
      let y1 = -1;
      for (const t of times) {
        pg.setTransform(1, 0, 0, 1, 0, 0);
        pg.clearRect(0, 0, w, h);
        pg.translate(ox, oy);
        drawChicken(pg, look, { anim, t, facing: 1, charge: 1 });
        const px = new Uint32Array(pg.getImageData(0, 0, w, h).data.buffer);
        for (let y = 0; y < h; y++) {
          const row = y * w;
          for (let x = 0; x < w; x++) {
            if (px[row + x]! >>> 24 > 6) {
              if (x < x0) x0 = x;
              if (x > x1) x1 = x;
              if (y < y0) y0 = y;
              if (y > y1) y1 = y;
            }
          }
        }
      }
      if (x1 < 0) return;
      const b = chickenBounds(look, anim);
      // 양수 = 네모 밖으로 넘친 만큼(size 의 몇 배)
      const over = [(b.x0 - (x0 - ox)) / size, (x1 + 1 - ox - b.x1) / size, (b.y0 - (y0 - oy)) / size, (y1 + 1 - oy - b.y1) / size];
      over.forEach((v, i) => {
        if (v > 0.004) {
          spills++;
          lines.push(`${name} · ${anim} · ${SIDES[i]} +${v.toFixed(3)}`);
        }
        if (-v < tightest) tightest = -v;
      });
    };

    return () => {
      wipe(s);
      const start = performance.now();
      while (next < jobs.length && performance.now() - start < 12) {
        const [name, look, anim] = jobs[next++]!;
        measure(name, look, anim);
      }
      const { g } = s;
      g.fillStyle = P.dawn;
      g.fillRect(12, 34, (s.w - 24) * (next / jobs.length), 3);
      const done = next >= jobs.length;
      status.textContent = done
        ? `다 쟀다 · ${jobs.length}가지 · 넘친 곳 ${spills} · 가장 빠듯한 여유 ${tightest.toFixed(3)}`
        : `재는 중 ${next} / ${jobs.length} · 넘친 곳 ${spills}`;
      report.textContent = lines.slice(0, 200).join('\n');
      if (done) document.documentElement.dataset.bounds = String(spills);
    };
  },
};
