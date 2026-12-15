/**
 * 마크다운 표와 표시(flag).
 *
 * 표시는 잰 값과 설계서의 값을 견준 것이다.
 *  HIGH  설계서보다 허용폭 넘게 크다
 *  LOW   설계서보다 허용폭 넘게 작다
 *  OK    허용폭 안
 *  —     견줄 값이 없다
 * 허용폭은 따로 말하지 않으면 ±20% 다. 범위(lo..hi)로 적힌 목표는 그 범위 밖이면 HIGH/LOW 다.
 */
export type Flag = 'HIGH' | 'LOW' | 'OK' | '—';

/** 머리 표(headline)에 모으는 한 줄 */
export interface FlagRow {
  section: string;
  item: string;
  measured: string;
  plan: string;
  diff: string;
  flag: Flag;
  /** 벗어난 정도(정렬용). 클수록 먼저 */
  weight: number;
}

export interface Target {
  /** 한 값이면 그 값 ± tol, 범위면 [lo, hi] */
  value?: number;
  range?: [number, number];
  tol?: number;
}

export function judge(measured: number | null, target: Target | null | undefined): { flag: Flag; diff: string; plan: string; weight: number } {
  if (target === null || target === undefined || measured === null || !Number.isFinite(measured)) {
    return { flag: '—', diff: '—', plan: target ? planText(target) : '—', weight: 0 };
  }
  if (target.range !== undefined) {
    const [lo, hi] = target.range;
    const plan = `${num(lo)}–${num(hi)}`;
    if (measured > hi) return { flag: 'HIGH', diff: pct(measured, hi), plan, weight: (measured - hi) / Math.max(1e-9, Math.abs(hi)) };
    if (measured < lo) return { flag: 'LOW', diff: pct(measured, lo), plan, weight: (lo - measured) / Math.max(1e-9, Math.abs(lo)) };
    return { flag: 'OK', diff: '0%', plan, weight: 0 };
  }
  const v = target.value ?? 0;
  const tol = target.tol ?? 0.2;
  const plan = num(v);
  if (v === 0) return { flag: measured === 0 ? 'OK' : 'HIGH', diff: '—', plan, weight: measured === 0 ? 0 : 1 };
  const d = (measured - v) / Math.abs(v);
  const flag: Flag = d > tol ? 'HIGH' : d < -tol ? 'LOW' : 'OK';
  return { flag, diff: pct(measured, v), plan, weight: flag === 'OK' ? 0 : Math.abs(d) - tol };
}

function planText(t: Target): string {
  if (t.range !== undefined) return `${num(t.range[0])}–${num(t.range[1])}`;
  return t.value !== undefined ? num(t.value) : '—';
}

/** 수 하나: 소수 한 자리(10 이상은 정수에 가까우면 그대로) */
export function num(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const r = Number(v.toFixed(digits));
  return Object.is(r, -0) ? '0' : String(r);
}

export function pct(measured: number, plan: number): string {
  if (plan === 0) return '—';
  const d = Math.round(((measured - plan) / Math.abs(plan)) * 100);
  return `${d > 0 ? '+' : ''}${d}%`;
}

export function share(v: number, digits = 0): string {
  return `${(v * 100).toFixed(digits)}%`;
}

/** 마크다운 표. 칸 안의 | 는 \| 로 바꾼다 */
export function table(headers: string[], rows: string[][]): string {
  const esc = (s: string): string => s.replace(/\|/g, '\\|');
  const out = [`| ${headers.map(esc).join(' | ')} |`, `|${headers.map(() => '---').join('|')}|`];
  for (const r of rows) out.push(`| ${r.map(esc).join(' | ')} |`);
  return out.join('\n');
}

export function flagRow(section: string, item: string, measured: number | null, target: Target | null | undefined, unit = ''): FlagRow {
  const j = judge(measured, target);
  return { section, item, measured: measured === null ? '—' : `${num(measured)}${unit}`, plan: j.plan === '—' ? '—' : `${j.plan}${unit}`, diff: j.diff, flag: j.flag, weight: j.weight };
}

/** 머리 표: HIGH/LOW 만, 많이 벗어난 것부터 */
export function headline(rows: FlagRow[]): string {
  const bad = rows.filter((r) => r.flag === 'HIGH' || r.flag === 'LOW');
  bad.sort((a, b) => b.weight - a.weight || (a.section < b.section ? -1 : a.section > b.section ? 1 : a.item < b.item ? -1 : a.item > b.item ? 1 : 0));
  if (bad.length === 0) return '벗어난 것이 없다.';
  return table(
    ['구역', '무엇', '잰 값', '설계', '차이', '표시'],
    bad.map((r) => [r.section, r.item, r.measured, r.plan, r.diff, r.flag]),
  );
}
