/**
 * 화면 막대와 단추의 겉. DOM 과 CSS 로 직접 그린다 — 붓으로 돌린 고리, 평평한 꼭지.
 *
 *  왼쪽 절반   닿은 자리에 걷는 막대가 생긴다
 *  오른쪽 절반 닿은 자리에 겨누는 막대가 생긴다 (닿아 있는 동안 쏜다)
 *  오른손 엄지 곁에 회피·고유 재주 단추, 주울 것이 있을 때만 상호작용 단추, 오른쪽 위에 멈춤
 */
import { t } from '@/i18n/ko';
import { P, alpha, mix } from '@/render/palette';
import { brushLine, brushRing } from './brush';
import type { EdgeAction } from './core';
import { TOUCH_DEAD } from './maths';
import { FloatingStick } from './stick';
import type { StickBounds } from './stick';
import type { TouchHints } from './types';
import './touch.css';

export interface TouchHost {
  /** 손가락이 닿았다(장치 전환) */
  began(): void;
  move(x: number, y: number): void;
  aim(x: number, y: number, mag: number, held: boolean): void;
  press(action: EdgeAction): void;
  pause(): void;
  detail(on: boolean): void;
  /** 게임 요소에 손이 닿았다: 다른 데 남은 초점을 거둔다 */
  focus(): void;
}

/** 고리의 반지름과 꼭지가 갈 수 있는 거리(px) */
const RING_R = 52;
const TRAVEL = 40;
/** 받침은 화면 밖으로 나가지 않는다 */
const EDGE = RING_R + 8;
/** 메뉴에서 이만큼 누르고 있으면 "더 보기" (풍선의 길게 누르기와 같은 시간) */
const LONG_PRESS_MS = 420;
const LONG_PRESS_SLOP = 12;
/** 손가락이 닿아도 막대를 만들지 않는 것들 */
const NOT_STICK = 'button, a, input, select, textarea, [role="button"], [data-input-skip]';

const clampPx = (v: number, lo: number, hi: number): number => Math.round(Math.min(hi, Math.max(lo, v)));

const svg = (box: number, body: string): string => `<svg viewBox="${-box} ${-box} ${box * 2} ${box * 2}" aria-hidden="true" focusable="false">${body}</svg>`;

function ringSvg(): string {
  return svg(64, `<path class="touch-stroke" d="${brushRing(RING_R, 4.2, 3)}"/>`);
}

function knobSvg(): string {
  // 평평한 면 하나에 그림자 면 하나
  return svg(22, '<circle class="touch-stick__knob-shade" r="17"/><circle class="touch-stick__knob-face" cx="-2.4" cy="-2.6" r="14.2"/>');
}

const GLYPH: Record<EdgeAction | 'pause', string> = {
  // 몸이 빠져나간 자리: 점 하나와 뒤에 남은 획 셋
  dash:
    '<circle cx="10.5" cy="0" r="5.2"/>' +
    `<path d="${brushLine(6, -9, -17, -10.5, 3.6, 11, 0.05)}"/>` +
    `<path d="${brushLine(1.5, 0, -12, 0.4, 3.2, 13, 0)}"/>` +
    `<path d="${brushLine(6, 9, -15, 10.5, 3.6, 12, -0.05)}"/>`,
  // 도깨비불: 혀가 둘인 불꽃
  skill:
    '<path fill-rule="evenodd" d="M0 16C-9 16-14 10.4-14 3.4C-14-2.6-10-6.6-8.2-12.4C-6-9.6-4.8-7.4-3-6C-2-11 1-15 5.2-18.4C5-12 13-7.2 13 3C13 10.4 8.8 16 0 16ZM0 12C3.6 12 6 9.6 6 6.4C6 2.6 2 0.4 0.2-4C-1.8 0.4-6 2.6-6 6.4C-6 9.6-3.6 12 0 12Z"/>',
  // 보따리: 매듭 진 보자기
  interact:
    '<path fill-rule="evenodd" d="M-14 6.4C-14 0.2-8.2-3.8-2.6-5.2L2.6-5.2C8.2-3.8 14 0.2 14 6.4C14 11.8 8.6 14.4 0 14.4C-8.6 14.4-14 11.8-14 6.4ZM-3.4-1.6C-6.6 1.4-8.6 5.2-9 9.4C-7 5.6-5.2 2-3.4-1.6ZM3.4-1.6C6.6 1.4 8.6 5.2 9 9.4C7 5.6 5.2 2 3.4-1.6Z"/>' +
    '<path d="M-1-5.4C-3.6-10-9.6-13.4-13.4-10.4C-10.6-7.6-5.6-5.8-1-5.4Z"/><path d="M1-5.4C3.6-10 9.6-13.4 13.4-10.4C10.6-7.6 5.6-5.8 1-5.4Z"/><circle cy="-6.4" r="2.9"/>',
  // 굵은 획 둘
  pause: `<path d="${brushLine(-5.6, -11, -5.9, 11, 5.6, 21, 0.02, 0.5)}"/><path d="${brushLine(5.6, -11, 5.9, 11, 5.6, 22, -0.02, 0.5)}"/>`,
};

const READY_R = 26;
const READY_LEN = Math.PI * 2 * READY_R;

function buttonSvg(kind: EdgeAction | 'pause', seed: number): string {
  if (kind === 'pause') return svg(26, `<g class="touch-btn__glyph">${GLYPH.pause}</g>`);
  return svg(
    32,
    `<circle class="touch-btn__disc" r="27"/>` +
      `<path class="touch-stroke touch-btn__ring" d="${brushRing(READY_R, 3.2, seed, { start: 118, sweep: 342 })}"/>` +
      `<circle class="touch-btn__ready" r="${READY_R}" transform="rotate(-90)" stroke-dasharray="0 ${READY_LEN.toFixed(1)}"/>` +
      `<g class="touch-btn__glyph">${GLYPH[kind]}</g>`,
  );
}

interface StickEl {
  model: FloatingStick;
  el: HTMLElement;
  knob: HTMLElement;
  restX: number;
  restY: number;
}

export class TouchView {
  private readonly layer: HTMLElement;
  private readonly move: StickEl;
  private readonly aim: StickEl;
  private readonly buttons: Record<EdgeAction | 'pause', HTMLButtonElement>;
  private readonly bounds: StickBounds = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private readonly observer: ResizeObserver | null;
  private width = 0;
  private shown = false;
  private active = true;
  private madeRelative = false;
  private pressTimer = 0;
  private pressId = -1;
  private pressX = 0;
  private pressY = 0;
  private readonly ready = { dash: 1, skill: 1 };

  constructor(
    private readonly surface: HTMLElement,
    private readonly host: TouchHost,
  ) {
    // 캔버스는 자식을 품지 못한다. 그때는 캔버스의 부모에 얹는다
    const parent = surface instanceof HTMLCanvasElement ? (surface.parentElement ?? document.body) : surface;
    if (getComputedStyle(parent).position === 'static') {
      parent.style.position = 'relative';
      this.madeRelative = true;
    }
    surface.classList.add('input-surface');

    const layer = document.createElement('div');
    layer.className = 'touch-layer';
    layer.dataset.on = 'false';
    layer.inert = true;
    const vars: Record<string, string> = {
      '--tl-line': P.paper,
      '--tl-knob': P.paperLit,
      '--tl-knob-shade': P.paperShade,
      '--tl-own': P.celadon,
      '--tl-own-shade': mix(P.celadon, P.ink, 0.36),
      '--tl-ink': P.ink,
      '--tl-edge': alpha(P.ink, 0.86),
    };
    for (const [k, v] of Object.entries(vars)) layer.style.setProperty(k, v);
    this.layer = layer;

    this.move = this.makeStick('move');
    this.aim = this.makeStick('aim');
    this.buttons = {
      dash: this.makeButton('dash', 5),
      skill: this.makeButton('skill', 6),
      interact: this.makeButton('interact', 7),
      pause: this.makeButton('pause', 8),
    };
    this.buttons.interact.hidden = true;
    this.relabel();
    parent.appendChild(layer);

    surface.addEventListener('pointerdown', this.onDown);
    surface.addEventListener('touchstart', this.onTouch, { passive: false });
    surface.addEventListener('touchmove', this.onTouch, { passive: false });
    window.addEventListener('pointerdown', this.onAnyDown, true);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);

    this.observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.layout());
    this.observer?.observe(layer);
    this.layout();
  }

  /** 막대와 단추를 보일지. 터치를 쓰는 중이고 싸움 중일 때만 보인다 */
  setShown(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.layer.dataset.on = String(on);
    this.layer.inert = !on;
    if (on) {
      this.relabel();
      this.layout();
    }
  }

  /** 싸움 조작을 받을지. false 면 막대를 놓고, 길게 누르기만 본다 */
  setActive(on: boolean): void {
    if (on === this.active) return;
    this.active = on;
    this.endPress();
    if (!on) this.release();
  }

  setHints(h: TouchHints): void {
    if (h.dashReady !== undefined) this.setReady('dash', h.dashReady);
    if (h.skillReady !== undefined) this.setReady('skill', h.skillReady);
    if (h.canInteract !== undefined) this.buttons.interact.hidden = !h.canInteract;
  }

  /** 쥐고 있던 막대와 단추를 전부 놓는다 */
  release(): void {
    this.move.model.end();
    this.aim.model.end();
    for (const b of Object.values(this.buttons)) b.dataset.down = 'false';
    this.endPress();
    this.push();
  }

  destroy(): void {
    this.surface.removeEventListener('pointerdown', this.onDown);
    this.surface.removeEventListener('touchstart', this.onTouch);
    this.surface.removeEventListener('touchmove', this.onTouch);
    window.removeEventListener('pointerdown', this.onAnyDown, true);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    window.clearTimeout(this.pressTimer);
    this.observer?.disconnect();
    this.surface.classList.remove('input-surface');
    const parent = this.layer.parentElement;
    this.layer.remove();
    if (this.madeRelative && parent) parent.style.position = '';
  }

  // ── 만들기 ─────────────────────────────────────────────────────────────────

  private makeStick(kind: 'move' | 'aim'): StickEl {
    const el = document.createElement('div');
    el.className = `touch-stick touch-stick--${kind}`;
    el.dataset.held = 'false';
    el.innerHTML = `<div class="touch-stick__ring">${ringSvg()}</div><div class="touch-stick__knob">${knobSvg()}</div>`;
    this.layer.appendChild(el);
    return { model: new FloatingStick(TRAVEL, TOUCH_DEAD), el, knob: el.lastElementChild as HTMLElement, restX: 0, restY: 0 };
  }

  private makeButton(kind: EdgeAction | 'pause', seed: number): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `touch-btn touch-btn--${kind}`;
    b.tabIndex = -1;
    b.dataset.down = 'false';
    b.dataset.ready = 'true';
    b.innerHTML = buttonSvg(kind, seed);
    const up = (): void => {
      b.dataset.down = 'false';
    };
    b.addEventListener('pointerdown', (ev) => {
      // 단추 위에서는 막대가 생기지 않는다
      ev.preventDefault();
      ev.stopPropagation();
      if (!this.active) return;
      b.dataset.down = 'true';
      this.host.began();
      if (kind === 'pause') this.host.pause();
      else this.host.press(kind);
    });
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('pointerleave', up);
    b.addEventListener('contextmenu', (ev) => ev.preventDefault());
    this.layer.appendChild(b);
    return b;
  }

  private relabel(): void {
    this.buttons.dash.setAttribute('aria-label', t('action.dash'));
    this.buttons.skill.setAttribute('aria-label', t('action.skill'));
    this.buttons.interact.setAttribute('aria-label', t('action.interact'));
    this.buttons.pause.setAttribute('aria-label', t('action.pause'));
  }

  private setReady(kind: 'dash' | 'skill', value: number): void {
    // 틱마다 불러도 그림은 눈에 띄게 달라질 때만 고친다
    const v = Number.isFinite(value) ? Math.round(Math.min(1, Math.max(0, value)) * 200) / 200 : 1;
    if (v === this.ready[kind]) return;
    this.ready[kind] = v;
    const b = this.buttons[kind];
    b.dataset.ready = String(v >= 1);
    const arc = b.querySelector('.touch-btn__ready');
    arc?.setAttribute('stroke-dasharray', `${(READY_LEN * v).toFixed(1)} ${READY_LEN.toFixed(1)}`);
  }

  // ── 자리 ───────────────────────────────────────────────────────────────────

  private layout(): void {
    const w = this.layer.clientWidth;
    const h = this.layer.clientHeight;
    if (w === 0 || h === 0) return;
    this.width = w;
    // 쉬는 자리는 엄지가 닿는 데: 전화기에서는 구석 가까이, 큰 판에서는 조금 안쪽 위로
    const tall = h > w;
    const restX = tall ? clampPx(w * 0.225, 76, 120) : clampPx(w * 0.1, 96, 140);
    const restY = tall ? clampPx(h * 0.175, 120, 220) : clampPx(h * 0.16, 92, 200);
    this.layer.dataset.tall = String(tall);
    this.layer.style.setProperty('--tl-rest-x', `${restX}px`);
    this.layer.style.setProperty('--tl-rest-y', `${restY}px`);
    this.bounds.x0 = EDGE;
    this.bounds.y0 = EDGE;
    this.bounds.x1 = w - EDGE;
    this.bounds.y1 = h - EDGE;
    for (const s of [this.move, this.aim]) {
      s.restX = s.el.offsetLeft + s.el.offsetWidth / 2;
      s.restY = s.el.offsetTop + s.el.offsetHeight / 2;
    }
    this.draw();
  }

  private draw(): void {
    for (const s of [this.move, this.aim]) {
      const m = s.model;
      const held = m.held;
      s.el.dataset.held = String(held);
      s.el.style.transform = held ? `translate3d(${(m.baseX - s.restX).toFixed(1)}px,${(m.baseY - s.restY).toFixed(1)}px,0)` : '';
      s.knob.style.transform = held ? `translate3d(${m.knobX.toFixed(1)}px,${m.knobY.toFixed(1)}px,0)` : '';
    }
  }

  private push(): void {
    const mv = this.move.model;
    const am = this.aim.model;
    this.host.move(mv.value.x, mv.value.y);
    this.host.aim(am.value.x, am.value.y, am.mag, am.held);
    this.draw();
  }

  // ── 손가락 ─────────────────────────────────────────────────────────────────

  private local(ev: PointerEvent): { x: number; y: number } {
    const r = this.layer.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  }

  /** 어디에 닿든: 장치 전환과, 메뉴에서의 길게 누르기 */
  private readonly onAnyDown = (ev: PointerEvent): void => {
    if (ev.pointerType !== 'touch') return;
    this.host.began();
    if (this.active) return;
    this.endPress();
    this.pressId = ev.pointerId;
    this.pressX = ev.clientX;
    this.pressY = ev.clientY;
    this.pressTimer = window.setTimeout(() => {
      this.pressTimer = 0;
      this.host.detail(true);
    }, LONG_PRESS_MS);
  };

  private endPress(): void {
    window.clearTimeout(this.pressTimer);
    this.pressTimer = 0;
    if (this.pressId !== -1) {
      this.pressId = -1;
      this.host.detail(false);
    }
  }

  /** touch-action 을 모르는 옛 브라우저에서도 손가락이 화면을 밀거나 키우지 않게 */
  private readonly onTouch = (ev: TouchEvent): void => {
    if (!this.active || !ev.cancelable) return;
    const target = ev.target;
    if (target instanceof Element && target !== this.surface && target.closest(NOT_STICK)) return;
    ev.preventDefault();
  };

  private readonly onDown = (ev: PointerEvent): void => {
    if (ev.pointerType !== 'touch' || !this.active) return;
    const target = ev.target;
    if (target instanceof Element && target !== this.surface && target.closest(NOT_STICK)) return;
    const p = this.local(ev);
    const stick = p.x < this.width / 2 ? this.move : this.aim;
    if (stick.model.held) return;
    ev.preventDefault();
    this.host.focus();
    try {
      this.surface.setPointerCapture(ev.pointerId);
    } catch {
      // 이미 끝난 손가락이면 잡을 수 없다. 그대로 둔다
    }
    stick.model.begin(ev.pointerId, p.x, p.y, this.bounds);
    this.push();
  };

  private readonly onMove = (ev: PointerEvent): void => {
    if (ev.pointerType !== 'touch') return;
    if (ev.pointerId === this.pressId && Math.hypot(ev.clientX - this.pressX, ev.clientY - this.pressY) > LONG_PRESS_SLOP) this.endPress();
    const stick = this.stickOf(ev.pointerId);
    if (!stick) return;
    const p = this.local(ev);
    stick.model.drag(p.x, p.y, this.bounds);
    this.push();
  };

  private readonly onUp = (ev: PointerEvent): void => {
    if (ev.pointerId === this.pressId) this.endPress();
    const stick = this.stickOf(ev.pointerId);
    if (!stick) return;
    stick.model.end();
    this.push();
  };

  private stickOf(pointer: number): StickEl | null {
    if (this.move.model.pointer === pointer) return this.move;
    if (this.aim.model.pointer === pointer) return this.aim;
    return null;
  }
}
