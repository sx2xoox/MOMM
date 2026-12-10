import { describe, expect, it } from 'vitest';
import { boardOf, linkPath } from '@/ui/logic/home';

type Def = { id: string; at: [number, number]; requires?: { id: string; rank: number } };
const def = (id: string, col: number, row: number, requires?: { id: string; rank: number }): Def => ({ id, at: [col, row], requires });

describe('boardOf: 살림판에 자리 잡기', () => {
  it('살림이 없으면 빈 판', () => {
    expect(boardOf([])).toEqual({ cols: 0, rows: 0, cells: [], links: [] });
  });

  it('하나뿐이어도 판이 선다', () => {
    const b = boardOf([def('a', 4, 7)]);
    expect([b.cols, b.rows]).toEqual([1, 1]);
    expect(b.cells[0]).toMatchObject({ col: 0, row: 0 });
  });

  it('자리를 0부터 시작하게 당긴다', () => {
    const b = boardOf([def('a', 2, 3), def('b', 4, 3), def('c', 2, 5)]);
    expect(b.cells.map((c) => [c.def.id, c.col, c.row])).toEqual([
      ['a', 0, 0],
      ['b', 2, 0],
      ['c', 0, 2],
    ]);
    expect([b.cols, b.rows]).toEqual([3, 3]);
  });

  it('같은 자리를 달라고 하면 뒤의 것이 옆 빈 칸으로 간다', () => {
    const b = boardOf([def('a', 0, 0), def('b', 0, 0), def('c', 1, 0), def('d', 0, 0)]);
    const seen = new Set(b.cells.map((c) => `${c.col},${c.row}`));
    expect(seen.size).toBe(4);
    expect(b.cells.find((c) => c.def.id === 'a')).toMatchObject({ col: 0, row: 0 });
    expect(b.cols).toBe(4);
  });

  it('백 개가 한 자리에 몰려도 하나도 겹치지 않는다', () => {
    const defs = Array.from({ length: 100 }, (_, i) => def(`u${i}`, i % 3, i % 4));
    const b = boardOf(defs);
    expect(b.cells.length).toBe(100);
    expect(new Set(b.cells.map((c) => `${c.col},${c.row}`)).size).toBe(100);
    expect(b.rows).toBe(4);
  });

  it('이상한 자리(소수, 음수, 숫자 아님)도 칸 위에 놓는다', () => {
    const b = boardOf([def('a', 1.4, -2), def('b', Number.NaN, 1), def('c', 2.6, 0.5)]);
    for (const c of b.cells) {
      expect(Number.isInteger(c.col) && c.col >= 0).toBe(true);
      expect(Number.isInteger(c.row) && c.row >= 0).toBe(true);
    }
  });

  it('앞 살림과 줄로 잇는다. 없는 살림이나 자기 자신과는 잇지 않는다', () => {
    const b = boardOf([def('a', 0, 0), def('b', 1, 1, { id: 'a', rank: 2 }), def('c', 2, 0, { id: 'ghost', rank: 1 }), def('d', 3, 0, { id: 'd', rank: 1 })]);
    expect(b.links).toEqual([{ fromId: 'a', toId: 'b', from: [0, 0], to: [1, 1], rank: 2 }]);
  });
});

describe('linkPath: 이음줄의 길', () => {
  const W = 96;
  const H = 112;
  const MID = 28;

  it('같은 줄이면 곧게 긋는다', () => {
    expect(linkPath({ from: [0, 1], to: [2, 1] }, W, H, MID)).toBe(`M${0.5 * W} ${H + MID}H${2.5 * W}`);
  });

  it('줄이 다르면 칸 사이의 골로 꺾어 간다', () => {
    const d = linkPath({ from: [0, 1], to: [1, 0] }, W, H, MID);
    expect(d).toBe(`M${0.5 * W} ${H + MID}H${W}V${MID}H${1.5 * W}`);
  });

  it('세로로 내려가는 토막은 늘 칸의 경계 위에 있다 (이름표를 가로지르지 않는다)', () => {
    for (const from of [[0, 0], [2, 1], [3, 3]] as Array<[number, number]>) {
      for (const to of [[0, 2], [1, 0], [4, 1], [2, 3], [3, 0]] as Array<[number, number]>) {
        if (from[1] === to[1]) continue;
        const d = linkPath({ from, to }, W, H, MID);
        const m = /H(-?[\d.]+)V/.exec(d);
        expect(m, d).not.toBeNull();
        expect(Number(m![1]) % W, d).toBe(0);
      }
    }
  });

  it('왼쪽으로 돌아가는 줄은 제 칸의 왼쪽 골을 쓴다', () => {
    const d = linkPath({ from: [3, 0], to: [1, 2] }, W, H, MID);
    expect(d).toBe(`M${3.5 * W} ${MID}H${3 * W}V${2 * H + MID}H${1.5 * W}`);
  });
});
