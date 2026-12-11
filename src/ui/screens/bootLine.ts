/**
 * 여는 화면의 한 줄 고르기 (docs/plan/story.md 5.3). 켤 때마다 하나를 고르고, 켠 동안에는 바꾸지 않는다.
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

let picked: BootLineKey | null = null;

/** 이번에 켠 동안의 줄. 처음 부를 때 한 번 고른다 */
export function bootLine(): BootLineKey {
  picked ??= bootLineAt(typeof performance !== 'undefined' ? performance.timeOrigin : 0);
  return picked;
}
