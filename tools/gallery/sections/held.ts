/** 연장 24. 네 배로 키운 모습: 쉬는 모습과 쏘는 모습이 번갈아 나온다. 모으는 연장은 시위를 당긴다. */
import { P } from '@/render/palette';
import { heldRigs } from '@/render/rigs/index';
import { kit } from '@/render/rigs/kit';
import { TOOLS, pulse } from '../guests';
import { cap, makeStage, wipe } from '../lib';
import type { GallerySection } from '../lib';

const ZOOM = 4;
const COLS = 6;
const CELL_W = 212;
const CELL_H = 150;
const STRIP = 70;

export const section: GallerySection = {
  id: 'held',
  title: '연장',
  hint: '원점(십자)이 손, 오른쪽이 조준 방향. 세로 눈금은 총구(muzzle). 맨 아래 두 줄은 실제 크기.',
  order: 80,
  mount(host, env) {
    const rows = Math.ceil(TOOLS.length / COLS);
    const w = COLS * CELL_W;
    const gridH = rows * CELL_H;
    const h = gridH + STRIP * 2;
    const s = makeStage(host, w, h, env.dpr);
    TOOLS.forEach((tool, i) => {
      const rig = heldRigs[tool.id];
      cap(s, `${tool.name} · ${tool.id}${rig ? ` · ${rig.muzzle}` : ' · 없음'}`, (i % COLS) * CELL_W + CELL_W / 2, Math.floor(i / COLS) * CELL_H + CELL_H - 18, 'center');
    });
    cap(s, '실제 크기', 10, gridH + 6, 'head');
    cap(s, '실제 크기 · 종이 위', 10, gridH + STRIP + 6, 'ink');

    return (t) => {
      const { g } = s;
      wipe(s, [0, gridH + STRIP, w, STRIP]);
      TOOLS.forEach((tool, i) => {
        const rig = heldRigs[tool.id];
        if (!rig) return;
        const x = (i % COLS) * CELL_W + 62;
        const y = Math.floor(i / COLS) * CELL_H + CELL_H / 2 - 6;
        const recoil = pulse(t + i * 0.21, 1.6, 0.14);
        const charge = tool.charge ? Math.min(1, ((t + i * 0.21) % 1.6) / 1.2) : 0;
        // 손과 총구 표시
        g.strokeStyle = 'rgba(233,223,200,0.28)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x - 6, y);
        g.lineTo(x + 6, y);
        g.moveTo(x, y - 6);
        g.lineTo(x, y + 6);
        g.moveTo(x + rig.muzzle * ZOOM, y - 14);
        g.lineTo(x + rig.muzzle * ZOOM, y + 14);
        g.stroke();
        g.save();
        g.translate(x, y);
        g.scale(ZOOM, ZOOM);
        rig.draw(g, kit, t, recoil, charge);
        g.restore();
      });
      for (let k = 0; k < 2; k++) {
        TOOLS.forEach((tool, i) => {
          const rig = heldRigs[tool.id];
          if (!rig) return;
          g.save();
          g.translate(24 + i * 52, gridH + STRIP * k + STRIP / 2 + 6);
          rig.draw(g, kit, t, pulse(t + i * 0.21, 1.6, 0.14), 0);
          g.restore();
        });
      }
      g.fillStyle = P.night;
    };
  },
};
