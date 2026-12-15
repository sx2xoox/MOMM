/**
 * 한 경(更)의 길목 지도. 왼쪽에서 오른쪽으로 일곱 열을 지나 우두머리에 닿는다.
 *
 *  - 열마다 길목 둘이나 셋(행 0..2). 길목은 다음 열의 길목 하나나 둘로 이어진다.
 *  - 길은 서로 엇갈리지 않는다. 어느 길목이든 닿을 수 있고, 어느 길목에서든 앞으로 갈 수 있다.
 *  - 첫 열은 언제나 싸움(섬멸). 마지막 열은 쉼터나 장터 — 우두머리 앞에서는 누구나 한 번 숨을 돌린다.
 *  - 쉼터·장터는 한 길 위에서 잇달아 나오지 않는다.
 *  - 사냥은 경마다 하나나 둘(셋째 열부터), 사건 하나나 둘, 보따리는 없거나 하나.
 *  - 싸움의 목표는 섬멸이 가장 흔하다. 초경에는 울음 끊기가 꼭 하나 있고(울음을 일찍 가르친다),
 *    이경부터는 버티기와 울음 끊기가 저마다 하나 이상 있다.
 * 변덕이 바꾸는 것: 짧은 경(cols 4) · 장 없는 밤(장 → 쉼터) · 울음 장(싸움 길목의 목표가 늘 울음 끊기).
 */
import type { Rng } from '@/core/rng';
import type { MapNode, NodeKind, ObjectiveKind, RunMap } from '../types';

/** 우두머리 앞의 열 수 */
export const MAP_COLS = 7;
export const MAP_ROWS = 3;
/** 짧은 경(shortActs): 우두머리 앞의 열 수 */
export const SHORT_MAP_COLS = 4;

export interface MapRules {
  act: number;
  /** 이 경에서 아직 꺼낼 수 있는 사건의 수. 0 이면 사건 길목을 두지 않는다 */
  events: number;
  /** 사냥감(정예)이 있는가. 없으면 사냥 길목을 두지 않는다 */
  hunts: boolean;
  /** 우두머리들. 일곱 열 뒤에 한 칸씩 차례로 선다(보통 하나, 마지막 경은 끝 우두머리가 뒤따른다) */
  bosses: readonly string[];
  /** 변덕: 사냥 길목이 하나 더 */
  extraHunt?: boolean;
  /** 우두머리 앞의 열 수 (기본 MAP_COLS. 짧은 경은 SHORT_MAP_COLS) */
  cols?: number;
  /** 장 없는 밤: 장터 길목이 모두 쉼터가 된다 */
  noShops?: boolean;
  /** 울음 장: 싸움 길목의 목표가 늘 울음 끊기다 */
  allSilence?: boolean;
}

type Link = readonly [number, number];

const linkCache = new Map<string, Link[][]>();

/**
 * 위에서 아래로 줄 세운 길목 m 개와 n 개를 엇갈리지 않게 잇는 방법 전부.
 * (0,0) 에서 (m−1,n−1) 까지 한 칸씩(아래, 옆, 대각선) 가는 길 하나가 잇는 법 하나다.
 * 나가는 길도 들어오는 길도 둘까지만.
 */
function linkOptions(m: number, n: number): Link[][] {
  const key = `${m}x${n}`;
  const hit = linkCache.get(key);
  if (hit) return hit;
  const out: Link[][] = [];
  const walk = (i: number, j: number, outs: number, ins: number, path: Link[]): void => {
    if (i === m - 1 && j === n - 1) {
      out.push(path.slice());
      return;
    }
    if (j + 1 < n && outs < 2) {
      path.push([i, j + 1]);
      walk(i, j + 1, outs + 1, 1, path);
      path.pop();
    }
    if (i + 1 < m && ins < 2) {
      path.push([i + 1, j]);
      walk(i + 1, j, 1, ins + 1, path);
      path.pop();
    }
    if (i + 1 < m && j + 1 < n) {
      path.push([i + 1, j + 1]);
      walk(i + 1, j + 1, 1, 1, path);
      path.pop();
    }
  };
  walk(0, 0, 1, 1, [[0, 0]]);
  linkCache.set(key, out);
  return out;
}

const TWO_ROWS: ReadonlyArray<readonly number[]> = [
  [0, 1],
  [1, 2],
  [0, 2],
];
const TWO_ROW_WEIGHTS = [2, 2, 1];

const isBreather = (k: NodeKind): boolean => k === 'shop' || k === 'rest';
const isQuiet = (k: NodeKind): boolean => k === 'shop' || k === 'rest' || k === 'event' || k === 'chest';

interface Draft {
  nodes: MapNode[];
  /** 열마다 그 열의 길목 (행 순) */
  cols: MapNode[][];
  /** 길목 id → 들어오는 길목 */
  prev: MapNode[][];
}

function layout(rng: Rng, count: number): Draft {
  const nodes: MapNode[] = [];
  const cols: MapNode[][] = [];
  for (let c = 0; c < count; c++) {
    const rows = rng.chance(0.5) ? [0, 1, 2] : rng.weighted(TWO_ROWS, TWO_ROW_WEIGHTS);
    const col: MapNode[] = [];
    for (const row of rows) {
      const node: MapNode = { id: nodes.length, kind: 'fight', col: c, row, next: [], visited: false };
      nodes.push(node);
      col.push(node);
    }
    cols.push(col);
  }
  const prev: MapNode[][] = nodes.map(() => []);
  for (let c = 0; c + 1 < count; c++) {
    const a = cols[c];
    const b = cols[c + 1];
    const links = rng.pick(linkOptions(a.length, b.length));
    for (const [i, j] of links) {
      a[i].next.push(b[j].id);
      prev[b[j].id].push(a[i]);
    }
  }
  return { nodes, cols, prev };
}

/** 조건에 맞는 싸움 길목 하나를 골라 kind 로 바꾼다. 못 고르면 false */
function place(d: Draft, rng: Rng, kind: NodeKind, lo: number, hi: number, ok: (n: MapNode) => boolean): boolean {
  const pool = d.nodes.filter((n) => n.kind === 'fight' && n.col >= lo && n.col <= hi && ok(n));
  if (pool.length === 0) return false;
  rng.pick(pool).kind = kind;
  return true;
}

function assignKinds(d: Draft, rng: Rng, rules: MapRules): void {
  const { nodes, cols, prev } = d;
  const last = cols.length - 1;
  const around = (n: MapNode): MapNode[] => [...prev[n.id], ...n.next.map((id) => nodes[id])];
  const quietInCol = (n: MapNode): boolean => cols[n.col].some((o) => isQuiet(o.kind));
  const nearKind = (n: MapNode, test: (k: NodeKind) => boolean): boolean => around(n).some((o) => test(o.kind));

  // 우두머리 앞 열: 쉼터나 장터. 쉼터는 꼭 하나 있다
  const tail = cols[last];
  const order = rng.shuffle(tail.slice());
  order[0].kind = 'rest';
  if (order.length > 1) order[1].kind = order.length > 2 || rng.chance(0.6) ? 'shop' : 'rest';
  if (order.length > 2) order[2].kind = rng.chance(0.5) ? 'shop' : 'rest';

  // 사냥: 셋째 열부터, 같은 열에 둘이 서지 않고 서로 이어지지 않는다.
  // 짧은 경은 셋째 열 하나뿐이라 둘째 열부터 세우고, 바탕을 하나로 둔다(길목 수에 맞춘 비율). 사냥철은 그 위에 하나 더
  if (rules.hunts) {
    const short = cols.length < MAP_COLS;
    const want = (short ? 1 : rng.int(1, 2)) + (rules.extraHunt === true ? 1 : 0);
    for (let i = 0; i < want; i++) {
      place(d, rng, 'hunt', short ? 1 : 2, last - 1, (n) => !cols[n.col].some((o) => o.kind === 'hunt') && !nearKind(n, (k) => k === 'hunt'));
    }
  }

  // 조용한 길목(사건·보따리·장터·쉼터)은 가운데 열마다 하나까지 — 어느 열에서든 싸울 길이 남는다
  const events = Math.min(Math.max(0, rules.events), rng.int(1, 2));
  for (let i = 0; i < events; i++) {
    place(d, rng, 'event', 1, last - 1, (n) => !quietInCol(n) && !nearKind(n, (k) => k === 'event'));
  }
  if (rng.chance(0.6)) place(d, rng, 'chest', 2, last - 1, (n) => !quietInCol(n));
  // 길 중간의 장터와 쉼터. 마지막 열 바로 앞에는 두지 않는다(잇달아 나오게 된다)
  if (rng.chance(0.55)) place(d, rng, 'shop', 2, last - 2, (n) => !quietInCol(n) && !nearKind(n, isBreather));
  if (rng.chance(0.3)) place(d, rng, 'rest', 3, last - 2, (n) => !quietInCol(n) && !nearKind(n, isBreather));
  if (rules.noShops === true) for (const n of nodes) if (n.kind === 'shop') n.kind = 'rest';
}

const MIXED: readonly ObjectiveKind[] = ['purge', 'survive', 'silence'];
const MIXED_WEIGHTS = [56, 22, 22];

function assignObjectives(d: Draft, rng: Rng, rules: MapRules): void {
  for (const n of d.nodes) {
    if (n.kind === 'hunt') n.objective = 'hunt';
    else if (n.kind === 'fight') n.objective = 'purge';
  }
  // 첫 열은 언제나 섬멸이다
  const open = d.nodes.filter((n) => n.kind === 'fight' && n.col >= 1);
  if (open.length === 0) return;
  if (rules.act <= 1) {
    const early = open.filter((n) => n.col <= 3);
    const silence = rng.pick(early.length > 0 ? early : open);
    silence.objective = 'silence';
    const late = open.filter((n) => n !== silence && n.col >= 3);
    if (late.length > 0 && rng.chance(0.35)) rng.pick(late).objective = 'survive';
    return;
  }
  const order = rng.shuffle(open.slice());
  order[0].objective = 'silence';
  if (order.length > 1) order[1].objective = 'survive';
  for (let i = 2; i < order.length; i++) order[i].objective = rng.weighted(MIXED, MIXED_WEIGHTS);
}

/** 울음 장: 싸움 길목(첫 열까지)의 목표를 모두 울음 끊기로 */
function allSilence(d: Draft): void {
  for (const n of d.nodes) if (n.kind === 'fight') n.objective = 'silence';
}

/** 경 하나의 지도를 짓는다. 같은 난수 상태와 같은 규칙이면 같은 지도가 나온다 */
export function generateMap(rng: Rng, rules: MapRules): RunMap {
  const count = Math.max(2, Math.floor(rules.cols ?? MAP_COLS));
  const d = layout(rng, count);
  assignKinds(d, rng, rules);
  assignObjectives(d, rng, rules);
  if (rules.allSilence === true) allSilence(d);
  // 우두머리: 마지막 열 뒤에 한 칸씩
  let feeders = d.cols[count - 1];
  let col = count;
  for (const bossId of rules.bosses) {
    const boss: MapNode = { id: d.nodes.length, kind: 'boss', col, row: 1, next: [], objective: 'boss', bossId, visited: false };
    d.nodes.push(boss);
    for (const f of feeders) f.next.push(boss.id);
    feeders = [boss];
    col++;
  }
  return { act: rules.act, nodes: d.nodes, at: -1 };
}

/** 경의 우두머리 길목(지도에서 가장 앞에 선 우두머리)의 열. 우두머리가 없으면 -1 */
export function actBossCol(map: RunMap): number {
  let col = -1;
  for (const n of map.nodes) if (n.kind === 'boss' && (col < 0 || n.col < col)) col = n.col;
  return col;
}

/** 지금 고를 수 있는 길목들 (출발 전이면 첫 열 전부) */
export function nextNodes(map: RunMap): MapNode[] {
  if (map.at < 0) return map.nodes.filter((n) => n.col === 0);
  const here = map.nodes[map.at];
  return here ? here.next.map((id) => map.nodes[id]) : [];
}
