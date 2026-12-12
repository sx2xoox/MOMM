import { describe, expect, it } from 'vitest';
import { pickNext } from '@/ui/nav';
import type { Box } from '@/ui/nav';

const box = (x: number, y: number, w = 40, h = 40): Box => ({ x, y, w, h });

/** 3 × 2 바둑판: 0 1 2 / 3 4 5 */
const grid: Box[] = [box(0, 0), box(60, 0), box(120, 0), box(0, 60), box(60, 60), box(120, 60)];

describe('pickNext: 화살표로 갈 곳', () => {
  it('같은 줄의 바로 옆으로 간다', () => {
    expect(pickNext(grid[0]!, grid, 'right')).toBe(1);
    expect(pickNext(grid[1]!, grid, 'right')).toBe(2);
    expect(pickNext(grid[2]!, grid, 'left')).toBe(1);
    expect(pickNext(grid[4]!, grid, 'left')).toBe(3);
  });

  it('같은 열의 바로 위아래로 간다', () => {
    expect(pickNext(grid[0]!, grid, 'down')).toBe(3);
    expect(pickNext(grid[5]!, grid, 'up')).toBe(2);
    expect(pickNext(grid[1]!, grid, 'down')).toBe(4);
  });

  it('그쪽에 아무것도 없으면 -1', () => {
    expect(pickNext(grid[0]!, grid, 'left')).toBe(-1);
    expect(pickNext(grid[0]!, grid, 'up')).toBe(-1);
    expect(pickNext(grid[5]!, grid, 'right')).toBe(-1);
    expect(pickNext(grid[5]!, grid, 'down')).toBe(-1);
    expect(pickNext(grid[0]!, [], 'right')).toBe(-1);
  });

  it('자기 자신은 고르지 않는다', () => {
    for (const dir of ['up', 'down', 'left', 'right'] as const) {
      for (let i = 0; i < grid.length; i++) expect(pickNext(grid[i]!, grid, dir)).not.toBe(i);
    }
  });

  it('멀어도 같은 줄에 있는 것이 비껴 있는 것보다 먼저다', () => {
    const from = box(0, 0);
    const sameRow = box(100, 0);
    const offRow = box(60, 90);
    expect(pickNext(from, [offRow, sameRow], 'right')).toBe(1);
  });

  it('줄이 달라도 그쪽에 하나뿐이면 그리로 간다', () => {
    const from = box(0, 0);
    expect(pickNext(from, [box(300, 200)], 'right')).toBe(0);
    expect(pickNext(from, [box(300, 200)], 'down')).toBe(0);
  });

  it('크기가 다른 것이 섞여 있어도 가까운 것을 고른다', () => {
    // 긴 줄(장부의 한 줄) 아래에 작은 단추 둘
    const row = box(0, 0, 400, 30);
    const left = box(0, 50, 80, 30);
    const right = box(320, 50, 80, 30);
    const all = [row, left, right];
    expect(pickNext(left, all, 'up')).toBe(0);
    expect(pickNext(right, all, 'up')).toBe(0);
    expect(pickNext(left, all, 'right')).toBe(2);
  });

  it('가로로 갈 때는 같은 줄에 있는 것이 줄 밖의 가까운 것을 이긴다', () => {
    const from = box(0, 100);
    const near = box(50, 150);
    const sameRow = box(600, 100);
    expect(pickNext(from, [near, sameRow], 'right')).toBe(1);
    expect(pickNext(from, [sameRow, near], 'right')).toBe(0);
  });

  it('끝줄이 덜 찬 바둑판: 아래로 가면 그 줄을 건너뛰지 않는다', () => {
    // 0 1 2
    // 3            ← 끝줄에는 하나뿐
    // (다음 묶음) 4 5 6
    const cells = [box(0, 0), box(60, 0), box(120, 0), box(0, 60), box(0, 140), box(60, 140), box(120, 140)];
    expect(pickNext(cells[2]!, cells, 'down')).toBe(3);
    expect(pickNext(cells[0]!, cells, 'down')).toBe(3);
    expect(pickNext(cells[3]!, cells, 'down')).toBe(4);
    // 위로 갈 때도 같다
    expect(pickNext(cells[6]!, cells, 'up')).toBe(3);
    expect(pickNext(cells[4]!, cells, 'up')).toBe(3);
  });

  it('세로로 갈 때 같은 열의 것이 비슷한 거리의 비낀 것을 이긴다', () => {
    const from = box(100, 0);
    const below = box(100, 80);
    const aside = box(160, 60);
    expect(pickNext(from, [aside, below], 'down')).toBe(1);
    expect(pickNext(from, [below, aside], 'down')).toBe(0);
  });

  it('세로 책갈피: 옆에 걸쳐 있는 긴 줄에 빼앗기지 않고 바로 아래 갈피로 간다', () => {
    const tab = box(1200, 280, 50, 70);
    const nextTab = box(1200, 355, 50, 70);
    // 갈피의 아래쪽 절반과 높이가 겹치는 장부 줄
    const row = box(60, 330, 580, 24);
    expect(pickNext(tab, [row, nextTab], 'down')).toBe(1);
    expect(pickNext(nextTab, [row, tab], 'up')).toBe(1);
  });

  it('겹쳐 있는 것도 방향이 맞으면 갈 수 있다', () => {
    const from = box(0, 0, 100, 100);
    const inside = box(60, 30, 30, 30);
    expect(pickNext(from, [inside], 'right')).toBe(0);
    expect(pickNext(from, [inside], 'left')).toBe(-1);
  });
});
