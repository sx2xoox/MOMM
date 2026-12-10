/**
 * 도안표. 도안을 전부 늘어놓고 본다.
 *
 *   /tools/icon-sheet/index.html                 도안 × 변주를 96 · 48 · 24 px 로, 종이와 밤 위에
 *   ?group=fire,frost                            묶음만
 *   ?only=torch,candle                           이름만
 *   ?contact=24  (&bg=paper|aged|night|both)     한 크기로 몰아 보기(한 벌로 보이는지 실눈으로 볼 때)
 *   &v=0                                         몰아 볼 때 첫 변주만
 *   &labels=1                                    몰아 볼 때 이름표
 *   ?tint=%235ad6b4                              전부 이 색으로 물들여 보기
 *   &guides=1                                    칸(±32)과 그림 약속선(반지름 26)을 겹쳐 본다
 *   ?fit=list                                    칸 맞춤이 걸린 도안의 표(넘친 것, 쏠린 것, 작은 것)
 */
import type { IconSpec } from '@/render/look';
import { MOTIFS, MOTIF_ALIASES, icons, motifFit, motifInfo } from '@/render/icons';
import type { Motif } from '@/render/icons';

const GROUPS: Array<[id: string, label: string]> = [
  ['fire', '불'],
  ['frost', '서리'],
  ['shock', '벼락'],
  ['poison', '독'],
  ['shadow', '그림자'],
  ['moon', '달'],
  ['wind', '바람'],
  ['luck', '복'],
  ['tools', '연장'],
  ['games', '놀이(재주)'],
  ['guests', '밤손님'],
  ['chicken', '닭의 것'],
  ['things', '몸과 살림'],
  ['places', '곳과 하늘'],
  ['marks', '표식'],
];

const q = new URLSearchParams(location.search);
const list = (key: string): string[] | null => {
  const v = q.get(key);
  return v ? v.split(',').map((s) => s.trim()).filter(Boolean) : null;
};
const onlyGroups = list('group');
const onlyNames = list('only');
const tint = q.get('tint') ?? undefined;
const contact = Number(q.get('contact') ?? 0);
const bg = q.get('bg') ?? 'both';
const firstOnly = q.get('v') === '0';
const labels = q.get('labels') === '1';
const guides = q.get('guides') === '1';
const fitList = q.get('fit') === 'list';
const dpr = Math.min(2, window.devicePixelRatio || 1);

const all: Motif[] = MOTIFS.map((name) => motifInfo(name)!).filter((m) => {
  if (onlyGroups && !onlyGroups.includes(m.group)) return false;
  if (onlyNames && !onlyNames.includes(m.name)) return false;
  return true;
});

const known = new Set(GROUPS.map((g) => g[0]));
const groups: Array<[string, string]> = [...GROUPS];
for (const m of all) {
  if (!known.has(m.group)) {
    known.add(m.group);
    groups.push([m.group, m.group]);
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function canvas(spec: IconSpec, size: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = Math.round(size * dpr);
  cv.height = Math.round(size * dpr);
  cv.style.width = `${size}px`;
  cv.style.height = `${size}px`;
  cv.title = `${spec.motif} · ${spec.variant ?? 0}`;
  const g = cv.getContext('2d')!;
  g.scale(dpr, dpr);
  icons.draw(g, spec, size / 2, size / 2, size);
  if (guides && size >= 48) {
    // 약속선: 그림은 점선 원 안에, 테두리까지 쳐도 칸 안에
    g.strokeStyle = 'rgba(226, 71, 43, 0.7)';
    g.lineWidth = 1;
    g.setLineDash([3, 3]);
    g.beginPath();
    g.arc(size / 2, size / 2, (size / 64) * 26, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    g.strokeRect(0.5, 0.5, size - 1, size - 1);
  }
  return cv;
}

const spec = (m: Motif, v: number): IconSpec => ({ motif: m.name, variant: v, tint });

// ── 머리띠 ────────────────────────────────────────────────────────
const bar = document.getElementById('bar')!;
bar.append(el('strong', '', '도안표'));
const link = (text: string, params: Record<string, string | null>, on: boolean): HTMLAnchorElement => {
  const a = el('a', on ? 'is-on' : '', text);
  const next = new URLSearchParams(location.search);
  for (const [k, v] of Object.entries(params)) {
    if (v == null) next.delete(k);
    else next.set(k, v);
  }
  const s = next.toString();
  a.href = s ? `?${s}` : location.pathname;
  return a;
};
bar.append(link('전체', { contact: null, bg: null }, !contact));
for (const size of [96, 48, 24]) bar.append(link(`${size}px`, { contact: String(size) }, contact === size));
bar.append(el('span', 'gap'));
bar.append(link('모든 묶음', { group: null }, !onlyGroups));
for (const [id, label] of groups) bar.append(link(label, { group: id }, !!onlyGroups?.includes(id)));
bar.append(el('span', 'count', `도안 ${all.length}개 · 그림 ${all.reduce((n, m) => n + m.n, 0)}장`));

// ── 본문 ──────────────────────────────────────────────────────────
const sheet = document.getElementById('sheet')!;

function fullView(): void {
  for (const [id, label] of groups) {
    const ms = all.filter((m) => m.group === id);
    if (ms.length === 0) continue;
    const h = el('h2', '', label);
    h.append(el('small', '', `${id} · ${ms.length}`));
    sheet.append(h);
    const cells = el('div', 'cells');
    for (const m of ms) {
      const cell = el('section', 'cell');
      const head = el('header');
      head.append(el('b', '', m.name), el('span', '', m.ko), el('i', '', m.n > 1 ? m.vs.map((s, i) => `${i} ${s}`).join(' · ') : ''));
      cell.append(head);
      for (const tone of ['paper', 'night']) {
        const strip = el('div', `strip ${tone}`);
        for (let v = 0; v < m.n; v++) {
          const trio = el('div', 'trio');
          for (const size of [96, 48, 24]) trio.append(canvas(spec(m, v), size));
          strip.append(trio);
        }
        cell.append(strip);
      }
      cells.append(cell);
    }
    sheet.append(cells);
  }
}

function contactView(size: number): void {
  const tones = bg === 'both' ? ['paper', 'night'] : [bg];
  const gap = Math.max(4, Math.round(size / 8));
  for (const tone of tones) {
    const block = el('div', `contact ${tone}`);
    block.style.gap = `${gap}px`;
    block.style.marginBottom = '12px';
    for (const m of all) {
      const n = firstOnly ? 1 : m.n;
      for (let v = 0; v < n; v++) {
        const fig = el('figure');
        fig.append(canvas(spec(m, v), size));
        if (labels) {
          const cap = el('figcaption', '', n > 1 ? `${m.name} ${v}` : m.name);
          cap.style.width = `${Math.max(size, 40)}px`;
          cap.style.textAlign = 'center';
          fig.append(cap);
        }
        block.append(fig);
      }
    }
    sheet.append(block);
  }
}

/** 칸 맞춤이 걸린 도안들: 맞춤 전 범위와 걸린 배율·옮김 */
function fitView(): void {
  const rows: string[] = ['도안 변주      맞춤 전 범위(칸)                     배율   옮김'];
  let n = 0;
  for (const m of all) {
    for (let v = 0; v < m.n; v++) {
      const { box, fit } = motifFit(m.name, v);
      if (!box || !fit) continue;
      n++;
      const f = (x: number): string => x.toFixed(1).padStart(6);
      rows.push(`${`${m.name} ${v}`.padEnd(18)} x${f(box.l)} ..${f(box.r)}  y${f(box.t)} ..${f(box.b)}   ${fit.s.toFixed(2)}  ${f(fit.dx)} ${f(fit.dy)}`);
    }
  }
  rows.push('', `그림 ${all.reduce((k, m) => k + m.n, 0)}장 가운데 ${n}장에 맞춤이 걸린다.`);
  sheet.append(el('pre', 'fit', rows.join('\n')));
}

if (fitList) fitView();
else if (contact > 0) contactView(contact);
else fullView();

// 문서(docs/plan/motifs.md)를 만들 때 읽는다
Object.assign(window, {
  __motifs: all.map((m) => ({ name: m.name, group: m.group, ko: m.ko, vs: m.vs })),
  __aliases: MOTIF_ALIASES,
  __groups: groups,
});
