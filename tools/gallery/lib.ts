/**
 * 그림 미리보기의 공용 도구.
 *
 * 새 장(section)을 더하려면 tools/gallery/sections/ 에 파일 하나를 두고 `export const section: GallerySection` 을 내보낸다.
 * main.ts 가 폴더를 훑어 알아서 싣는다. 주소에 ?only=<id> 를 붙이면 그 장만 뜬다(여럿은 쉼표로).
 *
 * 주소 인자:  only=cast,bullets   그 장만
 *            t=1.25              시간을 그 초에 세운다(스크린숏용)
 *            anim=windup         동작을 고정한다(출연진·실제 크기 장)
 *            speed=0.25          느리게
 */
import type { Anim, ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import { drawChicken } from '@/render/rigs/chicken';

export interface GalleryEnv {
  /** 기기 배율 */
  dpr: number;
  query: URLSearchParams;
  /** 고정된 동작(?anim=) */
  anim: Anim | null;
}

export interface GallerySection {
  /** ?only= 에 쓰는 이름 */
  id: string;
  title: string;
  /** 한 줄 설명 */
  hint?: string;
  order: number;
  /** 무대를 세우고, 매 프레임 불릴 그리기 함수를 돌려준다. t = 흐른 시간(초) */
  mount(host: HTMLElement, env: GalleryEnv): (t: number) => void;
}

export interface Stage {
  el: HTMLElement;
  canvas: HTMLCanvasElement;
  /** 1 단위 = CSS 1px 로 맞춰 둔 문맥 */
  g: CanvasRenderingContext2D;
  w: number;
  h: number;
  dpr: number;
}

export function makeStage(host: HTMLElement, w: number, h: number, dpr: number): Stage {
  const el = document.createElement('div');
  el.className = 'stage';
  el.style.width = `${w + 4}px`;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  el.appendChild(canvas);
  host.appendChild(el);
  const g = canvas.getContext('2d')!;
  return { el, canvas, g, w, h, dpr };
}

/** 밤 바탕으로 지운다. paper = [x, y, w, h] 는 종이색으로 칠할 띠 */
export function wipe(s: Stage, paper?: readonly [number, number, number, number]): void {
  const { g } = s;
  g.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
  g.fillStyle = P.night;
  g.fillRect(0, 0, s.w, s.h);
  if (paper) {
    g.fillStyle = P.paper;
    g.fillRect(paper[0], paper[1], paper[2], paper[3]);
  }
}

export type CapStyle = '' | 'dim' | 'head' | 'ink' | 'center' | 'dim center' | 'head center' | 'ink center';

/** 무대 위에 얹는 글자(DOM). 캔버스에 글자를 그리지 않는다 — 글꼴이 늦게 와도 깨지지 않는다 */
export function cap(s: Stage, text: string, x: number, y: number, style: CapStyle = ''): HTMLElement {
  const el = document.createElement('span');
  el.className = `cap ${style}`;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  s.el.appendChild(el);
  return el;
}

/** 발밑 그림자(렌더러가 그리는 것을 흉내 낸다) */
export function shadow(g: CanvasRenderingContext2D, x: number, y: number, rx: number, onPaper = false): void {
  g.fillStyle = onPaper ? 'rgba(21,17,15,0.16)' : 'rgba(3,5,10,0.5)';
  g.beginPath();
  g.ellipse(x, y + rx * 0.06, rx, rx * 0.3, 0, 0, Math.PI * 2);
  g.fill();
}

/** 그림자 반지름: 몸에 따라 */
export function shadowRadius(look: ChickenLook): number {
  const k = look.body === 'fat' ? 0.46 : look.body === 'serpent' ? 0.5 : look.body === 'chick' || look.body === 'tall' || look.body === 'feet' ? 0.26 : 0.34;
  return look.size * k;
}

/** (x, y) 에 발을 두고 닭을 그린다. zoom = 확대, flip = 왼쪽 보기 */
export function chickenAt(g: CanvasRenderingContext2D, look: ChickenLook, x: number, y: number, anim: Anim, t: number, zoom = 1, flip = false, flash = 0, charge?: number): void {
  g.save();
  g.translate(x, y);
  g.scale(flip ? -zoom : zoom, zoom);
  drawChicken(g, look, { anim, t, facing: flip ? -1 : 1, flash, charge });
  g.restore();
}

/** 한 번 하고 끝나는 동작을 미리보기에서 되풀이하기 위한 시간 */
export function loopTime(anim: Anim, t: number): number {
  switch (anim) {
    case 'windup':
      return t % 1.1;
    case 'attack':
      return t % 0.9;
    case 'hurt':
      return t % 0.8;
    case 'spawn':
      return t % 1.4;
    case 'burrow':
      return t % 2.0;
    default:
      return t;
  }
}

export const ANIM_LABEL: Record<Anim, string> = {
  idle: 'idle 가만히',
  walk: 'walk 걷기',
  windup: 'windup 전조',
  attack: 'attack 공격',
  crow: 'crow 울음',
  stun: 'stun 기절',
  hurt: 'hurt 피격',
  spawn: 'spawn 등장',
  fly: 'fly 날기',
  burrow: 'burrow 땅파기',
};
