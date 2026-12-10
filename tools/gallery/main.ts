/**
 * 그림 미리보기. http://localhost:5201/tools/gallery/index.html
 * 장(section)은 sections/ 폴더의 파일이다. 파일을 더하면 알아서 실린다(lib.ts 참고).
 */
import 'pretendard/dist/web/variable/pretendardvariable.css';
import './gallery.css';
import type { Anim } from '@/render/look';
import { ANIMS } from '@/render/rigs/chicken';
import type { GalleryEnv, GallerySection } from './lib';

const modules = import.meta.glob<{ section: GallerySection }>('./sections/*.ts', { eager: true });
const sections = Object.values(modules)
  .map((m) => m.section)
  .filter((s): s is GallerySection => Boolean(s))
  .sort((a, b) => a.order - b.order);

const query = new URLSearchParams(location.search);
const only = (query.get('only') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const frozen = query.has('t') ? Number(query.get('t')) : null;
const speed = query.has('speed') ? Number(query.get('speed')) : 1;
const animParam = query.get('anim');
const env: GalleryEnv = {
  dpr: Math.min(3, window.devicePixelRatio || 1),
  query,
  anim: animParam && (ANIMS as readonly string[]).includes(animParam) ? (animParam as Anim) : null,
};

// ── 머리띠 ────────────────────────────────────────────────────────
const bar = document.getElementById('bar')!;
const title = document.createElement('h1');
title.textContent = '첫닭 그림 미리보기';
bar.appendChild(title);

function link(label: string, id: string | null): void {
  const a = document.createElement('a');
  const q = new URLSearchParams(query);
  if (id) q.set('only', id);
  else q.delete('only');
  a.href = `?${q.toString()}`;
  a.textContent = label;
  if ((id === null && only.length === 0) || (id !== null && only.length === 1 && only[0] === id)) a.setAttribute('aria-current', 'true');
  bar.appendChild(a);
}
link('전부', null);
for (const s of sections) link(s.title, s.id);

const gap = document.createElement('span');
gap.className = 'gap';
bar.appendChild(gap);

let paused = false;
const pause = document.createElement('button');
pause.type = 'button';
pause.textContent = '멈춤';
pause.setAttribute('aria-pressed', 'false');
pause.addEventListener('click', () => {
  paused = !paused;
  pause.setAttribute('aria-pressed', String(paused));
});
if (frozen === null) bar.appendChild(pause);
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && frozen === null) {
    e.preventDefault();
    pause.click();
  }
});

// ── 장 세우기 ─────────────────────────────────────────────────────
const root = document.getElementById('gallery')!;
const painters: ((t: number) => void)[] = [];
for (const s of sections) {
  if (only.length && !only.includes(s.id)) continue;
  const el = document.createElement('section');
  el.className = 'sheet';
  el.id = s.id;
  const h = document.createElement('h2');
  h.textContent = s.title;
  el.appendChild(h);
  if (s.hint) {
    const p = document.createElement('p');
    p.textContent = s.hint;
    el.appendChild(p);
  }
  root.appendChild(el);
  painters.push(s.mount(el, env));
}

let clock = 0;
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!paused) clock += dt * speed;
  const t = frozen ?? clock;
  for (const paint of painters) paint(t);
  // 스크린숏 도구가 "한 번은 그렸다"를 알 수 있게
  document.documentElement.dataset.painted = '1';
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
