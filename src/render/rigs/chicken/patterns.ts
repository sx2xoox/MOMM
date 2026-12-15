/**
 * 깃 무늬. 몸(또는 날개) 꼴 안에만 그린다.
 * box = 무늬가 덮을 네모, rot = 몸의 기울기(무늬가 몸을 따라 돈다).
 */
import type { FeatherPattern } from '../../look';
import { P } from '../../palette';
import { kit } from '../kit';
import type { Box } from '../kit';
import type { Rc } from './rc';
import { TAU } from './rc';

export type PatternArea = 'body' | 'wing';

export function paintPattern(rc: Rc, path: Path2D, box: Box, rot: number, area: PatternArea = 'body'): void {
  const kind: FeatherPattern = rc.r.pattern;
  if (kind === 'solid') return;
  const { g, col, w } = rc;
  const pal = rc.look.palette;
  const seed = rc.seed + (area === 'wing' ? 501 : 500);
  const [x0, y0, x1, y1] = box;
  const bw = x1 - x0;
  const bh = y1 - y0;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const rnd = kit.rng(seed);
  /** 네모 안의 한 점(가운데로 조금 몰린다) */
  const spot = (): [number, number] => [x0 + bw * (0.12 + 0.76 * rnd()), y0 + bh * (0.12 + 0.76 * rnd())];

  switch (kind) {
    case 'barred':
      kit.bars(g, path, box, { color: col.mark, gap: 0.088, width: 0.05, angle: rot + (area === 'wing' ? 1.2 : 0.2), bend: 0.16, seed });
      return;

    case 'speckled':
      kit.speckles(g, path, box, { color: col.mark, gap: 0.07, width: 0.02, density: 0.62, seed });
      return;

    case 'laced':
      kit.lacing(g, path, box, { color: col.mark, gap: 0.105, width: Math.max(w * 0.55, 0.016), seed });
      return;

    case 'patchy': {
      // 털이 빠져 살이 드러난 자리
      if (area === 'wing') return;
      const skin = rc.tone(pal.mark ?? '#d9a590');
      const skinDark = rc.tone(kit.darken(pal.mark ?? '#d9a590', 0.35));
      kit.clipped(g, path, () => {
        for (let i = 0; i < 3; i++) {
          const [px, py] = i === 0 ? [x0 + bw * 0.3, y0 + bh * 0.62] : i === 1 ? [x0 + bw * 0.66, y0 + bh * 0.3] : spot();
          const rad = bh * (0.2 - i * 0.035);
          const pts = kit.jitter(kit.ring(px, py, rad * 1.25, rad, 8, rnd() * 3), rad * 0.24, seed + i);
          g.fillStyle = skin;
          g.fill(kit.blob(pts, 0.5));
          // 가장자리에 남은 솜털 몇 가닥
          for (let k = 0; k < 4; k++) {
            const a = rnd() * TAU;
            const ex = px + Math.cos(a) * rad * 1.1;
            const ey = py + Math.sin(a) * rad * 0.9;
            kit.stroke(g, [ex, ey, ex + Math.cos(a) * rad * 0.5, ey + Math.sin(a) * rad * 0.5], w * 0.7, w * 0.2, {
              color: col.outline,
              smooth: false,
              seed: seed + i * 7 + k,
            });
          }
          g.fillStyle = skinDark;
          for (let k = 0; k < 3; k++) {
            g.beginPath();
            g.arc(px + (rnd() - 0.5) * rad, py + (rnd() - 0.5) * rad * 0.8, w * 0.32, 0, TAU);
            g.fill();
          }
        }
      });
      return;
    }

    case 'naked': {
      // 뽑힌 살: 닭살 점과 주름, 남은 깃 몇 가닥
      const pore = rc.tone(kit.darken(pal.body, 0.3));
      kit.speckles(g, path, box, { color: pore, gap: 0.075, width: 0.011, density: 0.55, seed });
      if (area === 'wing') return;
      kit.clipped(g, path, () => {
        for (let i = 0; i < 2; i++) {
          const [px, py] = [x0 + bw * (0.3 + 0.3 * i), y0 + bh * (0.72 - 0.1 * i)];
          kit.stroke(g, [px - bw * 0.1, py, px, py + bh * 0.05, px + bw * 0.1, py], w * 0.8, w * 0.2, { color: pore, seed: seed + i, profile: 'swell' });
        }
      });
      for (let i = 0; i < 3; i++) {
        // 꼿꼿이 남은 깃 뿌리 — 몸 밖으로 삐져나오게 clip 없이 그린다
        const a = rot - 2.2 + i * 0.5;
        const px = cx + Math.cos(a) * bw * 0.36;
        const py = cy + Math.sin(a) * bh * 0.36;
        kit.stroke(g, [px, py, px + Math.cos(a) * 0.09, py + Math.sin(a) * 0.09], w * 0.9, w * 0.25, { color: col.outline, smooth: false, seed: seed + 20 + i });
      }
      return;
    }

    case 'charred': {
      // 그을음이 아래·뒤에서 번져 올라오고, 그 안에서 불씨가 남아 탄다
      const soot = rc.tone(pal.mark ?? '#2b2420');
      const ember = rc.tone(P.persimmon);
      const hot = rc.tone(P.dawn);
      kit.clipped(g, path, () => {
        const edge: number[] = [];
        const n = 9;
        for (let i = 0; i <= n; i++) {
          const u = i / n;
          const lift = 0.5 + 0.2 * Math.sin(u * 7 + seed) + (kit.hash2(i, seed) - 0.5) * 0.24;
          edge.push(x0 - 0.05 + (bw + 0.1) * u, y0 + bh * (0.25 + lift * 0.5 + (area === 'wing' ? 0.1 : u * 0.22)));
        }
        edge.push(x1 + 0.1, y1 + 0.1, x0 - 0.1, y1 + 0.1);
        g.fillStyle = soot;
        g.fill(kit.blob(edge, 0.45));
        // 그을음 위쪽으로 튄 얼룩
        for (let i = 0; i < 4; i++) {
          const [px, py] = spot();
          g.beginPath();
          g.ellipse(px, py - bh * 0.1, bh * 0.05, bh * 0.035, rnd() * 3, 0, TAU);
          g.fill();
        }
        for (let i = 0; i < 6; i++) {
          const px = x0 + bw * (0.1 + 0.8 * rnd());
          const py = y0 + bh * (0.66 + 0.3 * rnd());
          g.fillStyle = i % 3 === 0 ? hot : ember;
          g.beginPath();
          g.arc(px, py, bh * (0.022 + 0.02 * rnd()), 0, TAU);
          g.fill();
        }
      });
      return;
    }

    case 'batter': {
      // 튀김옷: 울퉁불퉁한 껍질의 밝은 돌기와 어두운 골
      const crumbLit = rc.tone(kit.lighten(pal.body, 0.34));
      const crumbDark = rc.tone(pal.mark ?? kit.darken(pal.body, 0.34));
      kit.clipped(g, path, () => {
        const cell = area === 'wing' ? 0.085 : 0.1;
        let k = 0;
        for (let y = y0; y <= y1 + cell; y += cell * 0.86) {
          for (let x = x0 + ((k & 1) ? cell * 0.5 : 0); x <= x1 + cell; x += cell, k++) {
            const px = x + (kit.hash2(k, seed) - 0.5) * cell * 0.7;
            const py = y + (kit.hash2(k, seed + 1) - 0.5) * cell * 0.7;
            const rr = cell * (0.3 + 0.22 * kit.hash2(k, seed + 2));
            const a = kit.hash2(k, seed + 3) * TAU;
            // 골: 돌기 아래쪽의 반달
            g.strokeStyle = crumbDark;
            g.lineWidth = Math.max(w * 0.6, 0.012);
            g.lineCap = 'round';
            g.beginPath();
            g.arc(px, py, rr, 0.15 * Math.PI + a * 0.08, 0.85 * Math.PI + a * 0.08);
            g.stroke();
            if (kit.hash2(k, seed + 4) < 0.45) {
              g.fillStyle = crumbLit;
              g.beginPath();
              g.ellipse(px - rr * 0.15, py - rr * 0.35, rr * 0.5, rr * 0.3, a, 0, TAU);
              g.fill();
            }
          }
          k++;
        }
      });
      return;
    }

    case 'glaze': {
      // 양념: 위에서부터 덮여 흘러내린다. 깨가 붙었다
      const sauce = rc.tone(pal.mark ?? P.glaze);
      const sauceLit = rc.tone(kit.mix(pal.mark ?? P.glaze, P.persimmon, 0.55));
      const sesame = rc.tone(P.henCream);
      kit.clipped(g, path, () => {
        const edge: number[] = [x0 - 0.1, y0 - 0.1, x1 + 0.1, y0 - 0.1];
        const n = area === 'wing' ? 4 : 7;
        for (let i = n; i >= 0; i--) {
          const u = i / n;
          // 번갈아 길게 흘러내린 방울
          const dripLen = (i % 2 ? 0.2 : 0.02) + 0.14 * kit.hash2(i, seed);
          edge.push(x0 - 0.04 + (bw + 0.08) * u, y0 + bh * (0.52 + dripLen));
        }
        g.fillStyle = sauce;
        g.fill(kit.blob(edge, 0.5));
        // 윤기: 평평한 밝은 면 하나
        g.fillStyle = sauceLit;
        g.beginPath();
        g.ellipse(cx + bw * 0.08, y0 + bh * 0.2, bw * 0.22, bh * 0.07, rot - 0.25, 0, TAU);
        g.fill();
        g.fillStyle = sesame;
        for (let i = 0; i < (area === 'wing' ? 4 : 9); i++) {
          const px = x0 + bw * (0.1 + 0.8 * rnd());
          const py = y0 + bh * (0.08 + 0.42 * rnd());
          g.beginPath();
          g.ellipse(px, py, 0.02, 0.01, rnd() * 3, 0, TAU);
          g.fill();
        }
      });
      return;
    }

    case 'frost': {
      // 서리: 등과 꽁지 쪽에서 허옇게 내려앉고, 결정이 박혔다
      const rime = rc.tone(pal.mark ?? kit.mix(P.ice, P.white, 0.45));
      const rimeDark = rc.tone(kit.mix(pal.mark ?? P.ice, P.ash, 0.5));
      kit.clipped(g, path, () => {
        const edge: number[] = [x0 - 0.1, y0 - 0.1, x1 + 0.1, y0 - 0.1];
        const n = 8;
        for (let i = n; i >= 0; i--) {
          const u = i / n;
          const jag = i % 2 ? 0.16 : 0.02;
          edge.push(x0 - 0.04 + (bw + 0.08) * u, y0 + bh * (0.2 + jag + 0.1 * kit.hash2(i, seed) + (1 - u) * 0.14));
        }
        g.fillStyle = rime;
        g.fill(kit.poly(edge));
        // 결정: 여섯 갈래 별
        for (let i = 0; i < (area === 'wing' ? 2 : 4); i++) {
          const [px, py] = spot();
          const rr = bh * (0.07 + 0.04 * rnd());
          const a0 = rnd() * 1;
          for (let k = 0; k < 3; k++) {
            const a = a0 + (k * Math.PI) / 3;
            kit.stroke(g, [px - Math.cos(a) * rr, py - Math.sin(a) * rr, px + Math.cos(a) * rr, py + Math.sin(a) * rr], w * 0.65, w * 0.65, {
              color: py < y0 + bh * 0.4 ? rimeDark : rime,
              smooth: false,
              profile: 'swell',
              seed: seed + i * 3 + k,
            });
          }
        }
      });
      return;
    }

    case 'bone': {
      // 몸에 비쳐 보이는 뼈: 등뼈 한 줄과 갈비 넷
      if (area === 'wing') return;
      const bone = rc.tone(pal.mark ?? (col.dark ? P.bone : kit.darken(pal.body, 0.55)));
      kit.clipped(g, path, () => {
        const spine = kit.place([-bw * 0.42, -bh * 0.12, 0, -bh * 0.2, bw * 0.4, -bh * 0.1], cx, cy, rot);
        kit.stroke(g, spine, w * 1.5, w * 1.0, { color: bone, seed, profile: 'even' });
        for (let i = 0; i < 4; i++) {
          const u = -0.26 + i * 0.17;
          const rib = kit.place([bw * u, -bh * 0.17, bw * (u - 0.05), bh * 0.08, bw * (u + 0.04), bh * 0.3], cx, cy, rot);
          kit.stroke(g, rib, w * 1.3, w * 0.5, { color: bone, seed: seed + i + 1 });
        }
      });
      return;
    }
  }
}
