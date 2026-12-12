/**
 * 장신구 24가지. 닭의 몸이 정해 준 자리(Anchors)에 붙는다.
 * 층: back(몸 뒤) → body(몸 위, 날개 아래) → head(머리 위) → front(맨 앞).
 * 새 장신구를 더하려면: look.ts 의 ChickenExtraKind 에 이름을 더하고, 여기 PAINTERS 에 그리는 함수를 더한다.
 */
import type { ChickenExtra, ChickenExtraKind } from '../../look';
import { P } from '../../palette';
import { kit } from '../kit';
import type { Part } from '../kit';
import { beak, combBack, eye, headPath, wingAngle } from './parts';
import type { Anchors, ExtraLayer, HeadGeo, Rc } from './rc';
import { TAU, amountScale, clamp01, headPt, headPts, lerp } from './rc';

type Painter = (rc: Rc, e: ChickenExtra, a: Anchors, layer: ExtraLayer, s: number) => void;

/** 어두운 부품은 밤 바탕에 묻힌다: 테두리를 재색으로 긋는다 */
function edgeFor(rc: Rc, fill: string): string {
  return kit.lum(fill) < 0.05 ? rc.tone(P.ash) : rc.col.outline;
}

/** 뒤로 나부끼는 띠 한 가닥 */
function streamer(rc: Rc, x: number, y: number, len: number, width: number, seedOff: number, droop = 0.25): number[] {
  const { pose: p } = rc;
  const moving = p.walk >= 0 || p.anim === 'fly' || p.anim === 'attack' ? 1 : 0.35;
  const line: number[] = [];
  for (let k = 0; k <= 5; k++) {
    const u = k / 5;
    const wave = Math.sin(u * 5.5 - p.t * (6 + moving * 5) + seedOff) * width * (0.5 + moving * 0.6) * u;
    line.push(x - len * u * (0.72 + 0.28 * moving), y + len * droop * u * u * (1.6 - moving) + wave);
  }
  return line;
}

const helmet: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'head') return;
  const { g, w } = rc;
  const h = a.head;
  const fill = rc.tone(e.color ?? '#b58d4f');
  const dark = rc.tone(kit.darken(e.color ?? '#b58d4f', 0.32));
  const k = s * 1.02;
  // 엎어 쓴 바가지: 꼭지가 달린 둥근 그릇
  const dome = headPts(h, [-1.2 * k, -0.02, -1.1 * k, -0.84 * k, -0.5 * k, -1.42 * k, 0.2 * k, -1.5 * k, 0.86 * k, -1.14 * k, 1.2 * k, -0.34, 1.3 * k, -0.1, 0.1, 0.04]);
  const [sx, sy] = headPt(h, -0.05 * k, -1.46 * k);
  const [tx, ty] = headPt(h, -0.2 * k, -1.86 * k);
  const edge = edgeFor(rc, fill);
  kit.group(g, [{ path: kit.limb(sx, sy, 0.1 * h.r, tx, ty, 0.07 * h.r), fill: dark }], w * 0.9, edge);
  const path = kit.blob(dome, 0.5);
  kit.group(g, [{ path, fill, shade: dark, shadeDx: h.r * 0.22, shadeDy: -h.r * 0.26 }], w, edge);
  // 테: 아래 가장자리의 굵은 선과 금 하나
  kit.stroke(g, headPts(h, [-1.16 * k, -0.12, 0, -0.1, 1.24 * k, -0.22]), w * 1.1, w * 0.8, { color: edge, seed: rc.seed + 100, profile: 'even' });
  kit.stroke(g, headPts(h, [0.5 * k, -1.3 * k, 0.36 * k, -0.95 * k, 0.56 * k, -0.7 * k]), w * 0.7, w * 0.2, { color: edge, seed: rc.seed + 101, smooth: false });
};

const bandana: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'head') return;
  const { g, w } = rc;
  const h = a.head;
  const fill = rc.tone(e.color ?? P.paperLit);
  const dark = rc.tone(kit.darken(e.color ?? P.paperLit, 0.25));
  const edge = edgeFor(rc, fill);
  const [kx, ky] = headPt(h, -0.98, -0.34);
  // 매듭 뒤로 두 가닥
  const parts: Part[] = [];
  for (let i = 0; i < 2; i++) {
    const line = streamer(rc, kx, ky + i * 0.01, (0.3 + i * 0.08) * s, 0.035, i * 1.7 + 0.4, 0.15 + i * 0.25);
    parts.push({ path: kit.ribbon(line, 0.062 * s, 0.04 * s, { profile: 'even', seed: rc.seed + 110 + i, wobble: 0.1 }), fill: i ? dark : fill });
  }
  kit.group(g, parts, w * 0.9, edge);
  const band = headPts(h, [-1.04, -0.5, -0.5, -0.86, 0.3, -0.92, 0.98, -0.52, 1.02, -0.16, 0.3, -0.5, -0.5, -0.44, -1.04, -0.14]);
  kit.group(g, [{ path: kit.blob(band, 0.4), fill, shade: dark, shadeDx: 0, shadeDy: -h.r * 0.16 }, { path: kit.circle(kx, ky, 0.2 * h.r), fill }], w * 0.9, edge);
};

const armor: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'body') return;
  const { g, w } = rc;
  const b = a.body;
  const fill = rc.tone(e.color ?? '#7b6748');
  const dark = rc.tone(kit.darken(e.color ?? '#7b6748', 0.3));
  const rivet = rc.tone(P.paperAged);
  const edge = edgeFor(rc, fill);
  // 가슴을 감싸는 판: 몸 타원의 앞 절반보다 조금 크게
  const pts: number[] = [];
  const k = 1.02 + 0.06 * s;
  for (const deg of [96, 62, 30, 0, -32, -64, -98]) {
    const rad = (deg * Math.PI) / 180;
    const lx = Math.cos(rad) * b.rx * k;
    const ly = -Math.sin(rad) * b.ry * k;
    pts.push(b.x + lx * Math.cos(b.rot) - ly * Math.sin(b.rot), b.y + lx * Math.sin(b.rot) + ly * Math.cos(b.rot));
  }
  const inner = kit.place([-b.rx * 0.2, b.ry * 0.82, -b.rx * 0.3, 0, -b.rx * 0.2, -b.ry * 0.82], b.x, b.y, b.rot);
  const path = kit.blob(pts.concat(inner), 0.45);
  kit.group(g, [{ path, fill, shade: dark, shadeDx: 0.04, shadeDy: -0.06 }], w, edge);
  kit.clipped(g, path, () => {
    // 미늘: 가로줄 셋과 엇갈린 세로금, 줄마다 못
    for (let row = -1; row <= 2; row++) {
      const v = row * b.ry * 0.46 - b.ry * 0.2;
      kit.stroke(g, kit.place([-b.rx * 0.4, v, b.rx * 0.3, v + b.ry * 0.05, b.rx * 1.2, v], b.x, b.y, b.rot), w * 0.9, w * 0.7, { color: edge, seed: rc.seed + 120 + row, profile: 'even' });
      for (let c = 0; c < 5; c++) {
        const u = -b.rx * 0.2 + (c + (row & 1 ? 0.5 : 0)) * b.rx * 0.3;
        const tick = kit.place([u, v, u + 0.005, v + b.ry * 0.44], b.x, b.y, b.rot);
        kit.stroke(g, tick, w * 0.6, w * 0.4, { color: edge, smooth: false, seed: rc.seed + c });
        const [px, py] = kit.place([u + b.rx * 0.15, v + b.ry * 0.14], b.x, b.y, b.rot) as [number, number];
        g.fillStyle = rivet;
        g.beginPath();
        g.arc(px, py, Math.max(w * 0.42, 0.011), 0, TAU);
        g.fill();
      }
    }
  });
};

const lidShield: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'front') return;
  const { g, w, pose: p } = rc;
  const fill = rc.tone(e.color ?? '#4b4743');
  const lit = rc.tone(kit.mix(e.color ?? '#4b4743', P.ash, 0.55));
  const dark = rc.tone(kit.darken(e.color ?? '#4b4743', 0.4));
  const edge = rc.tone(P.ink);
  // 앞으로 내민 솥뚜껑: 비스듬히 보여 세로로 긴 타원
  const cx = a.chest.x + 0.07 * s + p.alert * 0.02;
  const cy = a.chest.y - 0.02 - p.alert * 0.07;
  const tilt = 0.16 - p.alert * 0.2 + p.pitch * 0.4;
  const rx = 0.15 * s;
  const ry = 0.3 * s;
  const disc = kit.ellipse(cx, cy, rx, ry, tilt);
  kit.group(g, [{ path: disc, fill, shade: dark, shadeDx: 0.04, shadeDy: -0.05 }], w * 1.1, edge);
  g.save();
  g.lineCap = 'round';
  // 테두리의 밝은 띠와 안쪽 골
  g.strokeStyle = lit;
  g.lineWidth = 0.03 * s;
  g.stroke(kit.ellipse(cx, cy, rx * 0.84, ry * 0.9, tilt));
  g.strokeStyle = dark;
  g.lineWidth = 0.014 * s;
  g.stroke(kit.ellipse(cx + 0.005, cy, rx * 0.5, ry * 0.56, tilt));
  g.restore();
  // 꼭지
  kit.group(g, [{ path: kit.ellipse(cx + 0.035 * s, cy, 0.036 * s, 0.062 * s, tilt), fill: lit }], w * 0.9, edge);
};

const skewer: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'body') return;
  const { g, w, pose: p } = rc;
  const shaft = rc.tone(e.color ?? '#d9b872');
  const edge = rc.tone(P.ink);
  // 날개 밑에 낀 꼬치. 전조에 뒤로 당겼다가 공격에 내지른다
  const shift = p.headX * 1.05;
  const ang = -0.1 + p.pitch * 0.5 - p.alert * 0.05;
  const cx = a.wing.x - 0.06 + Math.cos(ang) * shift;
  const cy = a.wing.y + 0.1 + Math.sin(ang) * shift;
  const back = 0.5 * s;
  const front = 0.82 * s;
  const x0 = cx - Math.cos(ang) * back;
  const y0 = cy - Math.sin(ang) * back;
  const x1 = cx + Math.cos(ang) * front;
  const y1 = cy + Math.sin(ang) * front;
  kit.cased(g, [x0, y0, x1, y1], 0.028, shaft, w * 0.8, edge);
  // 뾰족한 끝
  const nx = -Math.sin(ang) * 0.02;
  const ny = Math.cos(ang) * 0.02;
  kit.group(g, [{ path: kit.poly([x1 - nx, y1 - ny, x1 + Math.cos(ang) * 0.09, y1 + Math.sin(ang) * 0.09, x1 + nx, y1 + ny]), fill: rc.tone(P.paperLit) }], w * 0.8, edge);
  // 뒤쪽에 꿴 토막 셋: 살 · 파 · 살
  const chunks: Part[] = [];
  const fills = [rc.tone(P.glaze), rc.tone('#e6dfc0'), rc.tone(P.batter)];
  for (let i = 0; i < 3; i++) {
    const u = 0.16 + i * 0.2;
    const px = lerp(x0, cx, u);
    const py = lerp(y0, cy, u);
    const half = 0.05 * s;
    const tall = (i === 1 ? 0.045 : 0.062) * s;
    chunks.push({ path: kit.blob(kit.place([-half, -tall, half, -tall * 0.9, half * 1.05, tall, -half * 0.95, tall * 0.95], px, py, ang), 0.3), fill: fills[i]! });
  }
  kit.group(g, chunks, w * 0.9, edge);
};

const gat: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'head') return;
  const { g, w } = rc;
  const h: HeadGeo = { ...a.head, rot: a.head.rot * 0.6 - 0.06 };
  const fill = rc.tone(e.color ?? '#231f1e');
  const lit = rc.tone(kit.mix(e.color ?? '#231f1e', P.ash, 0.38));
  const edge = edgeFor(rc, fill);
  const R = h.r;
  // 갓은 머리보다 훨씬 넓다
  const k = s * 1.3;
  const [bx, by] = headPt(h, 0.04, -0.82);
  const brim = kit.ellipse(bx, by, 2.05 * R * k, 0.3 * R * k, h.rot);
  // 끈과 구슬: 턱 밑으로
  const [c1x, c1y] = headPt(h, 0.5, -0.7);
  const [c2x, c2y] = headPt(h, 0.42, 1.0);
  const [c3x, c3y] = headPt(h, 0.2, 1.3);
  kit.stroke(g, [c1x, c1y, c2x, c2y, c3x, c3y], w * 0.8, w * 0.6, { color: edge, seed: rc.seed + 130, profile: 'even' });
  g.fillStyle = rc.tone(P.ochre);
  for (const [px, py] of [[c2x, c2y], [c3x, c3y]] as const) {
    g.beginPath();
    g.arc(px, py, 0.09 * R, 0, TAU);
    g.fill();
  }
  // 대우(모자집): 위가 조금 좁은 통
  const crown = headPts(h, [-0.62 * k, -0.8, -0.5 * k, -0.84 - 1.05 * k, 0.04, -0.84 - 1.1 * k, 0.56 * k, -0.84 - 1.05 * k, 0.7 * k, -0.8, 0.04, -0.7]);
  kit.group(g, [{ path: brim, fill }], w * 0.8, edge);
  // 양태(챙)는 성글게 짠 말총: 가는 빗금으로 비쳐 보이게
  kit.hatch(g, brim, [bx - 2.1 * R * k, by - 0.4 * R * k, bx + 2.1 * R * k, by + 0.4 * R * k], { color: lit, gap: 0.1 * R, width: 0.03 * R, angle: h.rot + 1.2, seed: rc.seed + 131 });
  kit.group(g, [{ path: kit.blob(crown, 0.12), fill, shade: lit, shadeDx: R * 0.16, shadeDy: R * 0.04 }], w * 0.8, edge);
};

const satgat: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'head') return;
  const { g, w } = rc;
  const h: HeadGeo = { ...a.head, rot: a.head.rot * 0.6 + 0.1 };
  const fill = rc.tone(e.color ?? '#cfa962');
  const dark = rc.tone(kit.darken(e.color ?? '#cfa962', 0.3));
  const edge = edgeFor(rc, fill);
  // 눈 위까지 내려오는 넓은 고깔
  const cone = headPts(h, [-0.1, -0.62 - 1.36 * s, 1.82 * s, -0.36, 1.2 * s, -0.16, 0, -0.1, -1.3 * s, -0.2, -1.86 * s, -0.42]);
  const path = kit.blob(cone, 0.22);
  kit.group(g, [{ path, fill, shade: dark, shadeDx: -h.r * 0.5, shadeDy: -h.r * 0.1 }], w, edge);
  kit.clipped(g, path, () => {
    // 대오리 결: 꼭지에서 퍼지는 금
    const [ax, ay] = headPt(h, -0.1, -0.62 - 1.36 * s);
    for (let i = 0; i < 7; i++) {
      const [ex, ey] = headPt(h, -1.7 * s + i * 0.58 * s, -0.12);
      kit.stroke(g, [ax, ay, ex, ey], w * 0.75, w * 0.35, { color: edge, smooth: false, seed: rc.seed + 140 + i });
    }
  });
};

const bomb: Painter = (rc, e, a, layer, s) => {
  const { g, w, pose: p } = rc;
  const rope = rc.tone(P.ochre);
  if (layer === 'body') {
    // 멜빵
    const b = a.body;
    kit.cased(g, [a.back.x + 0.02, a.back.y + 0.02, b.x + b.rx * 0.2, b.y + b.ry * 0.1, b.x + b.rx * 0.34, b.y + b.ry * 0.86], 0.026, rope, w * 0.7, rc.tone(P.ink), true);
    return;
  }
  if (layer !== 'back') return;
  const fill = rc.tone(e.color ?? '#2c2826');
  const lit = rc.tone(kit.mix(e.color ?? '#2c2826', P.ash, 0.5));
  const edge = edgeFor(rc, fill);
  const cx = a.back.x + Math.cos(a.back.ang) * 0.13 * s;
  const cy = a.back.y + Math.sin(a.back.ang) * 0.13 * s;
  // 폭탄알: 검은 알에 심지
  const path = kit.egg(cx, cy, 0.3 * s, 0.37 * s, 0.6, a.back.ang + Math.PI / 2);
  const fx = cx + Math.cos(a.back.ang) * 0.19 * s;
  const fy = cy + Math.sin(a.back.ang) * 0.19 * s;
  const tx = fx - 0.05 * s;
  const ty = fy - 0.1 * s;
  kit.stroke(g, [fx, fy, fx - 0.005, fy - 0.06 * s, tx, ty], w * 1.2, w * 0.9, { color: rope, seed: rc.seed + 150, profile: 'even' });
  kit.group(g, [{ path, fill }], w, edge);
  kit.stroke(g, [cx - 0.08 * s, cy - 0.11 * s, cx - 0.11 * s, cy - 0.02 * s, cx - 0.09 * s, cy + 0.06 * s], w * 1.1, w * 0.4, { color: lit, seed: rc.seed + 151 });
  // 심지 불똥: 깜박인다
  const lit2 = Math.floor(p.t * 14) % 3;
  const spark = rc.tone(lit2 === 0 ? P.dawnHot : P.dawn);
  const rr = (0.05 + 0.02 * lit2) * s;
  const star: number[] = [];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * TAU + p.t * 9;
    const rad = i % 2 ? rr * 0.42 : rr;
    star.push(tx + Math.cos(ang) * rad, ty + Math.sin(ang) * rad);
  }
  kit.group(g, [{ path: kit.poly(star), fill: spark }], w * 0.6, rc.tone(P.cinnabar));
};

const scarf: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'body') return;
  const { g, w } = rc;
  const fill = rc.tone(e.color ?? P.cinnabar);
  const dark = rc.tone(kit.darken(e.color ?? P.cinnabar, 0.3));
  const edge = edgeFor(rc, fill);
  const n = a.neck;
  const px = Math.cos(n.ang + Math.PI / 2);
  const py = Math.sin(n.ang + Math.PI / 2);
  const half = n.w * 1.18;
  // 목 뒤에서 흘러내린 자락
  const kx = n.x - px * half * 0.9;
  const ky = n.y - py * half * 0.9;
  const line = streamer(rc, kx, ky, 0.36 * s, 0.04, 2.1, 0.5);
  kit.group(g, [{ path: kit.ribbon(line, 0.09 * s, 0.07 * s, { profile: 'even', seed: rc.seed + 160, wobble: 0.1 }), fill: dark }], w * 0.9, edge);
  // 목에 두른 부분
  const thick = 0.085 * s;
  const ax = Math.cos(n.ang) * thick;
  const ay = Math.sin(n.ang) * thick;
  const wrap = [n.x - px * half - ax, n.y - py * half - ay, n.x - ax * 1.3, n.y - ay * 1.3, n.x + px * half - ax, n.y + py * half - ay, n.x + px * half + ax, n.y + py * half + ay, n.x + ax * 0.7, n.y + ay * 0.7, n.x - px * half + ax, n.y - py * half + ay];
  kit.group(g, [{ path: kit.blob(wrap, 0.4), fill, shade: dark, shadeDx: 0.02, shadeDy: -0.03 }], w * 0.9, edge);
};

const halo: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'back' && layer !== 'head') return;
  const { g, w, pose: p } = rc;
  const color = rc.tone(e.color ?? P.dawn);
  const rim = rc.tone(P.cinnabar);
  const cx = a.top.x - 0.01;
  const cy = a.top.y - 0.17 * s + Math.sin(p.t * 2.3) * 0.012;
  const rx = 0.2 * s;
  const ry = 0.06 * s;
  g.save();
  g.lineCap = 'round';
  // 뒤쪽 반은 머리 뒤에, 앞쪽 반은 머리 앞에
  const from = layer === 'back' ? Math.PI : 0;
  if (layer === 'back') {
    g.fillStyle = kit.alpha(color, 0.16);
    g.beginPath();
    g.ellipse(cx, cy, rx * 1.5, ry * 2.6, 0, 0, TAU);
    g.fill();
  }
  g.strokeStyle = rim;
  g.lineWidth = 0.04 * s + w * 1.2;
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, -0.06, from, from + Math.PI);
  g.stroke();
  g.strokeStyle = color;
  g.lineWidth = 0.04 * s;
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, -0.06, from - 0.05, from + Math.PI + 0.05);
  g.stroke();
  g.restore();
};

const crack: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'body') return;
  const { g, w, col } = rc;
  const line = e.color ? rc.tone(e.color) : col.dark ? col.outline : rc.tone(P.ink);
  const isEgg = rc.r.body === 'egg';
  const b = a.body;
  const top = isEgg ? a.top : { x: b.x - b.rx * 0.1, y: b.y - b.ry * 0.96 };
  const len = (isEgg ? 0.42 : 0.3) * s;
  const rnd = kit.rng(rc.seed + 170);
  // 꼭대기에서 번개처럼 내려오는 금
  const main: number[] = [top.x + 0.04, top.y + 0.02];
  let x = top.x + 0.04;
  let y = top.y + 0.02;
  const steps = 5;
  for (let i = 0; i < steps; i++) {
    x += (i % 2 ? -1 : 1) * (0.05 + 0.05 * rnd()) * s;
    y += (len / steps) * (0.8 + 0.4 * rnd());
    main.push(x, y);
  }
  kit.stroke(g, main, w * 1.5, w * 0.35, { color: line, smooth: false, seed: rc.seed + 171, wobble: 0.2 });
  // 곁가지 둘
  for (const idx of [1, 3]) {
    const bx = main[idx * 2]!;
    const by = main[idx * 2 + 1]!;
    const dir = idx === 1 ? 1 : -1;
    kit.stroke(g, [bx, by, bx + dir * 0.07 * s, by + 0.03 * s, bx + dir * 0.1 * s, by + 0.08 * s], w * 1.0, w * 0.25, { color: line, smooth: false, seed: rc.seed + 172 + idx });
  }
  // 떨어져 나간 조각 자리
  g.fillStyle = line;
  g.fill(kit.poly([top.x - 0.03 * s, top.y + 0.005, top.x + 0.04, top.y + 0.02, top.x + 0.1 * s, top.y + 0.045 * s, top.x + 0.045 * s, top.y + 0.085 * s]));
};

const sack: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'body') return;
  const { g, w, pose: p } = rc;
  const fill = rc.tone(e.color ?? '#e0705a');
  const dark = rc.tone(kit.darken(e.color ?? '#e0705a', 0.3));
  const lit = rc.tone(kit.lighten(e.color ?? '#e0705a', 0.45));
  // 부푼 멱: 목과 가슴 사이에 매달린 풍선. 숨 쉴 때마다 커진다
  const breathe = 1 + 0.06 * Math.sin(p.t * 5) + p.puff * 0.5 + p.cry * 0.25;
  const cx = lerp(a.neck.x, a.chest.x, 0.62) + 0.035;
  const cy = lerp(a.neck.y, a.chest.y, 0.55) + 0.01;
  const rad = 0.125 * s * breathe;
  const pts = kit.jitter(kit.ring(cx + rad * 0.3, cy + rad * 0.12, rad * 1.02, rad * 1.1, 9, 0.3), rad * 0.05, rc.seed + 180);
  const path = kit.blob(pts, 0.55);
  kit.group(g, [{ path, fill, shade: dark, shadeDx: 0.03, shadeDy: -0.04 }], w, rc.col.outline);
  g.fillStyle = lit;
  g.beginPath();
  g.ellipse(cx + rad * 0.55, cy - rad * 0.3, rad * 0.26, rad * 0.15, -0.7, 0, TAU);
  g.fill();
  // 핏줄 한 가닥
  kit.stroke(g, [cx - rad * 0.3, cy - rad * 0.2, cx + rad * 0.1, cy + rad * 0.3, cx + rad * 0.5, cy + rad * 0.55], w * 0.7, w * 0.2, { color: dark, seed: rc.seed + 181 });
};

const horn: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'head') return;
  const { g, w } = rc;
  const h = a.head;
  const fill = rc.tone(e.color ?? P.bone);
  const dark = rc.tone(kit.darken(e.color ?? P.bone, 0.3));
  const edge = edgeFor(rc, fill);
  const one = (dx: number, k: number, far: boolean): void => {
    // 이마에서 앞으로 솟아 뒤로 휜다
    const pts = headPts(h, [0.3 + dx, -0.72, 0.52 + dx, -1.3 * k, 0.9 + dx, -1.9 * k, 1.42 + dx, -2.2 * k, 1.05 + dx, -1.5 * k, 0.92 + dx, -0.6]);
    const path = kit.blob(pts, 0.42);
    kit.group(g, [{ path, fill: far ? dark : fill, shade: far ? undefined : dark, shadeDx: h.r * 0.14, shadeDy: h.r * 0.02 }], w * 0.95, edge);
    if (far) return;
    kit.clipped(g, path, () => {
      for (let i = 0; i < 3; i++) {
        const y = -0.98 - i * 0.36;
        kit.stroke(g, headPts(h, [0.3 + dx + i * 0.12, y * k, 1.3 + dx + i * 0.1, (y - 0.16) * k]), w * 0.7, w * 0.5, { color: edge, smooth: false, seed: rc.seed + 190 + i });
      }
    });
  };
  if ((e.amount ?? 0.5) > 0.75) one(-0.5, s * 0.88, true);
  one(0, s, false);
};

const spurs: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'front') return;
  const { g, w } = rc;
  const fill = rc.tone(e.color ?? P.bone);
  const dark = rc.tone(kit.darken(e.color ?? P.bone, 0.32));
  const parts: Part[] = [];
  a.ankles.forEach((k, i) => {
    // 발목 조금 아래, 뒤로 휘어 오른 낫
    const bx = lerp(k.x, k.fx, 0.42);
    const by = lerp(k.y, k.fy, 0.42);
    const len = 0.17 * s;
    parts.unshift({
      path: kit.blob([bx + 0.012, by - 0.026, bx - len * 0.6, by - len * 0.26, bx - len, by - len * 0.78, bx - len * 0.5, by + 0.005, bx + 0.012, by + 0.03], 0.4),
      fill: i === 0 ? fill : dark,
    });
  });
  if (parts.length) kit.group(g, parts, w * 0.9, edgeFor(rc, fill));
};

const talisman: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'head') return;
  const { g, w, pose: p } = rc;
  const h: HeadGeo = { ...a.head, rot: a.head.rot * 0.5 };
  const paper = rc.tone(e.color ?? P.paperAged);
  const paperDark = rc.tone(kit.darken(e.color ?? P.paperAged, 0.22));
  const red = rc.tone(P.cinnabar);
  // 이마에 붙어 얼굴 앞으로 늘어진 종이. 아래 끝이 팔랑거린다
  const flutter = Math.sin(p.t * 7) * 0.1 * (p.walk >= 0 ? 1 : 0.35) - p.headX * 2;
  const wd = 0.42 * s;
  const len = 2.5 * s;
  const x0 = 0.6;
  const y0 = -0.98;
  const strip = headPts(h, [x0 - wd, y0, x0 + wd, y0 - 0.04, x0 + wd + flutter * 0.5, y0 + len * 0.5, x0 + wd + flutter, y0 + len, x0 - wd + flutter, y0 + len + 0.05, x0 - wd + flutter * 0.5, y0 + len * 0.5]);
  const path = kit.poly(strip);
  kit.group(g, [{ path, fill: paper, shade: paperDark, shadeDx: h.r * 0.12, shadeDy: 0 }], w * 0.85, rc.tone(P.ink));
  kit.clipped(g, path, () => {
    // 주사로 휘갈긴 글씨(읽히지 않는다): 세로획 하나에 가로획 셋, 아래에 소용돌이
    const mid = (u: number): [number, number] => headPt(h, x0 + flutter * u * u, y0 + len * u);
    const [ax, ay] = mid(0.1);
    const [bx, by] = mid(0.62);
    kit.stroke(g, [ax, ay, bx, by], w * 0.75, w * 0.5, { color: red, smooth: false, seed: rc.seed + 200 });
    for (let i = 0; i < 3; i++) {
      const [mx, my] = mid(0.18 + i * 0.15);
      const half = wd * h.r * (0.78 - i * 0.14);
      kit.stroke(g, [mx - half, my - 0.01, mx + half, my + 0.012], w * 0.7, w * 0.45, { color: red, smooth: false, seed: rc.seed + 201 + i });
    }
    const [sx, sy] = mid(0.8);
    g.strokeStyle = red;
    g.lineWidth = w * 0.55;
    g.beginPath();
    g.arc(sx, sy, wd * h.r * 0.5, 0.4, 5.2);
    g.stroke();
  });
};

const candle: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'head') return;
  const { g, w, pose: p } = rc;
  const wax = rc.tone(e.color ?? '#efe7d0');
  const waxDark = rc.tone(kit.darken(e.color ?? '#efe7d0', 0.22));
  const x = a.top.x - 0.02;
  const y = a.top.y + 0.035;
  const tall = 0.2 * s;
  const half = 0.042 * s;
  // 머리에 흘러내린 촛농
  const drip = kit.blob([x - half * 2.3, y + 0.02, x - half * 1.2, y - 0.012, x + half * 1.3, y - 0.012, x + half * 2.4, y + 0.03, x + half * 1.7, y + 0.075, x + half * 0.5, y + 0.03, x - half * 0.8, y + 0.055], 0.5);
  const body = kit.poly([x - half, y, x - half * 0.92, y - tall, x + half * 0.92, y - tall, x + half, y]);
  kit.group(g, [{ path: drip, fill: wax }, { path: body, fill: wax, shade: waxDark, shadeDx: half * 0.8, shadeDy: 0 }], w * 0.9, rc.tone(P.ink));
  kit.stroke(g, [x, y - tall, x + 0.004, y - tall - 0.03 * s], w * 0.9, w * 0.6, { color: rc.tone(P.ink), smooth: false });
  // 불꽃: 한 번도 가만있지 않는다
  const sway = Math.sin(p.t * 13) * 0.012 + Math.sin(p.t * 23) * 0.006 - p.headX * 0.3;
  const fh = (0.13 + 0.02 * Math.sin(p.t * 17)) * s;
  const fy = y - tall - 0.025 * s;
  g.fillStyle = kit.alpha(rc.tone(P.dawn), 0.2);
  g.beginPath();
  g.arc(x, fy - fh * 0.4, fh * 0.95, 0, TAU);
  g.fill();
  const flame = (k: number): Path2D => kit.blob([x, fy + 0.012, x + 0.045 * s * k, fy - fh * 0.28 * k, x + sway, fy - fh * k, x - 0.045 * s * k, fy - fh * 0.28 * k], 0.5);
  kit.group(g, [{ path: flame(1), fill: rc.tone(P.persimmon) }], w * 0.7, rc.tone(P.cinnabar));
  g.fillStyle = rc.tone(P.dawnHot);
  g.fill(flame(0.55));
};

const eggBelt: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'body') return;
  const { g, w } = rc;
  const b = a.body;
  const rope = rc.tone(P.ochre);
  const shell = rc.tone(e.color ?? P.henWhite);
  const shellDark = rc.tone(kit.darken(e.color ?? P.henWhite, 0.22));
  // 배 아래로 처진 끈에 알 넷
  const at = (u: number): [number, number] => {
    const lx = lerp(-b.rx * 0.86, b.rx * 0.88, u);
    const ly = b.ry * (0.28 + 0.4 * Math.sin(u * Math.PI));
    return kit.place([lx, ly], b.x, b.y, b.rot) as [number, number];
  };
  const line: number[] = [];
  for (let i = 0; i <= 6; i++) line.push(...at(i / 6));
  kit.cased(g, line, 0.026, rope, w * 0.7, rc.tone(P.ink), true);
  const eggs: Part[] = [];
  for (let i = 0; i < 4; i++) {
    const [px, py] = at(0.14 + i * 0.24);
    eggs.push({ path: kit.egg(px, py + 0.05 * s, 0.092 * s, 0.122 * s, 0.6, (i - 1.5) * 0.14), fill: shell, shade: shellDark, shadeDx: 0.018, shadeDy: -0.02 });
  }
  kit.group(g, eggs, w * 0.9, rc.tone(P.ink));
};

const wingBlade: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'front') return;
  const { g, w, pose: p } = rc;
  const steel = rc.tone(e.color ?? '#d6d3c4');
  const steelDark = rc.tone(kit.mix(e.color ?? '#d6d3c4', P.ashDark, 0.55));
  const base = wingAngle(a.wing, p.wing) + (p.wing >= 0.3 ? 0.15 : 0);
  const reach = (0.42 + 0.2 * clamp01(p.wing)) * s * (a.wing.len / 0.36);
  // 날개 끝에서 부챗살로 벌어진 칼깃 넷
  const parts: Part[] = [];
  const ridges: number[][] = [];
  for (let i = 3; i >= 0; i--) {
    const ang = base - 0.34 + i * (0.2 + 0.1 * clamp01(p.wing)) + 0.1;
    const len = reach * (1.05 - Math.abs(i - 1.2) * 0.12);
    const ox = a.wing.x + Math.cos(base) * a.wing.len * 0.22;
    const oy = a.wing.y + Math.sin(base) * a.wing.len * 0.22;
    const tx = ox + Math.cos(ang) * (len + a.wing.len * 0.5);
    const ty = oy + Math.sin(ang) * (len + a.wing.len * 0.5);
    const half = 0.04 * s;
    const nx = -Math.sin(ang) * half;
    const ny = Math.cos(ang) * half;
    const mx = lerp(ox, tx, 0.3);
    const my = lerp(oy, ty, 0.3);
    parts.push({ path: kit.poly([ox, oy, mx + nx, my + ny, tx, ty, mx - nx * 0.6, my - ny * 0.6]), fill: i % 2 ? steelDark : steel });
    ridges.push([mx, my, tx, ty]);
  }
  kit.group(g, parts, w * 0.9, rc.tone(P.ink));
  ridges.forEach((r, i) => kit.stroke(g, r, w * 0.6, w * 0.2, { color: rc.tone(P.ink), smooth: false, seed: rc.seed + 210 + i }));
};

const secondHead: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'back' || !a.face) return;
  const { g, w, col, pose: p } = rc;
  const h0 = a.head;
  // 어깨에서 하나 더 솟은 목. 딴 데를 본다
  const lag = Math.sin(p.t * 2.1 + 1.3) * 0.02;
  const head: HeadGeo = {
    x: h0.x - h0.r * 1.5 * s - p.headX * 0.45 + lag,
    y: h0.y - h0.r * 0.95 * s - p.headY * 0.4 + lag * 0.6,
    r: h0.r * 0.9 * (0.86 + 0.14 * s),
    rot: h0.rot * 0.4 - 0.32 + Math.sin(p.t * 1.3) * 0.08,
  };
  const bx = a.back.x + a.body.rx * 0.34;
  const by = a.back.y + a.body.ry * 0.5;
  // 따로 깜박이게 눈의 시간을 민다
  const saved = { eye: p.eye, t: p.t };
  if (p.eye === 'open' && (p.t * 0.77 + 0.4) % 2.1 < 0.14) p.eye = 'blink';
  p.t += 0.61;
  combBack(rc, head, 0.95);
  beak(rc, head, true);
  const neckPath = kit.limb(bx, by, a.body.ry * 0.5, head.x - head.r * 0.1, head.y + head.r * 0.2, head.r * 0.74);
  const hp = headPath(rc, head);
  kit.outline(g, [neckPath, hp], w, col.outline);
  g.fillStyle = col.shade;
  g.fill(neckPath);
  g.fillStyle = col.body;
  g.fill(hp);
  kit.shade(g, hp, col.shade, head.r * 0.3, -head.r * 0.34);
  eye(rc, head, undefined, true);
  p.eye = saved.eye;
  p.t = saved.t;
};

const chain: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'front') return;
  const { g, w, pose: p } = rc;
  const iron = rc.tone(e.color ?? P.ash);
  const ironDark = rc.tone(kit.darken(e.color ?? P.ash, 0.4));
  const edge = rc.tone(P.ink);
  const n = a.neck;
  const px = Math.cos(n.ang + Math.PI / 2);
  const py = Math.sin(n.ang + Math.PI / 2);
  const half = n.w * 1.12;
  // 목의 쇠고리
  const band = [n.x - px * half, n.y - py * half, n.x + px * half, n.y + py * half];
  kit.cased(g, band, 0.06 * s, ironDark, w * 0.8, edge);
  kit.cased(g, band, 0.022 * s, iron, 0, edge);
  // 끊어진 사슬: 가슴 앞으로 늘어져 땅에 끌린다
  const sx = n.x + px * half * 0.9;
  const sy = n.y + py * half * 0.9;
  const ground = a.ankles.length ? -0.018 : Math.min(-0.02, sy + 0.42);
  const drop = ground - sy;
  const swing = Math.sin(p.t * 4.2) * 0.03 * (p.walk >= 0 ? 1.6 : 0.5) - p.bodyX * 0.5;
  const links = Math.round(9 * s) + 2;
  const hang = Math.max(2, Math.round(links * 0.55));
  const link = new Path2D();
  const linkFar = new Path2D();
  for (let i = 0; i < links; i++) {
    let lx: number;
    let ly: number;
    let la: number;
    if (i < hang) {
      const u = (i + 0.5) / hang;
      lx = sx + 0.05 * Math.sin(u * Math.PI * 0.5) + swing * u;
      ly = sy + drop * u;
      la = Math.PI / 2 + swing * 2;
    } else {
      const k = i - hang;
      lx = sx + 0.05 + swing - 0.045 - k * 0.062 * s;
      ly = ground - 0.004 + (k % 2 ? -0.008 : 0);
      la = 0.1;
    }
    (i % 2 ? linkFar : link).ellipse(lx, ly, 0.036 * s, 0.021 * s, la, 0, TAU);
  }
  g.save();
  for (const [path, color] of [[linkFar, ironDark], [link, iron]] as const) {
    g.strokeStyle = edge;
    g.lineWidth = 0.02 * s + w * 1.3;
    g.stroke(path);
    g.strokeStyle = color;
    g.lineWidth = 0.02 * s;
    g.stroke(path);
  }
  g.restore();
};

const drum: Painter = (rc, e, a, layer, s) => {
  const { g, w } = rc;
  const rope = rc.tone(P.ochre);
  if (layer === 'body') {
    const b = a.body;
    kit.cased(g, [a.back.x + 0.03, a.back.y + 0.02, b.x + b.rx * 0.28, b.y - b.ry * 0.1, b.x + b.rx * 0.42, b.y + b.ry * 0.8], 0.028, rope, w * 0.7, rc.tone(P.ink), true);
    return;
  }
  if (layer !== 'back') return;
  const fill = rc.tone(e.color ?? '#9a3f26');
  const dark = rc.tone(kit.darken(e.color ?? '#9a3f26', 0.3));
  const skin = rc.tone(P.henCream);
  const edge = rc.tone(P.ink);
  const ang = a.back.ang + Math.PI / 2;
  const cx = a.back.x + Math.cos(a.back.ang) * 0.14 * s;
  const cy = a.back.y + Math.sin(a.back.ang) * 0.14 * s;
  const half = 0.17 * s;
  const tall = 0.15 * s;
  // 북통: 가운데가 부른 통. 양쪽에 가죽
  const barrel = kit.blob(kit.place([-half, -tall * 0.82, 0, -tall * 1.06, half, -tall * 0.82, half * 1.04, 0, half, tall * 0.82, 0, tall * 1.06, -half, tall * 0.82, -half * 1.04, 0], cx, cy, ang), 0.5);
  const faceA = kit.ellipse(cx + Math.cos(ang) * half, cy + Math.sin(ang) * half, 0.05 * s, tall * 0.88, ang);
  const faceB = kit.ellipse(cx - Math.cos(ang) * half, cy - Math.sin(ang) * half, 0.05 * s, tall * 0.88, ang);
  kit.group(g, [{ path: faceB, fill: skin }, { path: barrel, fill, shade: dark, shadeDx: 0.03, shadeDy: -0.04 }, { path: faceA, fill: skin }], w, edge);
  // 못 줄
  g.fillStyle = rc.tone(P.gardenia);
  for (let i = 0; i < 4; i++) {
    const v = (i - 1.5) * tall * 0.5;
    for (const side of [-1, 1]) {
      const [px, py] = kit.place([side * half * 0.74, v], cx, cy, ang) as [number, number];
      g.beginPath();
      g.arc(px, py, 0.014 * s, 0, TAU);
      g.fill();
    }
  }
};

const crownGold: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'head') return;
  const { g, w, pose: p } = rc;
  const h: HeadGeo = { ...a.head, rot: a.head.rot * 0.7 };
  const gold = rc.tone(e.color ?? P.gardenia);
  const goldDark = rc.tone(kit.mix(e.color ?? P.gardenia, P.ochre, 0.75));
  const gem = rc.tone(P.cinnabar);
  const edge = rc.tone(P.ink);
  const parts: Part[] = [];
  // 세움 장식 셋: 가지가 양쪽으로 난 出 자 꼴
  const k = s * 1.3;
  const post = (x: number, tall: number, far: boolean): void => {
    const y0 = -0.8;
    const wd = 0.13;
    const pts = [x - wd, y0, x - wd, y0 - tall * 0.3, x - 0.42 * k, y0 - tall * 0.38, x - 0.42 * k, y0 - tall * 0.58, x - wd, y0 - tall * 0.52, x - wd, y0 - tall * 0.72, x - 0.34 * k, y0 - tall * 0.8, x - 0.3 * k, y0 - tall, x, y0 - tall * 0.9, x + 0.3 * k, y0 - tall, x + 0.34 * k, y0 - tall * 0.8, x + wd, y0 - tall * 0.72, x + wd, y0 - tall * 0.52, x + 0.42 * k, y0 - tall * 0.58, x + 0.42 * k, y0 - tall * 0.38, x + wd, y0 - tall * 0.3, x + wd, y0];
    parts.push({ path: kit.poly(headPts(h, pts)), fill: far ? goldDark : gold });
  };
  post(-0.56, 1.3 * k, true);
  post(0.6, 1.36 * k, true);
  post(0.02, 1.7 * k, false);
  // 테
  const band = headPts(h, [-0.98, -0.62, -0.5, -1.0, 0.3, -1.06, 0.9, -0.7, 0.96, -0.46, 0.3, -0.78, -0.5, -0.72, -1.0, -0.36]);
  parts.push({ path: kit.blob(band, 0.4), fill: gold, shade: goldDark, shadeDx: 0, shadeDy: -h.r * 0.12 });
  kit.group(g, parts, w * 0.9, edge);
  // 붉은 구슬 셋과 달랑거리는 드리개
  g.fillStyle = gem;
  for (const [lx, ly] of [[-0.42, -0.76], [0.2, -0.9], [0.72, -0.72]] as const) {
    const [px, py] = headPt(h, lx, ly);
    g.beginPath();
    g.arc(px, py, 0.09 * h.r, 0, TAU);
    g.fill();
  }
  const swing = Math.sin(p.t * 5) * 0.12 * (p.walk >= 0 ? 1 : 0.3) - p.headX * 1.5;
  for (const lx of [-0.94, 0.9]) {
    const [tx, ty] = headPt(h, lx, -0.46);
    const [bx, by] = headPt(h, lx + swing, 0.2);
    kit.stroke(g, [tx, ty, bx, by], w * 0.7, w * 0.6, { color: edge, smooth: false });
    kit.group(g, [{ path: kit.circle(bx, by, 0.13 * h.r), fill: gold }], w * 0.7, edge);
  }
};

const blindfold: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'head') return;
  const { g, w } = rc;
  const h = a.head;
  const fill = rc.tone(e.color ?? '#2c2623');
  const dark = rc.tone(kit.lum(e.color ?? '#2c2623') < 0.05 ? kit.mix(e.color ?? '#2c2623', P.ash, 0.3) : kit.darken(e.color ?? '#2c2623', 0.3));
  const edge = edgeFor(rc, fill);
  const [kx, ky] = headPt(h, -0.98, -0.12);
  const parts: Part[] = [];
  for (let i = 0; i < 2; i++) {
    const line = streamer(rc, kx, ky, (0.26 + i * 0.07) * s, 0.03, i * 2.1 + 1, 0.3 + i * 0.3);
    parts.push({ path: kit.ribbon(line, 0.06 * s, 0.04 * s, { profile: 'even', seed: rc.seed + 220 + i, wobble: 0.1 }), fill: i ? dark : fill });
  }
  kit.group(g, parts, w * 0.9, edge);
  // 눈을 덮는 띠
  const half = 0.24 * s;
  const band = headPts(h, [-0.99, -0.14 - half, -0.3, -0.25 - half, 0.5, -0.24 - half, 0.96, -0.12 - half * 0.7, 0.99, -0.1 + half * 0.7, 0.5, -0.2 + half, -0.3, -0.2 + half, -0.99, -0.1 + half]);
  // 밝은 머리 위에서는 먹선이 띠를 또렷하게 한다
  const bandEdge = rc.col.dark ? edge : rc.col.outline;
  kit.group(g, [{ path: kit.blob(band, 0.4), fill, shade: dark, shadeDx: 0, shadeDy: -h.r * 0.14 }, { path: kit.circle(kx, ky, 0.19 * h.r), fill }], w * 0.9, bandEdge);
};

const mask: Painter = (rc, e, a, layer, s) => {
  if (layer !== 'head') return;
  const { g, w } = rc;
  const h = a.head;
  const fill = rc.tone(e.color ?? '#e6d2a4');
  const dark = rc.tone(kit.darken(e.color ?? '#e6d2a4', 0.26));
  const ink = rc.tone(P.ink);
  const red = rc.tone(P.cinnabar);
  // 끈
  kit.stroke(g, headPts(h, [-1.02, -0.3, -0.2, -0.42, 0.3, -0.36]), w * 0.9, w * 0.8, { color: rc.col.dark ? rc.col.outline : ink, seed: rc.seed + 230, profile: 'even' });
  // 얼굴 앞 절반을 덮는 탈: 턱이 길다
  const k = s;
  const shape = headPts(h, [0.0, -0.98 * k, 0.6 * k, -1.02 * k, 1.12 * k, -0.5 * k, 1.16 * k, 0.2 * k, 0.86 * k, 0.9 * k, 0.4 * k, 1.16 * k, 0.02, 0.8 * k, -0.2, 0.0, -0.14, -0.6 * k]);
  const path = kit.blob(shape, 0.5);
  kit.group(g, [{ path, fill, shade: dark, shadeDx: h.r * 0.18, shadeDy: -h.r * 0.14 }], w * 0.95, edgeFor(rc, fill));
  // 웃는 초승달 눈, 눈썹, 연지, 입
  kit.stroke(g, headPts(h, [0.14 * k, -0.2 * k, 0.44 * k, -0.42 * k, 0.78 * k, -0.2 * k]), w * 1.3, w * 0.5, { color: ink, seed: rc.seed + 231, profile: 'swell' });
  kit.stroke(g, headPts(h, [0.1 * k, -0.56 * k, 0.48 * k, -0.74 * k, 0.9 * k, -0.52 * k]), w * 0.9, w * 0.3, { color: ink, seed: rc.seed + 232 });
  kit.stroke(g, headPts(h, [0.3 * k, 0.56 * k, 0.56 * k, 0.74 * k, 0.9 * k, 0.5 * k]), w * 1.1, w * 0.4, { color: ink, seed: rc.seed + 233, profile: 'swell' });
  const [cx, cy] = headPt(h, 0.72 * k, 0.16 * k);
  g.fillStyle = red;
  g.beginPath();
  g.arc(cx, cy, 0.13 * h.r * k, 0, TAU);
  g.fill();
};

const PAINTERS: Record<ChickenExtraKind, Painter> = {
  helmet,
  bandana,
  armor,
  lidShield,
  skewer,
  gat,
  satgat,
  bomb,
  scarf,
  halo,
  crack,
  sack,
  horn,
  spurs,
  talisman,
  candle,
  eggBelt,
  wingBlade,
  secondHead,
  chain,
  drum,
  crownGold,
  blindfold,
  mask,
};

/** 장신구 이름 전부(갤러리·검사용) */
export const EXTRA_KINDS = Object.keys(PAINTERS) as ChickenExtraKind[];

export function paintExtras(rc: Rc, layer: ExtraLayer, a: Anchors): void {
  const list = rc.r.extras;
  if (list.length === 0) return;
  for (const e of list) {
    const paint = PAINTERS[e.kind];
    if (paint) paint(rc, e, a, layer, amountScale(e));
  }
}
