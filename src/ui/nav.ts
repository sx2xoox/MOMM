/**
 * 화살표 키와 패드로 화면 안을 돌아다니는 길잡이.
 * 누를 수 있는 것들의 자리를 보고, 누른 방향에서 가장 가까운 것으로 초점을 옮긴다.
 *
 *  - 키보드 화살표는 여기서 직접 듣는다. 패드의 방향·확인·뒤로(와 키보드의 WASD)는 입력 관리자의
 *    메뉴 신호로 오고, menuEvent() 가 받는다(src/ui/wire.ts 가 잇는다).
 *  - 대화상자처럼 가둬야 하는 곳에는 data-nav-scope="modal" 을 단다.
 *  - 처음 초점이 갈 곳에는 data-nav-default 를 단다.
 *  - 초점이 넘치는 글(두루마리) 위에 있으면 위아래는 먼저 그 글을 민다. 다 밀고 나서야 초점이 옮겨 간다.
 *  - Tab 은 "더 보기" 키라서 브라우저에 맡기지 않는다. 짧게 누르면 detail.ts 가 stepFocus() 로 다음 자리에 간다.
 */
import { signal } from '@preact/signals';
import { uiSound } from './sound';

export type Dir = 'up' | 'down' | 'left' | 'right';
export type MenuEventName = Dir | 'ok' | 'back';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 마지막으로 쓴 조작 방식. 먹 꺾쇠(초점 표시)는 'keys' 일 때만 보인다. */
export const inputMode = signal<'pointer' | 'keys'>('pointer');

/**
 * from 에서 dir 쪽으로 갈 곳을 고른다. boxes 안의 번호를 돌려주고, 없으면 -1.
 *
 * 같은 줄(가로로 갈 때)·같은 열(세로로 갈 때)에 걸쳐 있는 것이 먼저다.
 *  - 가로로 갈 때는 같은 줄에 있는 것이 하나라도 있으면 줄 밖의 것은 보지 않는다.
 *  - 세로로 갈 때는 같은 열의 것이 먼저지만, 줄 밖의 것이 통째로 더 가까이 있으면 그쪽으로 간다
 *    (끝줄이 덜 찬 바둑판에서 그 줄을 건너뛰지 않게).
 * 같은 처지끼리는 가까운 것, 덜 어긋난 것이 이긴다.
 */
export function pickNext(from: Box, boxes: readonly Box[], dir: Dir): number {
  const horizontal = dir === 'left' || dir === 'right';
  const sign = dir === 'right' || dir === 'down' ? 1 : -1;
  const fc = { x: from.x + from.w / 2, y: from.y + from.h / 2 };

  interface Cand {
    i: number;
    /** 진행 방향으로 가까운 가장자리까지 */
    near: number;
    /** 먼 가장자리까지 */
    far: number;
    /** 같은 줄·같은 열에 걸쳐 있는가 */
    beam: boolean;
    score: number;
  }
  const cands: Cand[] = [];

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i]!;
    const bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const ahead = horizontal ? (bc.x - fc.x) * sign : (bc.y - fc.y) * sign;
    if (ahead <= 0.5) continue;

    let near: number;
    if (horizontal) near = sign > 0 ? b.x - (from.x + from.w) : from.x - (b.x + b.w);
    else near = sign > 0 ? b.y - (from.y + from.h) : from.y - (b.y + b.h);
    // 옆으로 어긋난 거리(겹치는 구간이 있으면 0)
    let side: number;
    if (horizontal) side = Math.max(0, Math.max(b.y - (from.y + from.h), from.y - (b.y + b.h)));
    else side = Math.max(0, Math.max(b.x - (from.x + from.w), from.x - (b.x + b.w)));

    // 진행 방향으로는 나와 겹쳐 있고 옆으로만 비껴 선 것(바로 위아래의 이웃)은 그쪽에 있는 것이 아니다.
    // 중심이 조금 더 나가 있다고 그리로 건너뛰지 않는다(색인표에서 오른쪽을 눌렀을 때 등)
    if (near < 0 && side > 0 && ahead < (horizontal ? from.w : from.h) / 2) continue;

    // 진행 방향으로 겹쳐 있는 것은 "더 가까운 줄"이 될 수 없다
    const far = near < 0 ? Infinity : near + (horizontal ? b.w : b.h);
    // 겹쳐 있으면 중심끼리의 거리로 본다
    if (near < 0) near = ahead * 0.5;

    const drift = horizontal ? Math.abs(bc.y - fc.y) : Math.abs(bc.x - fc.x);
    cands.push({ i, near, far, beam: side === 0, score: near + side * 3 + drift * 0.15 });
  }

  const best = (list: readonly Cand[]): Cand | undefined => list.reduce<Cand | undefined>((a, c) => (!a || c.score < a.score ? c : a), undefined);

  const inBeam = best(cands.filter((c) => c.beam));
  if (!inBeam) return best(cands)?.i ?? -1;
  if (horizontal) return inBeam.i;
  const closer = best(cands.filter((c) => !c.beam && c.far <= inBeam.near));
  return (closer ?? inBeam).i;
}

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

function isVisible(el: HTMLElement): boolean {
  if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') return false;
  if (el.closest('[inert]')) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

let appRoot: HTMLElement | null = null;

/** 지금 돌아다닐 수 있는 범위. 열려 있는 대화상자가 있으면 그 안으로 가둔다. */
function scope(): HTMLElement | null {
  if (!appRoot) return null;
  const modals = appRoot.querySelectorAll<HTMLElement>('[data-nav-scope="modal"]');
  return modals.length ? modals[modals.length - 1]! : appRoot;
}

export function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(isVisible);
}

function focusEl(el: HTMLElement): void {
  // focusVisible: 패드로 옮겨도 브라우저가 키보드 초점으로 치게 한다(아는 브라우저만 읽는다)
  el.focus({ preventScroll: true, focusVisible: true } as FocusOptions);
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/** 범위 안의 첫 자리(또는 data-nav-default)에 초점을 둔다 */
export function focusFirst(root?: HTMLElement | null): boolean {
  const s = root ?? scope();
  if (!s) return false;
  const list = focusables(s);
  const el = list.find((e) => e.hasAttribute('data-nav-default')) ?? list[0];
  if (!el) return false;
  focusEl(el);
  return true;
}

/** 한 번에 미는 양: 글 서너 줄 */
const SCROLL_STEP = 0.32;

/**
 * 초점이 넘치는 글 상자(누를 것이 없는 두루마리) 위에 있을 때: 그 방향으로 밀 데가 남았으면 민다.
 * 밀었으면 true — 초점은 그대로 둔다.
 */
function scrollFocused(el: HTMLElement, dir: Dir): boolean {
  if (el instanceof HTMLInputElement || el instanceof HTMLButtonElement) return false;
  const horizontal = dir === 'left' || dir === 'right';
  const sign = dir === 'right' || dir === 'down' ? 1 : -1;
  const size = horizontal ? el.clientWidth : el.clientHeight;
  const full = horizontal ? el.scrollWidth : el.scrollHeight;
  if (full <= size + 1) return false;
  const style = getComputedStyle(el);
  if (!/(auto|scroll)/.test(horizontal ? style.overflowX : style.overflowY)) return false;
  const at = horizontal ? el.scrollLeft : el.scrollTop;
  if (sign > 0 ? at >= full - size - 1 : at <= 0) return false;
  const by = Math.max(40, size * SCROLL_STEP) * sign;
  el.scrollBy(horizontal ? { left: by } : { top: by });
  return true;
}

/** 미는 막대 위에서 좌우: 값을 한 칸 옮긴다(키보드는 브라우저가 하고, 패드는 여기서 한다) */
function nudgeRange(el: HTMLElement, dir: Dir): boolean {
  if (!(el instanceof HTMLInputElement) || el.type !== 'range') return false;
  if (dir !== 'left' && dir !== 'right') return false;
  const before = el.value;
  if (dir === 'right') el.stepUp();
  else el.stepDown();
  if (el.value !== before) {
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  return true;
}

export function moveFocus(dir: Dir): boolean {
  const s = scope();
  if (!s) return false;
  const active = document.activeElement as HTMLElement | null;
  if (!active || active === document.body || !s.contains(active)) return focusFirst(s);
  if (scrollFocused(active, dir)) return true;

  const list = focusables(s).filter((e) => e !== active);
  const toBox = (e: HTMLElement): Box => {
    const r = e.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  };
  const i = pickNext(toBox(active), list.map(toBox), dir);
  if (i < 0) return false;
  focusEl(list[i]!);
  uiSound('focus');
  return true;
}

/**
 * 문서 순서로 다음(1)·앞(-1) 자리에 간다. Tab·Shift+Tab 을 짧게 눌렀을 때.
 * 끝에서는 처음으로 돈다. 대화상자가 열려 있으면 그 안에서만 돈다.
 */
export function stepFocus(delta: 1 | -1): boolean {
  const s = scope();
  if (!s) return false;
  inputMode.value = 'keys';
  const list = focusables(s);
  if (list.length === 0) return false;
  const active = document.activeElement as HTMLElement | null;
  const i = active ? list.indexOf(active) : -1;
  const next = i < 0 ? list[delta > 0 ? 0 : list.length - 1]! : list[(i + delta + list.length) % list.length]!;
  focusEl(next);
  uiSound('focus');
  return true;
}

// ── 뒤로 ─────────────────────────────────────────────────────────────────────

const backStack: Array<() => void> = [];

/** Esc(패드 B)를 눌렀을 때 할 일을 쌓는다. 돌려받은 함수를 부르면 치워진다. */
export function pushBack(fn: () => void): () => void {
  backStack.push(fn);
  return () => {
    const i = backStack.lastIndexOf(fn);
    if (i >= 0) backStack.splice(i, 1);
  };
}

function goBack(): boolean {
  const fn = backStack[backStack.length - 1];
  if (!fn) return false;
  uiSound('back');
  fn();
  return true;
}

// ── 바깥에서 넣는 메뉴 신호 ──────────────────────────────────────────────────

/** 패드의 메뉴 신호(와 키보드의 WASD)를 넣는다. 입력 관리자의 onMenu 에 물린다. 처리했으면 true */
export function menuEvent(e: MenuEventName): boolean {
  inputMode.value = 'keys';
  const el = document.activeElement as HTMLElement | null;
  const here = el && el !== document.body && scope()?.contains(el) ? el : null;
  if (e === 'ok') {
    if (!here) return focusFirst();
    here.click();
    return true;
  }
  if (e === 'back') return goBack();
  if (here && nudgeRange(here, e)) return true;
  return moveFocus(e);
}

const ARROWS: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

/** 글을 치는 칸에서는 좌우 화살표가 글자 사이를 오가야 한다. 미는 막대도 좌우는 값을 바꾼다. */
function keepsArrow(target: EventTarget | null, dir: Dir): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) {
    if (target.type === 'range') return dir === 'left' || dir === 'right';
    if (target.type === 'text' || target.type === 'search') return dir === 'left' || dir === 'right';
  }
  return false;
}

/**
 * 화면 뿌리에 길잡이를 단다. 돌려받은 함수를 부르면 뗀다.
 * 키를 가로채는 다른 것(키 배정 받기 등)은 keydown 을 capture 단계에서 먼저 잡고 stopPropagation 한다.
 */
export function installNav(root: HTMLElement): () => void {
  appRoot = root;

  const onKey = (ev: KeyboardEvent): void => {
    if (ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const dir = ARROWS[ev.key];
    if (dir) {
      if (keepsArrow(ev.target, dir)) return;
      inputMode.value = 'keys';
      ev.preventDefault();
      moveFocus(dir);
      return;
    }
    if (ev.key === 'Escape') {
      if (goBack()) ev.preventDefault();
      return;
    }
    // Tab 은 여기서 바꾸지 않는다: 짧게 눌러 초점을 옮길 때만 stepFocus 가 바꾼다 (마우스로 가리키며 누른 "더 보기"는 그대로 둔다)
    if (ev.key === 'Enter' || ev.key === ' ') inputMode.value = 'keys';
  };
  const onPointer = (): void => {
    inputMode.value = 'pointer';
  };

  window.addEventListener('keydown', onKey);
  window.addEventListener('pointerdown', onPointer, true);
  window.addEventListener('pointermove', onPointer, true);
  return () => {
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('pointerdown', onPointer, true);
    window.removeEventListener('pointermove', onPointer, true);
    if (appRoot === root) appRoot = null;
  };
}
