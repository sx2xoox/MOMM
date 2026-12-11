/**
 * 판 안 덧판 등록소. 덧판은 콘텐츠처럼 파일 하나를 두면 들어간다:
 *
 *   // src/ui/screens/run/overlays/LevelUp.tsx
 *   import { defineOverlay, ORDER } from '../overlay';
 *   import { offer, phase } from '@/game/state';
 *   function LevelUp() { … }
 *   defineOverlay({ id: 'levelup', order: ORDER.table, when: () => phase.value === 'levelup', Component: LevelUp });
 *
 * index.tsx 가 overlays/*.tsx 를 전부 읽고, when() 이 참인 덧판을 order 가 작은 것부터(아래부터) 깐다.
 * when() 안에서 신호(.value)를 읽으면 그 신호가 바뀔 때 다시 판단한다. 덧판 하나가 그리다 던지면
 * 그 덧판만 내리고 고장 쪽지를 띄운다(다른 덧판과 판은 그대로).
 *
 * 덧판의 뿌리 요소는 화면 전체 위에 놓이고(.run-layer 의 자식) 누름을 받는다. 싸움 중에 떠서 아래 캔버스의
 * 조작을 막지 않아야 하는 덧판은 뿌리에 data-pass 를 단다(그 안의 단추만 누름을 받는다, run.css).
 * Esc·패드 B 는 nav 의 pushBack(fn) 으로 받는다. 받는 덧판이 없으면 Esc 는 멈춤 창을 열고 닫는다.
 */
import type { ComponentType } from 'preact';

export interface OverlayDef {
  /** 겹치지 않는 이름 (파일 이름과 같게) */
  id: string;
  /** 쌓는 순서. 큰 것이 위에 놓인다. 아래 ORDER 를 쓴다 */
  order: number;
  /** 보일 때 true. 신호를 읽어도 된다 (바뀌면 다시 본다) */
  when: () => boolean;
  Component: ComponentType;
}

/**
 * 덧판끼리 겹칠 때의 순서. 같은 줄의 덧판은 동시에 뜨지 않는다.
 *  map 지도 · table 고르기(단계 올림·보상·장터·쉼터·사건) · bossIntro 우두머리 쪽지 · guide 첫 판 안내
 *  results 결과 · story 이야기(판 끝의 이야기는 결과 위에 먼저 뜬다) · pause 멈춤 창
 */
export const ORDER = {
  map: 10,
  table: 20,
  bossIntro: 30,
  guide: 40,
  results: 60,
  story: 70,
  pause: 80,
} as const;

const defs = new Map<string, OverlayDef>();
let sorted: OverlayDef[] = [];
const listeners = new Set<() => void>();

/** 덧판을 등록한다. 같은 id 를 다시 부르면 갈아 끼운다(개발 중 다시 불러오기) */
export function defineOverlay(def: OverlayDef): OverlayDef {
  if (!def.id) throw new Error('[overlay] empty id');
  if (!Number.isFinite(def.order)) throw new Error(`[overlay] ${def.id}: order is not a number`);
  defs.set(def.id, def);
  sorted = [...defs.values()].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  listeners.forEach((f) => f());
  return def;
}

/** 등록된 덧판 전부 (아래부터 위로) */
export function overlays(): readonly OverlayDef[] {
  return sorted;
}

/** 시험·개발 도구: 등록을 지운다 */
export function removeOverlay(id: string): void {
  if (!defs.delete(id)) return;
  sorted = [...defs.values()].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  listeners.forEach((f) => f());
}

/** 등록이 바뀌면 알려 준다 (index.tsx 가 다시 그린다) */
export function onOverlaysChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}
