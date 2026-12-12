/** 소품 19. 씨앗 셋씩. 점선은 부딪히는 발자리, 옅은 타원은 렌더러가 까는 그림자. 아래는 종이 위. */
import { propRigs } from '@/render/rigs/index';
import { kit } from '@/render/rigs/kit';
import type { PropRig } from '@/render/rigs/api';
import { PROPS, lazy } from '../guests';
import { cap, makeStage, wipe } from '../lib';
import type { GallerySection, Stage } from '../lib';

const ZOOM = 1.5;
const W = 1330;
const PAD = 16;

interface Slot {
  id: string;
  x: number;
  feet: number;
  seed: number;
}

/** 렌더러(layers/entities.ts 의 propShadow)와 같은 그림자 */
function propShadow(g: CanvasRenderingContext2D, rig: PropRig, onPaper: boolean): void {
  g.fillStyle = onPaper ? 'rgba(21,17,15,0.14)' : 'rgba(4,4,10,0.34)';
  g.beginPath();
  g.ellipse(0, 0, rig.w * 0.56, rig.w * 0.2, 0, 0, Math.PI * 2);
  g.fill();
}

export const section: GallerySection = {
  id: 'props',
  title: '소품',
  hint: '한 배 반으로 키운 모습. 밝고 결이 있는 것이 부서지는 것이다. 이름 옆 ※ 는 부서짐. 흔들림은 몇 초마다 한 번.',
  order: 90,
  mount(host, env) {
    // 줄을 채워 가며 자리를 잡는다
    const slots: Slot[] = [];
    const labels: { text: string; x: number; y: number }[] = [];
    let x = PAD;
    let rowTop = 8;
    let rowH = 0;
    for (const p of PROPS) {
      const rig = propRigs[p.id];
      if (!rig) continue;
      const cellW = (rig.w * 1.25 + 10) * ZOOM;
      const cellH = (rig.h * 1.1 + rig.w * 0.26 + 30) * ZOOM;
      if (x + cellW * 3 > W - PAD) {
        x = PAD;
        rowTop += rowH + 18;
        rowH = 0;
      }
      rowH = Math.max(rowH, cellH);
      labels.push({ text: `${p.name}${p.breaks ? ' ※' : ''} · ${p.id} · ${rig.w}×${rig.h}`, x: x + cellW * 1.5, y: rowTop });
      for (let k = 0; k < 3; k++) slots.push({ id: p.id, x: x + cellW * (k + 0.5), feet: rowTop, seed: k + 1 });
      x += cellW * 3 + 10;
    }
    // 같은 줄의 발 높이를 맞춘다
    const rows = new Map<number, number>();
    for (const s of slots) {
      const rig = propRigs[s.id]!;
      rows.set(s.feet, Math.max(rows.get(s.feet) ?? 0, (rig.h * 1.1 + 22) * ZOOM));
    }
    for (const s of slots) s.feet = s.feet + rows.get(s.feet)!;
    const gridH = rowTop + rowH + 8;
    const stripH = 150;
    const stage: Stage = makeStage(host, W, gridH + stripH, env.dpr);
    for (const l of labels) cap(stage, l.text, l.x, l.y, 'center');
    cap(stage, '실제 크기 · 종이 위', 10, gridH + 6, 'ink');

    return lazy(stage, (t) => {
      const { g } = stage;
      wipe(stage, [0, gridH, W, stripH]);
      for (const s of slots) {
        const rig = propRigs[s.id]!;
        const def = PROPS.find((p) => p.id === s.id)!;
        const hit = (t + s.seed * 0.9) % 3.2;
        const shake = hit < 0.5 ? 1 - hit / 0.5 : 0;
        g.save();
        g.translate(Math.round(s.x), Math.round(s.feet));
        g.scale(ZOOM, ZOOM);
        propShadow(g, rig, false);
        rig.draw(g, kit, s.seed, shake);
        // 발자리
        g.strokeStyle = 'rgba(127,233,255,0.55)';
        g.lineWidth = 0.8;
        g.setLineDash([2.5, 2.5]);
        g.beginPath();
        if (def.r) g.ellipse(0, 0, def.r, def.r, 0, 0, Math.PI * 2);
        else if (def.rect) g.rect(-def.rect[0] / 2, -def.rect[1] / 2, def.rect[0], def.rect[1]);
        g.stroke();
        g.setLineDash([]);
        g.restore();
      }
      // 종이 위, 실제 크기
      let px = 22;
      PROPS.forEach((p, i) => {
        const rig = propRigs[p.id];
        if (!rig) return;
        px += rig.w * 0.5;
        g.save();
        g.translate(Math.round(px), gridH + stripH - 34);
        propShadow(g, rig, true);
        rig.draw(g, kit, (i % 6) + 1, 0);
        g.restore();
        px += rig.w * 0.5 + 6;
      });
    });
  },
};
