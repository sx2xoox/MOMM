/**
 * 등록된 닭 전부(Enemies 등록소)를 경과 급으로 나눠 실제 생김새로. 아래에 우두머리(덧그림 포함).
 *
 * 몸은 렌더러처럼 구운 장으로, 제 크기(720 화면에서 월드 1 = 1px)로 찍는다. 우두머리는 렌더러와 같은 순서
 * (덧그림 아래 → 몸 → 덧그림 위)와 같은 변환으로 그린다. QA 가 모든 닭을 한눈에 보려고 둔 장이다.
 *
 * 어느 경의 닭인가는 경(BiomeDef)의 spawns · elites 에서 처음 나오는 경으로 정한다. 어느 경에도 없는 닭
 * (불려 오는 것, 알, 사건 전용)은 "경 밖" 묶음에 둔다.
 *
 * 주소 인자:  zoom=2           키워 본다
 *            bg=lit           밤손님 둘레의 빛 위에 둔다(기본은 밤 바탕)
 *            act=3            그 경만 (0 = 경 밖)
 *            phase=1          우두머리의 단계(기본 0)
 */
import '@/content';
import { createSpriteBank } from '@/render/bake';
import type { Anim, ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import type { BossOverlayRig } from '@/render/rigs/api';
import { animFrame, drawChicken, frameTime } from '@/render/rigs/chicken';
import { chickenBounds } from '@/render/rigs/chicken/bounds';
import { bossOverlays } from '@/render/rigs/index';
import { kit } from '@/render/rigs/kit';
import { Biomes, Bosses, Enemies } from '@/sim/registry';
import type { BossDef, EnemyDef, EnemyTier } from '@/sim/types';
import { cap, loopTime, makeStage, shadow, shadowRadius } from '../lib';
import type { GallerySection, Stage } from '../lib';

const TIERS: readonly EnemyTier[] = ['fodder', 'grunt', 'heavy', 'elite'];
const TIER_LABEL: Record<EnemyTier, string> = { fodder: '졸개', grunt: '보통', heavy: '무거운 닭', elite: '정예' };
const ACT_NAME = ['경 밖', '초경', '이경', '삼경', '사경', '오경'];
const LIT = '#222f4e';
const WIDTH = 1240;
const PAD = 10;
const HEAD = 22;

/** 경마다 그 경에서 처음 나오는 닭. 0 = 어느 경에도 없다 */
function actOf(): Map<string, number> {
  const out = new Map<string, number>();
  const biomes = [...Biomes.all()].sort((a, b) => a.act - b.act);
  for (const b of biomes) {
    const ids = [...b.spawns.map((s) => s.enemy), ...b.elites];
    for (const id of ids) if (!out.has(id)) out.set(id, b.act);
  }
  return out;
}

interface Cell {
  x: number;
  /** 발 자리 */
  y: number;
  look: ChickenLook;
  boss: BossDef | null;
  rig: BossOverlayRig | undefined;
}

interface Row {
  label: string;
  members: { name: string; id: string; look: ChickenLook; boss: BossDef | null }[];
}

/** 우두머리의 덧그림(둥지 · 기운 · 햇살)이 몸 둘레로 퍼지는 몫(몸 크기 배). 몸의 네모만으로는 옆 칸과 겹친다 */
const OVERLAY_REACH = 1.15;

/**
 * 칸 너비와 칸 왼쪽에서 발까지의 거리. 몸의 네모(꼬리 · 볏 · 덧붙인 것까지)로 잰다: 긴 꼬리나 정예의 장식이
 * 옆 칸 · 이름 위로 넘어가지 않게. 우두머리는 덧그림이 퍼지는 만큼 발 둘레를 넉넉히 둔다(이름이 읽힐 만큼은 늘 둔다)
 */
function cellSpan(look: ChickenLook, boss: boolean, zoom: number): { w: number; foot: number } {
  const b = chickenBounds(look);
  let left = -b.x0;
  let right = b.x1;
  if (boss) left = right = Math.max(left, right, look.size * OVERLAY_REACH);
  const body = (left + right) * zoom;
  const w = Math.max(96, Math.ceil(body) + 16);
  return { w, foot: Math.round((w - body) / 2 + left * zoom) };
}

/** 줄들을 너비에 맞게 접어 무대 하나에 세운다 */
function mountRows(host: HTMLElement, title: string, rows: Row[], dpr: number, zoom: number, lit: boolean, phase: number): (t: number) => void {
  // 먼저 자리를 잡는다
  const cells: Cell[] = [];
  const caps: [string, number, number, 'head' | 'dim' | 'dim center' | 'center'][] = [];
  let y = HEAD + 6;
  for (const row of rows) {
    if (row.members.length === 0) continue;
    caps.push([`${row.label} · ${row.members.length}`, PAD, y, 'dim']);
    y += 18;
    let x = PAD;
    let line: typeof row.members = [];
    const flush = (): void => {
      const tall = Math.max(...line.map((m) => m.look.size)) * zoom;
      const feet = y + Math.round(tall * 1.15) + 8;
      // 우두머리의 덧그림(둥지·솥 받침·기운)은 발 아래로도 내려온다: 이름을 그만큼 내린다
      const below = line.some((m) => m.boss !== null) ? Math.round(tall * 0.24) : 0;
      let cx = PAD;
      for (const m of line) {
        const { w, foot } = cellSpan(m.look, m.boss !== null, zoom);
        cells.push({ x: cx + foot, y: feet, look: m.look, boss: m.boss, rig: m.boss?.overlay ? bossOverlays[m.boss.overlay] : undefined });
        caps.push([m.name, cx + w / 2, feet + 6 + below, 'center']);
        caps.push([m.id, cx + w / 2, feet + 22 + below, 'dim center']);
        cx += w;
      }
      y = feet + below + 44;
      line = [];
    };
    for (const m of row.members) {
      const { w } = cellSpan(m.look, m.boss !== null, zoom);
      if (x + w > WIDTH - PAD && line.length > 0) {
        flush();
        x = PAD;
      }
      line.push(m);
      x += w;
    }
    if (line.length > 0) flush();
    y += 6;
  }
  const s = makeStage(host, WIDTH, y + 4, dpr);
  cap(s, title, 8, 4, 'head');
  for (const [text, cx, cy, style] of caps) cap(s, text, cx, cy, style);
  const bank = createSpriteBank(dpr * zoom);
  void bank.prewarm(cells.filter((c) => c.boss === null).map((c) => c.look));
  return (t) => paint(s, cells, bank, t, dpr, zoom, lit, phase);
}

function paint(s: Stage, cells: Cell[], bank: ReturnType<typeof createSpriteBank>, t: number, dpr: number, zoom: number, lit: boolean, phase: number): void {
  const { g } = s;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = lit ? LIT : P.night;
  g.fillRect(0, 0, s.canvas.width, s.canvas.height);
  const anim: Anim = (s.el.dataset.anim as Anim | undefined) ?? 'walk';
  cells.forEach((c, i) => {
    const at = loopTime(anim, t + i * 0.37);
    const X = Math.round(c.x * dpr);
    const Y = Math.round(c.y * dpr);
    const k = dpr * zoom;
    g.setTransform(k, 0, 0, k, X, Y);
    if (anim !== 'burrow') shadow(g, 0, 0, shadowRadius(c.look));
    if (c.boss === null) {
      // 렌더러의 흔한 길: 구운 한 장을 정수 자리에 찍는다
      const f = bank.chicken(c.look, anim, at);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(f.img, X - Math.round(f.ax * k), Y - Math.round(f.ay * k));
      return;
    }
    // 우두머리: 덧그림 아래 → 몸 → 덧그림 위 (layers/entities.ts 와 같은 순서)
    const pose = { anim, t: at, facing: 1 as const, flash: 0, charge: 0 };
    g.setTransform(k, 0, 0, k, X, Y);
    c.rig?.under?.(g, c.look, pose, kit, phase);
    g.setTransform(k, 0, 0, k, X, Y);
    drawChicken(g, c.look, { anim, t: frameTime(c.look, anim, animFrame(c.look, anim, at)), facing: 1, flash: 0 });
    g.setTransform(k, 0, 0, k, X, Y);
    c.rig?.over?.(g, c.look, pose, kit, phase);
  });
  g.setTransform(1, 0, 0, 1, 0, 0);
}

export const section: GallerySection = {
  id: 'content-chickens',
  title: '등록된 닭',
  hint: '등록소의 닭 전부를 경 · 급으로, 그 아래 우두머리. ?zoom=2 &bg=lit &act=3 &phase=1 &anim=windup',
  order: 95,
  mount(host, env) {
    const zoom = env.query.has('zoom') ? Math.max(1, Number(env.query.get('zoom'))) : 1;
    const lit = env.query.get('bg') === 'lit';
    const onlyAct = env.query.has('act') ? Number(env.query.get('act')) : null;
    const phase = env.query.has('phase') ? Number(env.query.get('phase')) : 0;
    const acts = actOf();
    const byAct = new Map<number, EnemyDef[]>();
    for (const d of Enemies.all()) {
      const a = acts.get(d.id) ?? 0;
      if (!byAct.has(a)) byAct.set(a, []);
      byAct.get(a)!.push(d);
    }
    const painters: ((t: number) => void)[] = [];
    const order = [1, 2, 3, 4, 5, 0];
    for (const a of order) {
      if (onlyAct !== null && onlyAct !== a) continue;
      const defs = byAct.get(a) ?? [];
      const bosses = Bosses.all().filter((b) => (b.act === a) && !b.id.startsWith('t.'));
      if (defs.length === 0 && bosses.length === 0) continue;
      const place = Biomes.all().find((b) => b.act === a)?.place.ko;
      const rows: Row[] = TIERS.map((tier) => ({
        label: TIER_LABEL[tier],
        members: defs
          .filter((d) => d.tier === tier)
          .sort((x, y) => x.look.size - y.look.size || x.id.localeCompare(y.id))
          .map((d) => ({ name: d.name.ko, id: d.id, look: d.look, boss: null })),
      }));
      rows.push({ label: '우두머리', members: bosses.map((b) => ({ name: b.name.ko, id: b.overlay ? `${b.id} · 덧그림 ${b.overlay}` : b.id, look: b.look, boss: b })) });
      const title = `${ACT_NAME[a] ?? `${a}경`}${place ? ` · ${place}` : ''} · 닭 ${defs.length} · 우두머리 ${bosses.length}`;
      const paintRows = mountRows(host, title, rows, env.dpr, zoom, lit, phase);
      const el = host.lastElementChild as HTMLElement | null;
      if (el && env.anim) el.dataset.anim = env.anim;
      painters.push(paintRows);
    }
    return (t) => {
      for (const p of painters) p(t);
    };
  },
};
