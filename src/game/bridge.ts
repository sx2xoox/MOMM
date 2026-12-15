/**
 * 화면(ui)과 게임(game) 사이의 다리.
 * 화면은 여기 신호를 읽고, 여기 함수를 부른다. 게임 쪽이 실제 동작을 끼워 넣는다.
 */
import { signal } from '@preact/signals';
import type { RunMode } from '@/sim/types';

export type Screen =
  | 'boot' // 글꼴·도안 준비 중
  | 'title'
  | 'hub' // 굴
  | 'run'; // 판 진행 중 (싸움·지도·고르기는 게임 쪽 신호가 정한다)

export interface StartOptions {
  charId: string;
  weaponId?: string | null;
  depth: number;
  whims: string[];
  mode: RunMode;
  seed?: string;
}

export const screen = signal<Screen>('boot');

type Handlers = {
  startRun(opts: StartOptions): void;
  continueRun(): void;
  quitToHub(): void;
};

const handlers: Partial<Handlers> = {};

/** 게임 쪽이 부른다 */
export function installHandlers(h: Partial<Handlers>): void {
  Object.assign(handlers, h);
}

export const game = {
  startRun(opts: StartOptions): void {
    handlers.startRun?.(opts);
  },
  continueRun(): void {
    handlers.continueRun?.();
  },
  quitToHub(): void {
    handlers.quitToHub?.();
  },
};
