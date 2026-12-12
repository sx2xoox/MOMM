/**
 * 6. 판: 놀이 시간마다 그 사람의 굴(meta.ts)로 판을 끝까지 돈다.
 *  - 놀이 시간 0 · 2 · 10 · 30 · 70 · 130 · 200. 그 시간에 주로 노는 깊이(meta.md §0)와 그보다 둘 깊은 곳.
 *  - 손(profile.ts): 기본은 사람(표시를 다는 손)과 솜씨꾼(봇 눈썰미 1, 천장). --profile 로 옛 눈썰미도 고른다.
 *  - 씨앗: 사람 손 16개 · 다른 손 8개 (--seeds 로 바꾼다). --quick 이면 씨앗 하나, 첫째 손만.
 * 본다: 이긴 몫, 가장 멀리 간 경, 판의 길이, 진 자리와 누구에게, 길목 싸움 하나의 길이.
 */
import type { Section, SectionCtx, SectionOut } from '../section';
import { metaAt, metaSummary } from '../meta';
import { nameOf, playRun, type NodeTime, type RunOut } from '../play';
import { pilotKey, pilotLabel, type Pilot } from '../profile';
import { flagRow, judge, num, share, table, type FlagRow } from '../table';
import { CURVE, NODE_SECONDS, RUN_COMBAT_MINUTES, RUN_WIN_MINUTES } from '../targets';

const HUMAN_SEEDS = 16;
const OTHER_SEEDS = 8;
/** 굴 없이 깊이만 올려 보는 줄 (깊이가 얼마나 어렵게 하는가). 첫째 손만 */
const BARE_DEPTHS = [10, 20];
/** 판 하나에 주는 싸움 시간(초). 넘기면 그만두고 "시간이 다 됐다"로 적는다 */
const MAX_SECONDS = 90 * 60;
const DEPTH_MAX = 20;

export interface RunJobArgs {
  hours: number;
  depth: number;
  pilot: Pilot;
  seed: string;
}

export type RunRow = Omit<RunOut, 'snaps'> & RunJobArgs;

export function runJob(a: RunJobArgs): RunRow {
  const r = playRun({ seed: a.seed, pilot: a.pilot, depth: a.depth, hours: a.hours, maxSeconds: MAX_SECONDS });
  return { won: r.won, timedOut: r.timedOut, act: r.act, where: r.where, time: r.time, level: r.level, killedBy: r.killedBy, nodes: r.nodes, ...a };
}

interface Cell {
  hours: number;
  depth: number;
  pilot: Pilot;
  runs: RunRow[];
}

const mean = (xs: number[]): number => (xs.length === 0 ? NaN : xs.reduce((a, b) => a + b, 0) / xs.length);
function clock(s: number): string {
  if (!Number.isFinite(s)) return '—';
  const t = Math.round(s);
  return `${Math.floor(t / 60)}분 ${String(t % 60).padStart(2, '0')}초`;
}

function counts<T extends string>(xs: T[]): Array<[T, number]> {
  const m = new Map<T, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}

export function seedsFor(p: Pilot, quick: boolean, override?: number): number {
  if (quick) return 1;
  if (override !== undefined) return override;
  return p === 'human' ? HUMAN_SEEDS : OTHER_SEEDS;
}

export function runPlan(quick: boolean, only: string[] | undefined, pilots: Pilot[], seedsOverride?: number): RunJobArgs[] {
  const out: RunJobArgs[] = [];
  const hands = quick ? pilots.slice(0, 1) : pilots;
  for (const c of CURVE) {
    if (only !== undefined && !only.includes(String(c.hours))) continue;
    for (const depth of [c.depth, c.depth + 2]) {
      if (depth > DEPTH_MAX) continue;
      for (const pilot of hands) for (let s = 0; s < seedsFor(pilot, quick, seedsOverride); s++) out.push({ hours: c.hours, depth, pilot, seed: `balance-run-${s + 1}` });
    }
    if (c.hours === 0 && !quick) {
      const pilot = hands[0];
      for (const depth of BARE_DEPTHS) for (let s = 0; s < seedsFor(pilot, quick, seedsOverride); s++) out.push({ hours: 0, depth, pilot, seed: `balance-run-${s + 1}` });
    }
  }
  return out;
}

const OBJ: Record<string, string> = { purge: '섬멸', survive: '버티기', silence: '울음 끊기', hunt: '사냥', boss: '우두머리' };

/** 길목 싸움의 길이: 경 × 목표, 다 걷은 싸움(쓰러진 싸움은 빼고)의 평균 초와 그 수 */
function nodeTable(rows: RunRow[]): { md: string; purge: Array<number | null> } {
  const all: NodeTime[] = rows.flatMap((r) => r.nodes.filter((n) => !n.lost));
  const objs = ['purge', 'survive', 'silence', 'hunt', 'boss'];
  const out: string[][] = [];
  const purge: Array<number | null> = [];
  for (let act = 1; act <= 5; act++) {
    const at = all.filter((n) => n.act === act);
    const cells = objs.map((o) => {
      const xs = at.filter((n) => (o === 'boss' ? n.kind === 'boss' : n.kind !== 'boss' && n.objective === o)).map((n) => n.time);
      return xs;
    });
    purge.push(cells[0].length > 0 ? mean(cells[0]) : null);
    const runsHere = rows.filter((r) => r.nodes.some((n) => n.act === act)).length;
    const fights = at.length / Math.max(1, runsHere);
    const total = at.reduce((a, n) => a + n.time, 0) / Math.max(1, runsHere);
    out.push([`${act}경`, ...cells.map((xs) => (xs.length > 0 ? `${num(mean(xs), 0)} (${xs.length})` : '—')), num(fights), clock(total)]);
  }
  return { md: table(['경', ...objs.map((o) => `${OBJ[o]} 초 (수)`), '판마다 싸움 수', '판마다 싸움 시간'], out), purge };
}

export function runTables(rows: RunRow[], pilots: Pilot[], seedsOverride?: number): SectionOut {
  const head = pilots[0];
  const cells: Cell[] = [];
  for (const r of rows) {
    let c = cells.find((x) => x.hours === r.hours && x.depth === r.depth && x.pilot === r.pilot);
    if (c === undefined) {
      c = { hours: r.hours, depth: r.depth, pilot: r.pilot, runs: [] };
      cells.push(c);
    }
    c.runs.push(r);
  }
  const flags: FlagRow[] = [];
  const main: string[][] = [];
  const curve: string[][] = [];
  for (const c of cells) {
    const n = c.runs.length;
    const wins = c.runs.filter((r) => r.won).length;
    const lost = c.runs.filter((r) => !r.won && !r.timedOut);
    const far = Math.max(...c.runs.map((r) => r.act));
    const stop = counts(lost.map((r) => `${r.act}경`))
      .map(([k, v]) => `${k} ${v}`)
      .join(', ');
    const killers = counts(lost.map((r) => (r.killedBy === null ? '적히지 않음' : nameOf(r.killedBy))))
      .slice(0, 3)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ');
    const timeouts = c.runs.filter((r) => r.timedOut).length;
    main.push([
      String(c.hours),
      String(c.depth),
      pilotKey(c.pilot),
      `${wins}/${n}`,
      `${far}경`,
      num(mean(c.runs.map((r) => r.act))),
      num(mean(c.runs.map((r) => r.level))),
      clock(mean(c.runs.filter((r) => r.won).map((r) => r.time))),
      clock(mean(lost.map((r) => r.time))),
      stop === '' ? '—' : stop,
      killers === '' ? '—' : killers,
      timeouts > 0 ? String(timeouts) : '—',
    ]);
  }
  // 곡선: 첫째 손의 이긴 몫을 바람과 견준다. 다른 손은 견주지 않고 곁에 적는다
  const others = pilots.slice(1);
  for (const p of CURVE) {
    const at = (d: number, pilot: Pilot): Cell | undefined => cells.find((c) => c.hours === p.hours && c.depth === d && c.pilot === pilot);
    const a = at(p.depth, head);
    const b = at(p.depth + 2, head);
    if (a === undefined) continue;
    const rate = (c: Cell | undefined): number | null => (c === undefined ? null : c.runs.filter((r) => r.won).length / c.runs.length);
    const ra = rate(a);
    const rb = rate(b);
    const ja = judge(ra, { range: p.win });
    const jb = judge(rb, { range: p.winPlus2 });
    const lost = a.runs.filter((r) => !r.won && !r.timedOut);
    // 다 이겼으면 끝까지 간 것(6경)으로 본다
    const stopMean = lost.length > 0 ? mean(lost.map((r) => r.act)) : ra === 1 ? 6 : null;
    const js = p.stopAct !== undefined ? judge(stopMean, { range: p.stopAct }) : null;
    const wonTime = mean(a.runs.filter((r) => r.won).map((r) => r.time / 60));
    curve.push([
      `${p.hours}시간`,
      String(p.depth),
      ra === null ? '—' : share(ra),
      `${share(p.win[0])}–${share(p.win[1])}`,
      ja.flag,
      rb === null ? '—' : share(rb),
      `${share(p.winPlus2[0])}–${share(p.winPlus2[1])}`,
      jb.flag,
      js === null ? '—' : `${num(stopMean)} (${js.plan}) ${js.flag}`,
      num(mean(a.runs.map((r) => r.act))),
      Number.isFinite(wonTime) ? `${num(wonTime)}분` : '—',
      ...others.map((o) => {
        const oa = rate(at(p.depth, o));
        const ob = rate(at(p.depth + 2, o));
        return `${oa === null ? '—' : share(oa)} / ${ob === null ? '—' : share(ob)}`;
      }),
      p.note === '' ? '—' : p.note,
    ]);
    flags.push({ ...flagRow('판', `${p.hours}시간 깊이 ${p.depth} 이긴 몫`, ra === null ? null : ra * 100, { range: [p.win[0] * 100, p.win[1] * 100] }, '%') });
    if (rb !== null) flags.push(flagRow('판', `${p.hours}시간 깊이 ${p.depth + 2} 이긴 몫`, rb * 100, { range: [p.winPlus2[0] * 100, p.winPlus2[1] * 100] }, '%'));
    if (p.stopAct !== undefined) flags.push(flagRow('판', `${p.hours}시간 진 판이 멈춘 경`, stopMean, { range: p.stopAct }, '경'));
  }
  // 이긴 판의 싸움 시간: 첫째 손, 곡선의 제 깊이에서 이긴 판 전부
  const mainCells = rows.filter((r) => r.pilot === head && r.won && CURVE.some((c) => c.hours === r.hours && c.depth === r.depth));
  const winLen = mainCells.length > 0 ? mean(mainCells.map((r) => r.time / 60)) : null;
  flags.push(flagRow('판', '이긴 판의 싸움 시간 (제 깊이, 설계는 싸움만)', winLen, { range: RUN_COMBAT_MINUTES }, '분'));
  // 길목 싸움의 길이: 첫째 손, 곡선의 제 깊이에서 돈 판 전부
  const nodeRows = rows.filter((r) => r.pilot === head && CURVE.some((c) => c.hours === r.hours && c.depth === r.depth));
  const nodes = nodeTable(nodeRows);
  nodes.purge.forEach((v, i) => flags.push(flagRow('판', `${i + 1}경 섬멸 길목 하나`, v, { range: NODE_SECONDS }, '초')));
  const metas = CURVE.filter((c) => rows.some((r) => r.hours === c.hours)).map((c) => {
    const m = metaAt(c.hours);
    return [`${c.hours}`, `${m.spent.feathers} / ${m.spent.eggs}`, String(m.accountLevel), String(m.unlocked.length), m.perks.length > 0 ? m.perks.join(', ') : '—', metaSummary(m)];
  });
  const seedNote = pilots.map((p) => `${pilotLabel(p)} ${seedsFor(p, false, seedsOverride)}`).join(' · ');
  const md = [
    `손: ${pilots.map(pilotLabel).join(' · ')} (첫째가 표시를 단다). 족제비로 판을 끝까지 돈다. 씨앗 ${seedNote}개(--seeds 로 바꾼다, --quick 은 1개), 판마다 싸움 시간 ${MAX_SECONDS / 60}분까지.`,
    `판 길이는 싸움 시간만 센다(판의 시계는 싸움 동안만 간다). 설계서(meta.md §0)의 ${RUN_WIN_MINUTES}분은 지도 · 고르기 · 장터를 다 넣은 판 전체이고, 그 가운데 싸움은 ${RUN_COMBAT_MINUTES[0]}–${RUN_COMBAT_MINUTES[1]}분이다.`,
    '',
    '굴의 상태 (meta.ts: meta.md §0 누계로 살림을 싼 것부터 산다):',
    '',
    table(['시간', '쓴 깃털 / 알', '밤눈', '풀린 것', '살림 효과', '살림'], metas),
    '',
    table(['시간', '깊이', '손', '이김', '가장 멀리', '평균 경', '평균 단계', '이긴 판 싸움 시간', '진 판 싸움 시간', '진 경', '누구에게', '시간 끝'], main),
    '',
    `곡선 (${pilotLabel(head)}): 이긴 몫이 바라는 범위 안인가.${others.length > 0 ? ` ${others.map(pilotLabel).join(' · ')} 칸은 제 깊이 / +2 의 이긴 몫(견주지 않는다).` : ''}`,
    '',
    table(['놀이 시간', '깊이', '이김', '바람', '표시', '깊이 +2 이김', '바람', '표시', '진 판이 멈춘 경 (바람)', '평균 경', '이긴 판 싸움', ...others.map(pilotLabel), '덧말'], curve),
    '',
    `길목 싸움 하나의 길이 (${pilotLabel(head)}, 곡선의 제 깊이에서 돈 판, 쓰러진 싸움은 뺌). 섬멸은 ${NODE_SECONDS[0]}–${NODE_SECONDS[1]}초를 겨눈다.`,
    '',
    nodes.md,
    '',
    `- 이긴 판의 평균 싸움 시간 (${pilotLabel(head)}, 곡선의 제 깊이): ${winLen === null ? '—' : `${num(winLen)}분`} (겨눔 ${RUN_COMBAT_MINUTES[0]}–${RUN_COMBAT_MINUTES[1]}분).`,
    '- 진 판이 멈춘 경: 다 이겼으면 6 으로 적는다(끝까지 갔다).',
    `- 0시간 깊이 ${BARE_DEPTHS.join(' · ')} 줄은 굴 없이 깊이만 올린 것이다(곡선에는 넣지 않는다). 깊이가 얼마나 막는지 본다. 첫째 손만.`,
    '- 누구에게 "적히지 않음": 판이 쓰러뜨린 닭을 적지 않은 것(거짓 새벽 · 터의 장판 따위).',
  ].join('\n');
  return { md, flags };
}

export const runsSection: Section = {
  id: 'runs',
  title: '6. 판 (진행 곡선)',
  async run(ctx: SectionCtx) {
    const plan = runPlan(ctx.quick, ctx.only, ctx.pilots, ctx.seeds);
    let done = 0;
    const rows = await ctx.pool.map<RunRow>('run', plan, () => {
      done++;
      if (done % 10 === 0 || done === plan.length) ctx.log(`판 ${done}/${plan.length}`);
    });
    return runTables(rows, ctx.quick ? ctx.pilots.slice(0, 1) : ctx.pilots, ctx.seeds);
  },
};
