/**
 * 살림판의 셈: 정의에 적힌 자리(at)를 판 위의 칸으로 옮기고, 선행 살림과 잇는 줄을 찾는다.
 */
import type { MetaUpgradeDef } from '@/sim/types';

type Def = Pick<MetaUpgradeDef, 'id' | 'at' | 'requires'>;

export interface BoardCell<T> {
  def: T;
  col: number;
  row: number;
}

export interface BoardLink {
  fromId: string;
  toId: string;
  from: [number, number];
  to: [number, number];
  /** 이 줄이 열리려면 앞 살림이 몇 단이어야 하는가 */
  rank: number;
}

export interface Board<T> {
  cols: number;
  rows: number;
  cells: Array<BoardCell<T>>;
  links: BoardLink[];
}

/**
 * 자리를 0부터 시작하게 당겨 놓는다. 두 살림이 같은 자리를 달라고 하면 뒤의 것을
 * 그 줄의 빈 칸(없으면 줄 끝)으로 민다 — 겹쳐서 하나가 안 보이는 일은 없어야 한다.
 */
export function boardOf<T extends Def>(defs: readonly T[]): Board<T> {
  if (defs.length === 0) return { cols: 0, rows: 0, cells: [], links: [] };
  const whole = (v: number): number => (Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);
  const minCol = Math.min(...defs.map((d) => whole(d.at[0])));
  const minRow = Math.min(...defs.map((d) => whole(d.at[1])));

  const taken = new Set<string>();
  const cells: Array<BoardCell<T>> = [];
  for (const def of defs) {
    const row = whole(def.at[1]) - minRow;
    let col = whole(def.at[0]) - minCol;
    while (taken.has(`${col},${row}`)) col++;
    taken.add(`${col},${row}`);
    cells.push({ def, col, row });
  }

  const at = new Map(cells.map((c) => [c.def.id, c]));
  const links: BoardLink[] = [];
  for (const c of cells) {
    const req = c.def.requires;
    const from = req ? at.get(req.id) : undefined;
    if (!req || !from || from === c) continue;
    links.push({ fromId: req.id, toId: c.def.id, from: [from.col, from.row], to: [c.col, c.row], rank: req.rank });
  }

  return {
    cols: Math.max(...cells.map((c) => c.col)) + 1,
    rows: Math.max(...cells.map((c) => c.row)) + 1,
    cells,
    links,
  };
}

/**
 * 이음줄의 길(SVG path). 칸 크기가 w × h 이고 그림 가운데가 칸 위에서 mid 만큼 내려와 있을 때.
 * 줄은 그림 옆구리에서 나와 칸과 칸 사이의 골로만 다닌다 — 이름표 위를 지나가지 않는다.
 */
export function linkPath(link: Pick<BoardLink, 'from' | 'to'>, w: number, h: number, mid: number): string {
  const [fc, fr] = link.from;
  const [tc, tr] = link.to;
  const x1 = (fc + 0.5) * w;
  const y1 = fr * h + mid;
  const x2 = (tc + 0.5) * w;
  const y2 = tr * h + mid;
  if (fr === tr) return `M${x1} ${y1}H${x2}`;
  // 갈 쪽의 골. 바로 위아래에 있으면 오른쪽 골로 돌아 들어간다
  const gutter = (tc < fc ? fc : fc + 1) * w;
  return `M${x1} ${y1}H${gutter}V${y2}H${x2}`;
}
