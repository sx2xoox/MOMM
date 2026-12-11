/**
 * 6. 판: 놀이 시간마다 그 사람의 굴(meta.ts)로 봇이 판을 끝까지 돈다.
 *  - 놀이 시간 0 · 2 · 10 · 30 · 70 · 130 · 200. 그 시간에 주로 노는 깊이(meta.md §0)와 그보다 둘 깊은 곳.
 *  - 봇(tools/bot)의 눈썰미 0.35 · 0.5 · 0.7. 0.5 가 사람쯤이다(tests/bot). 견주기와 표시는 0.5 로 한다.
 *  - 씨앗 SEEDS 개. --quick 이면 씨앗 하나, 눈썰미 0.5 만.
 * 본다: 이긴 몫, 가장 멀리 간 경, 판의 길이, 진 자리와 누구에게.
 */
import type { Section, SectionCtx, SectionOut } from '../section';
import { metaAt, metaSummary } from '../meta';
import { nameOf, playRun, type RunOut } from '../play';
import { flagRow, judge, num, share, table, type FlagRow } from '../table';
import { CURVE, RUN_WIN_MINUTES } from '../targets';

const SEEDS = 8;
/** 굴 없이 깊이만 올려 보는 줄 (깊이가 얼마나 어렵게 하는가) */
const BARE_DEPTHS = [10, 20];
const CARES = [0.35, 0.5, 0.7];
const HUMAN = 0.5;
/** 판 하나에 주는 싸움 시간(초). 넘기면 그만두고 "시간이 다 됐다"로 적는다 */
const MAX_SECONDS = 75 * 60;
const DEPTH_MAX = 20;

export interface RunJobArgs {
  hours: number;
  depth: number;
  care: number;
  seed: string;
}

export type RunRow = Omit<RunOut, 'snaps'> & RunJobArgs;

export function runJob(a: RunJobArgs): RunRow {
  const r = playRun({ seed: a.seed, care: a.care, depth: a.depth, hours: a.hours, maxSeconds: MAX_SECONDS });
  return { won: r.won, timedOut: r.timedOut, act: r.act, where: r.where, time: r.time, level: r.level, killedBy: r.killedBy, ...a };
}

interface Cell {
  hours: number;
  depth: number;
  care: number;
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

export function runPlan(quick: boolean, only?: string[]): RunJobArgs[] {
  const out: RunJobArgs[] = [];
  const seeds = quick ? 1 : SEEDS;
  const cares = quick ? [HUMAN] : CARES;
  for (const c of CURVE) {
    if (only !== undefined && !only.includes(String(c.hours))) continue;
    for (const depth of [c.depth, c.depth + 2]) {
      if (depth > DEPTH_MAX) continue;
      for (const care of cares) for (let s = 0; s < seeds; s++) out.push({ hours: c.hours, depth, care, seed: `balance-run-${s + 1}` });
    }
    if (c.hours === 0 && !quick) {
      for (const depth of BARE_DEPTHS) for (const care of cares) for (let s = 0; s < seeds; s++) out.push({ hours: 0, depth, care, seed: `balance-run-${s + 1}` });
    }
  }
  return out;
}

export function runTables(rows: RunRow[]): SectionOut {
  const cells: Cell[] = [];
  for (const r of rows) {
    let c = cells.find((x) => x.hours === r.hours && x.depth === r.depth && x.care === r.care);
    if (c === undefined) {
      c = { hours: r.hours, depth: r.depth, care: r.care, runs: [] };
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
      num(c.care, 2),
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
  // 곡선: 눈썰미 0.5 의 이긴 몫을 바람과 견준다
  for (const p of CURVE) {
    const at = (d: number): Cell | undefined => cells.find((c) => c.hours === p.hours && c.depth === d && c.care === HUMAN);
    const a = at(p.depth);
    const b = at(p.depth + 2);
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
      p.note === '' ? '—' : p.note,
    ]);
    flags.push({ ...flagRow('판', `${p.hours}시간 깊이 ${p.depth} 이긴 몫`, ra === null ? null : ra * 100, { range: [p.win[0] * 100, p.win[1] * 100] }, '%') });
    if (rb !== null) flags.push(flagRow('판', `${p.hours}시간 깊이 ${p.depth + 2} 이긴 몫`, rb * 100, { range: [p.winPlus2[0] * 100, p.winPlus2[1] * 100] }, '%'));
    if (p.stopAct !== undefined) flags.push(flagRow('판', `${p.hours}시간 진 판이 멈춘 경`, stopMean, { range: p.stopAct }, '경'));
  }
  // 이긴 판의 길이 (깊이 0, 눈썰미 0.5)
  const wonAtZero = rows.filter((r) => r.won && r.depth === 0 && r.care === HUMAN).map((r) => r.time / 60);
  const winLen = wonAtZero.length > 0 ? mean(wonAtZero) : null;
  // 판의 시계(run.time)는 싸움 동안만 간다. 설계서의 55분은 지도 · 고르기 · 장터 · 사건을 다 넣은 시간이라 이 값보다 길게 잡혀 있다
  flags.push(flagRow('판', '이긴 판의 싸움 시간 (깊이 0, 설계는 판 전체)', winLen, { value: RUN_WIN_MINUTES }, '분'));
  const metas = CURVE.filter((c) => rows.some((r) => r.hours === c.hours)).map((c) => {
    const m = metaAt(c.hours);
    return [`${c.hours}`, `${m.spent.feathers} / ${m.spent.eggs}`, String(m.accountLevel), String(m.unlocked.length), m.perks.length > 0 ? m.perks.join(', ') : '—', metaSummary(m)];
  });
  const md = [
    `봇(tools/bot)이 족제비로 판을 끝까지 돈다. 씨앗 ${SEEDS}개(--quick 은 1개), 판마다 싸움 시간 ${MAX_SECONDS / 60}분까지. 판 길이는 싸움 시간만 센다(판의 시계는 싸움 동안만 간다). 설계서(meta.md §0)의 ${RUN_WIN_MINUTES}분은 지도 · 고르기 · 장터를 다 넣은 판 전체다.`,
    '',
    '굴의 상태 (meta.ts: meta.md §0 누계로 살림을 싼 것부터 산다):',
    '',
    table(['시간', '쓴 깃털 / 알', '밤눈', '풀린 것', '살림 효과', '살림'], metas),
    '',
    table(['시간', '깊이', '눈썰미', '이김', '가장 멀리', '평균 경', '평균 단계', '이긴 판 싸움 시간', '진 판 싸움 시간', '진 경', '누구에게', '시간 끝'], main),
    '',
    `곡선 (눈썰미 ${HUMAN}): 이긴 몫이 바라는 범위 안인가.`,
    '',
    table(['놀이 시간', '깊이', '이김', '바람', '표시', '깊이 +2 이김', '바람', '표시', '진 판이 멈춘 경 (바람)', '덧말'], curve),
    '',
    `- 이긴 판의 평균 싸움 시간 (깊이 0, 눈썰미 ${HUMAN}): ${winLen === null ? '—' : `${num(winLen)}분`} (설계는 판 전체 ${RUN_WIN_MINUTES}분. 싸움 밖의 시간만큼 차이가 부푼다).`,
    '- 진 판이 멈춘 경: 다 이겼으면 6 으로 적는다(끝까지 갔다).',
    `- 0시간 깊이 ${BARE_DEPTHS.join(' · ')} 줄은 굴 없이 깊이만 올린 것이다(곡선에는 넣지 않는다). 깊이가 봇을 얼마나 막는지 본다.`,
    '- 누구에게 "적히지 않음": 판이 쓰러뜨린 닭을 적지 않은 것(거짓 새벽 · 터의 장판 따위).',
  ].join('\n');
  return { md, flags };
}

export const runsSection: Section = {
  id: 'runs',
  title: '6. 판 (진행 곡선)',
  async run(ctx: SectionCtx) {
    const plan = runPlan(ctx.quick, ctx.only);
    let done = 0;
    const rows = await ctx.pool.map<RunRow>('run', plan, () => {
      done++;
      if (done % 10 === 0 || done === plan.length) ctx.log(`판 ${done}/${plan.length}`);
    });
    return runTables(rows);
  },
};
