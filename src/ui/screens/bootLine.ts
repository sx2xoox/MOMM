/**
 * 여는 화면의 한 줄 고르기와 보이는 시간 (docs/plan/story.md 5.3). 켤 때마다 하나를 고르고, 켠 동안에는 바꾸지 않는다.
 * 여는 화면은 굴(저장)을 읽기 전에 뜨므로 켠 시각에서 고른다: 같은 때 켜면 같은 줄이다.
 * DOM 을 모른다 — tests/ui/t5-screens.test.ts 가 그대로 돌린다.
 */
import { hash01 } from '@/core/math';

/** ko.ts 의 boot.lines 글 이름, 놓인 차례대로 */
export const BOOT_LINES = ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'b10'] as const;
export type BootLineKey = (typeof BOOT_LINES)[number];

/** 켠 시각(ms)에 고르는 줄. 이웃한 시각끼리도 줄이 고르게 흩어진다 */
export function bootLineAt(openedAt: number): BootLineKey {
  const n = Number.isFinite(openedAt) ? Math.floor(openedAt) : 0;
  return BOOT_LINES[Math.floor(hash01(n) * BOOT_LINES.length)]!;
}

/**
 * 줄을 읽을 만큼 보이는 시간(ms). 읽는 일이 이보다 빨리 끝나면 제목 화면 위에 여는 화면을 이만큼 남겼다가 걷는다
 * (줄이 번쩍 지나가지 않게). 누르거나 키를 치면 바로 걷힌다.
 */
export const BOOT_READ_MS = 1300;

let picked: BootLineKey | null = null;
let inkedAt: number | null = null;

/** 여는 화면에 줄이 그려졌다 (now = performance.now()). 처음 한 번만 적는다 */
export function markInked(now: number): void {
  inkedAt ??= now;
}

/** 줄을 마저 읽을 시간이 얼마나 남았나(ms). 줄이 그려지지 않았으면 0 */
export function readLeft(now: number, min = BOOT_READ_MS): number {
  return inkedAt === null ? 0 : Math.max(0, inkedAt + min - now);
}

/** 이번에 켠 동안의 줄. 처음 부를 때 한 번 고른다 */
export function bootLine(): BootLineKey {
  picked ??= bootLineAt(typeof performance !== 'undefined' ? performance.timeOrigin : 0);
  return picked;
}
