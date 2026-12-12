/**
 * 우두머리 싸움터의 바닥 차림. 오경의 우두머리 넷(계룡 · 가짜봉황 · 첫닭 · 어미)은 같은 바닥(sunroot)을 나눠 쓴다.
 * 그래서 우두머리마다 두 가지를 한다.
 *  1. 바닥을 그 우두머리의 것으로 다시 굽는다: 금의 꼴과 빛, 가운데 위 밑동, 벽에 얹힌 것(arena5.ts, ArenaDress.ground).
 *  2. 그 닭이 살던 자리의 자국을 바닥에 조용히 더 깐다(아래).
 *  - 계룡: 벗겨진 비늘 무더기, 세 줄로 긁힌 발톱 자국
 *  - 가짜봉황: 바람에 밀린 재 둔덕, 타다 만 깃
 *  - 첫닭: 바닥에 넘어진 횃대, 흩어진 짚
 *  - 어미: 둥지에서 흘러나온 짚 다발, 깨진 알껍데기
 * 바닥색 쪽으로 죽인 먹 · 재 · 짚 빛만 쓰고, DRESS_MAX_ALPHA 아래로 칠한다: 1280 화면에서 어느 우두머리의 자리인지는 읽히되
 * 몸 · 탄 · 장판보다 늘 한 겹 아래다. 더운 빛(닭의 전조), 치자(주울 것),
 * 동그란 테(장판의 전조)로 읽히는 것은 쓰지 않는다. 싸움터 씨앗으로 정해져 다시 구워도 같은 자리에 같은 그림이 난다.
 */
import { Rng } from '@/core/rng';
import type { Arena } from '@/sim/types';
import { mix, P } from '../palette';
import { ARENA5 } from './arena5';
import { arenaRects, cutBlob, fillCut, inkStroke, scatter, StampList, wander, type G2, type GroundPainter, type Rect } from './common';
import { sunrootWith } from './sunroot';

/**
 * 차림 한 벌: 바닥에 더 찍는 자국(이 목록)과, 바닥 base 를 대신해 구울 화가(ground).
 * 지금 바닥이 base 가 아니면 ground 는 쓰지 않고 자국만 찍는다
 */
export class ArenaDress extends StampList {
  constructor(
    readonly base: string,
    readonly ground: GroundPainter,
  ) {
    super();
  }
}

/** 싸움터 하나의 차림 */
export type DressPainter = (arena: Arena) => ArenaDress;

/** 우두머리별 오경 바닥 (화가는 한 번만 만든다) */
const GROUND5: Readonly<Record<string, GroundPainter>> = Object.freeze(
  Object.fromEntries(Object.entries(ARENA5).map(([id, style]) => [id, sunrootWith(style)])),
);

function dressFor(id: string): ArenaDress {
  return new ArenaDress('sunroot', GROUND5[id]!);
}

/** 차림이 쓰는 가장 짙은 몫 */
export const DRESS_MAX_ALPHA = 0.7;

/** 벽에서 이만큼 안쪽에만 깐다(벽 그늘 · 뿌리 벽과 겹치지 않게) */
const EDGE = 70;

// 바닥(그을린 잿빛 흙) 쪽으로 죽인 색
const SOOT = mix(P.inkSoft, P.ashDark, 0.25);
const SCALE = mix(P.henGrey, P.ashDark, 0.35);
const LIP = mix(P.ash, P.paperShade, 0.3);
const ASH = mix(P.ash, P.henGrey, 0.4);
const ASH_LIT = mix(P.ash, P.paper, 0.3);
const WOOD = mix(P.henBrown, P.ashDark, 0.55);
const WOOD_DARK = mix(WOOD, P.inkSoft, 0.45);
const STRAW = mix(P.paperShade, P.ashDark, 0.3);
const SHELL = mix(P.bone, P.ash, 0.45);

function inner(arena: Arena): Rect {
  const r = arenaRects(arena).inner;
  return { x0: r.x0 + EDGE, y0: r.y0 + EDGE, x1: r.x1 - EDGE, y1: r.y1 - EDGE };
}

function seeded(arena: Arena, salt: number): Rng {
  return new Rng((arena.seed ^ salt) >>> 0);
}

/** 옅게 칠하고 돌려놓는다 */
function faint(g: G2, a: number, draw: () => void): void {
  g.globalAlpha = Math.min(DRESS_MAX_ALPHA, a);
  draw();
  g.globalAlpha = 1;
}

/** 물고기 비늘 꼴 하나: 둥근 쪽이 바깥 */
function scalePath(g: G2, x: number, y: number, r: number, a: number): void {
  const c = Math.cos(a);
  const s = Math.sin(a);
  g.beginPath();
  for (let i = 0; i <= 10; i++) {
    const t = -Math.PI / 2 + (i / 10) * Math.PI;
    const lx = Math.cos(t) * r;
    const ly = Math.sin(t) * r * 0.9;
    g.lineTo(x + lx * c - ly * s, y + lx * s + ly * c);
  }
  // 밑동은 살짝 오목하게
  g.quadraticCurveTo(x - r * 0.35 * c, y - r * 0.35 * s, x + r * 0.9 * s, y - r * 0.9 * c);
  g.closePath();
}

const gyeryong: DressPainter = (arena) => {
  const rng = seeded(arena, 0x6e7e1700);
  const area = inner(arena);
  const list = dressFor('gyeryong');
  // 벗겨진 비늘 무더기
  scatter(rng, area, 250, 0.6, (x, y) => {
    const n = 6 + Math.floor(rng.range(0, 7));
    const lean = rng.angle();
    const bits: number[] = [];
    for (let i = 0; i < n; i++) bits.push(x + rng.range(-34, 34), y + rng.range(-24, 24), rng.range(10, 17), lean + rng.range(-0.7, 0.7));
    list.at(x, y, 56, (g) => {
      for (let i = 0; i < bits.length; i += 4) {
        const bx = bits[i]!;
        const by = bits[i + 1]!;
        const r = bits[i + 2]!;
        const a = bits[i + 3]!;
        faint(g, 0.56, () => {
          g.fillStyle = SCALE;
          scalePath(g, bx, by, r, a);
          g.fill();
        });
        faint(g, 0.62, () => {
          g.strokeStyle = SOOT;
          g.lineWidth = 1.8;
          scalePath(g, bx, by, r, a);
          g.stroke();
        });
      }
    });
  });
  // 발톱 자국: 나란히 굽은 세 줄. 패인 골(먹)과 한쪽으로 밀려 올라온 턱(재)
  scatter(rng, area, 420, 0.5, (x, y) => {
    const a = rng.angle();
    const len = rng.range(90, 160);
    const bend = rng.range(-0.25, 0.25);
    const gap = rng.range(9, 13);
    const nx = -Math.sin(a);
    const ny = Math.cos(a);
    const lines: number[][] = [];
    for (let k = -1; k <= 1; k++) {
      const ox = x + nx * gap * k;
      const oy = y + ny * gap * k;
      const l = len * (k === 0 ? 1 : rng.range(0.75, 0.92));
      const pts: number[] = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6 - 0.5;
        const sw = bend * l * (0.25 - t * t);
        pts.push(ox + Math.cos(a) * l * t + nx * sw, oy + Math.sin(a) * l * t + ny * sw);
      }
      lines.push(pts);
    }
    list.at(x, y, len * 0.6 + gap * 2, (g) => {
      for (const pts of lines) {
        faint(g, 0.42, () => inkStroke(g, pts.map((v, i) => v + (i % 2 === 0 ? nx * 3.4 : ny * 3.4)), 2.6, LIP, 0.9));
        faint(g, 0.66, () => inkStroke(g, pts, 5.6, SOOT, 0.9));
      }
    });
  });
  return list;
};

/** 깃 하나의 꼴: 깃대를 따라 양쪽 깃가지, 끝이 좁다. notch = 타서 떨어져 나간 자리 */
function plumePts(x: number, y: number, a: number, len: number, w: number, notch: number): number[] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const pts: number[] = [];
  const n = 9;
  for (let side = 1; side >= -1; side -= 2) {
    for (let j = 0; j <= n; j++) {
      const i = side === 1 ? j : n - j;
      const t = i / n;
      let ww = w * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - 0.35 * t);
      if (side === 1 && Math.abs(t - notch) < 0.08) ww *= 0.35;
      const lx = (t - 0.5) * len;
      const ly = ww * side;
      pts.push(x + lx * c - ly * s, y + lx * s + ly * c);
    }
  }
  return pts;
}

const gajjabonghwang: DressPainter = (arena) => {
  const rng = seeded(arena, 0x0a5bea70);
  const area = inner(arena);
  const list = dressFor('gajjabonghwang');
  // 재 둔덕: 한 바람에 밀린 듯 결이 같은 쪽으로 눕는다
  const wind = rng.angle();
  scatter(rng, area, 300, 0.6, (x, y) => {
    const a = wind + rng.range(-0.25, 0.25);
    const rx = rng.range(60, 120);
    const ry = rng.range(12, 22);
    const outer = cutBlob(rng, 0, 0, rx, ry, 0.22);
    const core = cutBlob(rng, rx * 0.1, -ry * 0.15, rx * 0.6, ry * 0.45, 0.25);
    const ripple: number[][] = [];
    for (let k = 0; k < 2; k++) {
      const off = ry * (0.25 + k * 0.4);
      ripple.push([-rx * 0.55, off, -rx * 0.1, off + 2, rx * 0.4, off - 1]);
    }
    list.at(x, y, rx + 8, (g) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      faint(g, 0.46, () => fillCut(g, outer, ASH));
      faint(g, 0.36, () => fillCut(g, core, ASH_LIT));
      for (const r of ripple) faint(g, 0.42, () => inkStroke(g, r, 2, SOOT, 0.9));
      g.restore();
    });
  });
  // 타다 만 깃: 그을린 깃 몸, 깃대 한 줄
  scatter(rng, area, 330, 0.55, (x, y) => {
    const a = rng.angle();
    const len = rng.range(64, 110);
    const w = len * rng.range(0.13, 0.18);
    const body = plumePts(x, y, a, len, w, rng.range(0.35, 0.75));
    const shaft = [x - Math.cos(a) * len * 0.62, y - Math.sin(a) * len * 0.62, x + Math.cos(a) * len * 0.48, y + Math.sin(a) * len * 0.48];
    list.at(x, y, len * 0.7, (g) => {
      faint(g, 0.62, () => fillCut(g, body, SOOT));
      faint(g, 0.5, () => inkStroke(g, shaft, 2.4, ASH, 0.6));
    });
  });
  return list;
};

/** 짚 한 줌: 가는 줄 여럿, 한쪽으로 대충 눕는다 */
function strawTuft(rng: Rng, x: number, y: number, n: number, len: number, lean: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < n; i++) {
    const a = lean + rng.range(-0.6, 0.6);
    const l = len * rng.range(0.5, 1.1);
    const sx = x + rng.range(-12, 12);
    const sy = y + rng.range(-9, 9);
    const bend = rng.range(-0.18, 0.18);
    out.push([sx, sy, sx + Math.cos(a + bend) * l * 0.5, sy + Math.sin(a + bend) * l * 0.5, sx + Math.cos(a) * l, sy + Math.sin(a) * l]);
  }
  return out;
}

function addStraw(list: StampList, rng: Rng, x: number, y: number, n: number, len: number): void {
  const tuft = strawTuft(rng, x, y, n, len, rng.angle());
  list.at(x, y, len + 16, (g) => {
    for (const s of tuft) faint(g, 0.6, () => inkStroke(g, s, 2.4, STRAW, 0.7));
  });
}

const cheotdak: DressPainter = (arena) => {
  const rng = seeded(arena, 0xc4e07dac);
  const area = inner(arena);
  const list = dressFor('cheotdak');
  // 넘어진 횃대: 아래쪽 1/3 에 비스듬히 누운 긴 나무 하나와, 부러져 나간 짧은 토막
  const beams: Array<[number, number, number, number, number]> = [];
  const span = area.x1 - area.x0;
  const by = area.y0 + (area.y1 - area.y0) * rng.range(0.62, 0.74);
  beams.push([area.x0 + span * rng.range(0.32, 0.42), by, rng.range(-0.18, 0.18), span * rng.range(0.34, 0.42), 30]);
  beams.push([area.x0 + span * rng.range(0.7, 0.8), by + rng.range(-120, -60), rng.range(0.5, 0.9), span * 0.12, 26]);
  for (const [cx, cy, a, len, w] of beams) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const at = (u: number, v: number): [number, number] => [cx + u * c - v * s, cy + u * s + v * c];
    const outline: number[] = [];
    const n = 12;
    for (let i = 0; i <= n; i++) outline.push(...at((i / n - 0.5) * len, -w / 2 + rng.range(-1.5, 1.5)));
    // 부러진 끝은 들쭉날쭉
    outline.push(...at(len / 2 + 6, -w * 0.15), ...at(len / 2 - 4, w * 0.1));
    for (let i = n; i >= 0; i--) outline.push(...at((i / n - 0.5) * len, w / 2 + rng.range(-1.5, 1.5)));
    const grain: number[][] = [];
    for (let k = 0; k < 3; k++) {
      const v = (k - 1) * w * 0.26 + rng.range(-2, 2);
      const u0 = rng.range(-0.48, -0.2) * len;
      const u1 = rng.range(0.15, 0.46) * len;
      grain.push([...at(u0, v), ...at((u0 + u1) / 2, v + rng.range(-2, 2)), ...at(u1, v)]);
    }
    const shade = [...at(-len / 2, w / 2 - 2), ...at(len / 2, w / 2 - 2)];
    list.at(cx, cy, len / 2 + w, (g) => {
      faint(g, 0.64, () => fillCut(g, outline, WOOD));
      faint(g, 0.5, () => inkStroke(g, shade, w * 0.3, WOOD_DARK, 0.3));
      for (const gr of grain) faint(g, 0.5, () => inkStroke(g, gr, 1.8, WOOD_DARK, 0.8));
    });
    // 횃대 둘레에 떨어진 짚
    for (let i = 0; i < 6; i++) {
      const [sx, sy] = at(rng.range(-0.5, 0.5) * len, (rng.chance(0.5) ? 1 : -1) * (w * 0.5 + rng.range(10, 36)));
      addStraw(list, rng, sx, sy, 3 + Math.floor(rng.range(0, 4)), rng.range(18, 30));
    }
  }
  // 바닥 곳곳의 짚
  scatter(rng, area, 220, 0.55, (x, y) => addStraw(list, rng, x, y, 5 + Math.floor(rng.range(0, 6)), rng.range(22, 36)));
  return list;
};

const eomi: DressPainter = (arena) => {
  const rng = seeded(arena, 0xe0313e57);
  const area = inner(arena);
  const list = dressFor('eomi');
  // 둥지에서 흘러나온 짚 다발: 굽은 짚이 뭉쳐 있다
  scatter(rng, area, 260, 0.6, (x, y) => {
    const n = 10 + Math.floor(rng.range(0, 9));
    const curls: number[][] = [];
    for (let i = 0; i < n; i++) curls.push(wander(rng, x + rng.range(-26, 26), y + rng.range(-18, 18), rng.angle(), rng.range(8, 12), 3, 0.7));
    list.at(x, y, 76, (g) => {
      for (const c of curls) faint(g, 0.6, () => inkStroke(g, c, 2.4, STRAW, 0.7));
    });
  });
  // 깨진 알껍데기: 모난 조각, 안쪽 굽은 그늘 한 줄
  scatter(rng, area, 290, 0.55, (x, y) => {
    const n = 3 + Math.floor(rng.range(0, 4));
    const bits: Array<{ pts: number[]; arc: number[] }> = [];
    for (let i = 0; i < n; i++) {
      const bx = x + rng.range(-24, 24);
      const by = y + rng.range(-17, 17);
      const r = rng.range(8, 15);
      const pts = cutBlob(rng, bx, by, r, r * 0.75, 0.45, 5 + Math.floor(rng.range(0, 3)));
      const a = rng.angle();
      bits.push({ pts, arc: [bx + Math.cos(a) * r * 0.6, by + Math.sin(a) * r * 0.6, bx + Math.cos(a + 1) * r * 0.3, by + Math.sin(a + 1) * r * 0.3, bx + Math.cos(a + 2) * r * 0.55, by + Math.sin(a + 2) * r * 0.55] });
    }
    list.at(x, y, 42, (g) => {
      for (const b of bits) {
        faint(g, 0.66, () => fillCut(g, b.pts, SHELL));
        faint(g, 0.5, () => inkStroke(g, b.arc, 1.6, SOOT, 0.6));
      }
    });
  });
  return list;
};

/** 우두머리 id → 바닥 차림. 여기 없는 우두머리의 싸움터는 바닥 그대로 */
export const BOSS_DRESS: Readonly<Record<string, DressPainter>> = Object.freeze({ gyeryong, gajjabonghwang, cheotdak, eomi });

export function dressOf(bossId: string): DressPainter | null {
  return Object.prototype.hasOwnProperty.call(BOSS_DRESS, bossId) ? BOSS_DRESS[bossId]! : null;
}
