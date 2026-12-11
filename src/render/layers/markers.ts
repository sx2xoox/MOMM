/**
 * 머리 위 표식. 어둠 위에 그린다 — 대장닭과 울음닭은 빛 밖에 있어도 한눈에 보여야 한다.
 *
 *  대장 표식   작은 주홍 볏 관. 흰 테를 두르고 까딱인다. 물려받은 횟수만큼 밑에 점이 붙는다.
 *  울음 게이지 차오르는 누런 호. 거의 찼을 때 맥이 뛴다.
 *  체력 눈금   정예와 대장닭만, 한 번 맞은 뒤부터.
 *  상태이상    닭 어깨 위의 작은 표시 (찬 색 — 밤손님이 건 것).
 *  밤손님      쓰러진 동료의 부축 고리, 다른 밤손님의 이름표.
 */
import { clamp01, TAU } from '@/core/math';
import type { Enemy, Player, StatusId } from '@/sim/types';
import type { Camera } from '../camera';
import { LAYER, type RenderLayer } from '../fx/api';
import { P } from '../palette';
import { creatureRigName, Kind, type Shared } from './shared';
import { freeze, makeCanvas, type Sprite } from './util';

type G = CanvasRenderingContext2D;

interface Glyph {
  img: Sprite;
  cx: number;
  cy: number;
}

const STATUS_ORDER: readonly StatusId[] = ['freeze', 'stun', 'burn', 'poison', 'shock', 'curse', 'chill', 'slow'];

/** 대장 표식: 볏 세 봉우리에 받침 한 줄. 원점 = 받침 가운데 아래 */
function drawCrown(g: G): void {
  const path = (): void => {
    g.beginPath();
    g.moveTo(-8.5, 0);
    g.lineTo(-8.5, -4);
    g.quadraticCurveTo(-10.5, -11, -6, -11.5);
    g.quadraticCurveTo(-2.6, -11.8, -2.8, -7);
    g.quadraticCurveTo(-3.2, -15.5, 0.4, -15.5);
    g.quadraticCurveTo(4, -15.5, 3.2, -7);
    g.quadraticCurveTo(3.4, -11.6, 6.6, -11);
    g.quadraticCurveTo(10.6, -10, 8.5, -4);
    g.lineTo(8.5, 0);
    g.closePath();
  };
  g.lineJoin = 'round';
  // 흰 테가 먹 테를 감싼다 — 어두운 바닥에서도 붉은 닭 무리 속에서도 떠 보인다
  path();
  g.strokeStyle = P.white;
  g.lineWidth = 6.4;
  g.stroke();
  g.strokeStyle = P.black;
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = P.vermilion;
  g.fill();
  // 그림자 면
  g.save();
  path();
  g.clip();
  g.fillStyle = P.cinnabar;
  g.fillRect(1.5, -16, 9, 17);
  g.fillStyle = P.black;
  g.fillRect(-9, -3.4, 18, 1.5);
  g.restore();
}

function drawStatus(g: G, id: StatusId): void {
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const ink = (w: number): void => {
    g.strokeStyle = P.black;
    g.lineWidth = w;
    g.stroke();
  };
  switch (id) {
    case 'burn': {
      // 도깨비불: 푸른 불꽃
      g.beginPath();
      g.moveTo(0, -6);
      g.quadraticCurveTo(5, -1, 3.6, 3);
      g.quadraticCurveTo(2, 5.6, 0, 5.6);
      g.quadraticCurveTo(-2, 5.6, -3.6, 3);
      g.quadraticCurveTo(-5, -1, -1.4, -2.4);
      g.quadraticCurveTo(-1.2, -4.4, 0, -6);
      ink(2.4);
      g.fillStyle = P.wisp;
      g.fill();
      g.fillStyle = P.white;
      g.beginPath();
      g.ellipse(0, 2.6, 1.5, 2.1, 0, 0, TAU);
      g.fill();
      break;
    }
    case 'poison': {
      g.beginPath();
      g.arc(-1.6, 1.4, 3.4, 0, TAU);
      g.moveTo(5, -3);
      g.arc(3.2, -3, 1.9, 0, TAU);
      ink(2.2);
      g.fillStyle = P.venom;
      g.fill();
      break;
    }
    case 'chill':
    case 'slow': {
      g.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        g.moveTo(-Math.cos(a) * 5, -Math.sin(a) * 5);
        g.lineTo(Math.cos(a) * 5, Math.sin(a) * 5);
      }
      ink(3.6);
      g.strokeStyle = P.ice;
      g.lineWidth = 1.7;
      g.stroke();
      break;
    }
    case 'freeze': {
      // 얼음 조각
      g.beginPath();
      g.moveTo(0, -6.5);
      g.lineTo(4.4, -1);
      g.lineTo(2.4, 5.6);
      g.lineTo(-2.8, 5.6);
      g.lineTo(-4.6, -1.4);
      g.closePath();
      ink(2.4);
      g.fillStyle = P.ice;
      g.fill();
      g.fillStyle = P.white;
      g.beginPath();
      g.moveTo(0, -6.5);
      g.lineTo(-4.6, -1.4);
      g.lineTo(-1, 0.4);
      g.closePath();
      g.fill();
      break;
    }
    case 'shock': {
      g.beginPath();
      g.moveTo(1.6, -6.5);
      g.lineTo(-3.4, 0.6);
      g.lineTo(-0.2, 0.6);
      g.lineTo(-1.8, 6.5);
      g.lineTo(3.6, -1.2);
      g.lineTo(0.4, -1.2);
      g.closePath();
      ink(2.2);
      g.fillStyle = P.violet;
      g.fill();
      break;
    }
    case 'curse': {
      // 감긴 눈
      g.beginPath();
      g.moveTo(-5.5, 0);
      g.quadraticCurveTo(0, -6, 5.5, 0);
      g.quadraticCurveTo(0, 6, -5.5, 0);
      ink(2.2);
      g.fillStyle = P.shade;
      g.fill();
      g.fillStyle = P.black;
      g.beginPath();
      g.arc(0, 0, 2, 0, TAU);
      g.fill();
      break;
    }
    case 'stun': {
      // 맴도는 별 둘
      for (const [x, y, r] of [
        [-3, -1, 3.2],
        [3.6, 1.6, 2.3],
      ] as const) {
        g.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU - Math.PI / 2;
          const k = i % 2 ? r * 0.42 : r;
          if (i === 0) g.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
          else g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
        }
        g.closePath();
        ink(2);
        g.fillStyle = P.moon;
        g.fill();
      }
      break;
    }
  }
}

/** 내 자리: 머리 위에서 아래를 가리키는 비취 쐐기. 원점 = 뾰족한 끝 */
function drawHere(g: G): void {
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(-9, -13);
  g.quadraticCurveTo(0, -9.6, 9, -13);
  g.closePath();
  g.strokeStyle = P.black;
  g.lineWidth = 4.2;
  g.stroke();
  g.fillStyle = P.celadon;
  g.fill();
  g.strokeStyle = P.white;
  g.globalAlpha = 0.8;
  g.lineWidth = 1.4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-4.8, -10.2);
  g.quadraticCurveTo(0, -8.4, 4.8, -10.2);
  g.stroke();
  g.globalAlpha = 1;
}

export interface MarkerLayer extends RenderLayer {
  reset(): void;
}

export function createMarkerLayer(sh: Shared): MarkerLayer {
  let crown: Glyph | null = null;
  let crownScale = 0;
  const status = new Map<StatusId, Glyph>();
  let here: Glyph | null = null;
  let hereScale = 0;

  function hereGlyph(s: number): Glyph {
    if (here && hereScale === s) return here;
    hereScale = s;
    const img = makeCanvas(26 * s, 21 * s);
    const g = img.getContext('2d')!;
    const cx = Math.round(13 * s);
    const cy = Math.round(17 * s);
    g.setTransform(s, 0, 0, s, cx, cy);
    drawHere(g);
    here = { img: freeze(img), cx, cy };
    return here;
  }

  function crownGlyph(s: number): Glyph {
    if (crown && crownScale === s) return crown;
    const k = s * 1.08;
    const img = makeCanvas(30 * k, 26 * k);
    const g = img.getContext('2d')!;
    const cx = Math.round(15 * k);
    const cy = Math.round(21 * k);
    g.setTransform(k, 0, 0, k, cx, cy);
    drawCrown(g);
    crown = { img: freeze(img), cx, cy };
    crownScale = s;
    status.clear();
    return crown;
  }

  function statusGlyph(id: StatusId, s: number): Glyph {
    let gl = status.get(id);
    if (gl) return gl;
    const img = makeCanvas(18 * s, 18 * s);
    const g = img.getContext('2d')!;
    const c = Math.round(9 * s);
    g.setTransform(s, 0, 0, s, c, c);
    drawStatus(g, id);
    gl = { img: freeze(img), cx: c, cy: c };
    status.set(id, gl);
    return gl;
  }

  function enemyMarks(g: G, e: Enemy, x: number, fy: number, cam: Camera): void {
    if (e.spawnT > 0) return;
    const s = cam.scale;
    const size = e.def.look.size * e.scale;
    const X = cam.dx(x);
    // 머리 위: 몸 높이에 볏과 목을 더한 만큼. 땅에 파고드는 동안(burrow)은 몸이 가라앉는 만큼 함께 내려 둔덕 위에 붙인다
    // (리그의 가라앉기와 같은 시계: 0.34초에 걸쳐 부드럽게)
    const dig = e.anim === 'burrow' ? clamp01(e.animT / 0.34) : 0;
    const sunk = size * 0.87 * dig * dig * (3 - 2 * dig);
    let top = fy - size * 1.36 - 5 + sunk;
    if (e.flying) top -= size * 0.42;
    const t = sh.time;

    // 상태이상: 어깨 옆에 작게, 많아도 둘까지
    let shown = 0;
    for (let i = 0; i < STATUS_ORDER.length && shown < 2; i++) {
      const id = STATUS_ORDER[i]!;
      const st = e.statuses[id];
      if (!st || st.t <= 0) continue;
      if (id === 'stun' && e.anim === 'stun' && e.boss) continue;
      const gl = statusGlyph(id, s);
      const sx = X - Math.round((size * 0.42 + shown * 11) * s) * e.facing;
      const sy = cam.dy(fy - size * 0.95 + sunk * 0.6 + Math.sin(t * 5 + e.id + shown) * 1.2);
      g.drawImage(gl.img, sx - gl.cx, sy - gl.cy);
      shown++;
    }

    if (e.boss) return; // 우두머리의 체력과 울음은 부적(체력바)이 보여 준다

    // 체력 눈금
    if ((e.elite || e.leader) && e.hp < e.maxHp && e.hp > 0) {
      const w = Math.round(Math.min(44, Math.max(20, size * 0.8)) * s);
      const h = Math.max(3, Math.round(3.2 * s));
      const bx = X - (w >> 1);
      const by = cam.dy(top);
      g.fillStyle = P.black;
      g.fillRect(bx - 1, by - 1, w + 2, h + 2);
      g.fillStyle = P.inkSoft;
      g.fillRect(bx, by, w, h);
      g.fillStyle = P.paper;
      g.fillRect(bx, by, Math.max(1, Math.round(w * clamp01(e.hp / e.maxHp))), h);
      top -= 7;
    }

    // 울음 게이지
    if (e.crow > 0.01) {
      const near = e.crow > 0.72;
      const beat = near ? 0.5 + 0.5 * Math.sin(t * (10 + e.crow * 10)) : 0;
      const r = (9.5 + beat * 1.6) * s;
      const cy = cam.dy(top - 9);
      const a0 = Math.PI * 0.8;
      const sweep = Math.PI * 1.4;
      g.lineCap = 'butt';
      g.strokeStyle = P.black;
      g.lineWidth = 5.6 * s;
      g.beginPath();
      g.arc(X, cy, r, a0 - 0.08, a0 + sweep + 0.08);
      g.stroke();
      g.strokeStyle = '#4a3a22';
      g.lineWidth = 3 * s;
      g.beginPath();
      g.arc(X, cy, r, a0, a0 + sweep);
      g.stroke();
      g.strokeStyle = near ? (beat > 0.5 ? P.dawnHot : P.dawn) : P.dawn;
      g.lineWidth = (3 + beat * 1.2) * s;
      g.beginPath();
      g.arc(X, cy, r, a0, a0 + sweep * clamp01(e.crow));
      g.stroke();
      // 가운데의 벌린 부리
      g.fillStyle = near ? P.dawnHot : P.dawn;
      g.beginPath();
      const m = (2.2 + e.crow * 2.2 + beat) * s;
      g.moveTo(X - 3.4 * s, cy);
      g.lineTo(X + 3.6 * s, cy - m);
      g.lineTo(X + 1.2 * s, cy);
      g.lineTo(X + 3.6 * s, cy + m);
      g.closePath();
      g.fill();
      top -= 22;
    }

    // 대장 표식
    if (e.leader) {
      const gl = crownGlyph(s);
      const bob = Math.sin(t * 4.2 + e.id * 1.7) * 2.2;
      const cy = cam.dy(top - 4 + bob);
      g.drawImage(gl.img, X - gl.cx, cy - gl.cy);
      const pips = Math.min(3, e.promotions);
      if (pips > 0) {
        const d = Math.max(2, Math.round(2.6 * s));
        const gap = d + Math.max(1, Math.round(1.6 * s));
        const x0 = X - Math.round(((pips - 1) * gap) / 2) - (d >> 1);
        const y0 = cy + Math.round(2.6 * s);
        for (let i = 0; i < pips; i++) {
          g.fillStyle = P.white;
          g.fillRect(x0 + i * gap - 1, y0 - 1, d + 2, d + 2);
          g.fillStyle = P.vermilion;
          g.fillRect(x0 + i * gap, y0, d, d);
        }
      }
    }
  }

  function playerMarks(g: G, p: Player, x: number, fy: number, cam: Camera): void {
    const s = cam.scale;
    const X = cam.dx(x);
    const h = sh.rigs.creatures[creatureRigName(p.charId)]?.height ?? 30;
    if (p.downed) {
      // 부축 고리: 동료가 곁에 서 있으면 차오른다
      const cy = cam.dy(fy - h * 0.5);
      const r = 17 * s;
      g.lineCap = 'butt';
      g.strokeStyle = P.black;
      g.lineWidth = 5.4 * s;
      g.beginPath();
      g.arc(X, cy, r, 0, TAU);
      g.stroke();
      g.strokeStyle = P.indigoLit;
      g.lineWidth = 3 * s;
      g.stroke();
      if (p.revive > 0) {
        g.strokeStyle = P.celadon;
        g.beginPath();
        g.arc(X, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp01(p.revive));
        g.stroke();
      }
    }
    if (p.local && !p.downed) {
      // 무리 속에서도 내 자리가 한눈에 잡히게: 빛을 받지 않는 비취 쐐기 하나
      const gl = hereGlyph(s);
      const bob = Math.sin(sh.time * 3.4) * 1.8;
      g.drawImage(gl.img, X - gl.cx, cam.dy(fy - h - 10 + bob) - gl.cy);
    }
    if (!p.local && p.name) {
      const y = cam.dy(fy - h - (p.downed ? -6 : 9));
      const px = Math.max(10, Math.round(11.5 * cam.dpr * Math.max(1, cam.zoom * 0.9)));
      g.font = `600 ${px}px ${sh.font}`;
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      g.lineJoin = 'round';
      g.strokeStyle = P.black;
      g.lineWidth = Math.max(3, px * 0.3);
      g.strokeText(p.name, X, y);
      g.fillStyle = p.downed ? P.ash : P.celadon;
      g.fillText(p.name, X, y);
    }
  }

  return {
    order: LAYER.MARKERS,
    space: 'screen',
    draw(g, _world, cam) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      const items = sh.scene.items;
      for (let i = 0; i < items.length; i++) {
        const it = items[i]!;
        if (it.kind === Kind.Enemy) enemyMarks(g, it.ref as Enemy, it.x, it.fy, cam);
      }
      // 밤손님의 표식은 닭의 표식 위에 — 무리에 덮여도 내 자리는 보인다
      for (let i = 0; i < items.length; i++) {
        const it = items[i]!;
        if (it.kind === Kind.Player) playerMarks(g, it.ref as Player, it.x, it.fy, cam);
      }
    },
    reset() {
      crown = null;
      here = null;
      status.clear();
    },
  };
}
