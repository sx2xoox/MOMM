/**
 * 공정한 구성: 봇(눈썰미 0.5, 10시간의 굴, 깊이 0)이 판을 돌며 경마다 들머리와 우두머리 앞에서 가졌던 구성.
 * 끝까지 가야 다섯 경의 구성이 다 나오므로 체력이 50% 아래로 내려가지 않게 채운다(그래서 "봇이 이긴 판"이 아니라 "그 경에 닿은 사람"의 구성이다).
 * (조율 3차에서 30% → 50%: 오경의 한 번 쪼기가 10시간 구성의 체력 30% 를 넘어 봇이 다섯에 셋 중간에 죽었고, 그러면 앞 경의 구성이 그 경 몫으로 쓰였다)
 * 우두머리 · 싸움 구역이 함께 쓴다. 한 번 돌린 것은 이 프로세스 안에서 다시 쓴다.
 */
import { playRun, type Snap } from './play';
import type { Pilot } from './profile';
import type { SectionCtx } from './section';
import { num, table } from './table';

export const FAIR_HOURS = 10;
/** 공정한 구성을 모으는 손: 봇 눈썰미 0.5 (체력을 50% 아래로 떨어뜨리지 않으니 누가 쥐어도 구성은 거의 같다) */
export const FAIR_PILOT: Pilot = 0.5;
export const FAIR_SEEDS = 5;
const FLOOR = 0.5;

export interface ProbeArgs {
  seed: string;
}

export function probeJob(a: ProbeArgs): Snap[] {
  return playRun({ seed: a.seed, pilot: FAIR_PILOT, depth: 0, hours: FAIR_HOURS, maxSeconds: 75 * 60, hpFloor: FLOOR }).snaps;
}

/** 씨앗마다의 찍은 구성 [씨앗][…] */
const cache = new Map<number, Promise<Snap[][]>>();

export function fairSeeds(quick: boolean): number {
  return quick ? 1 : FAIR_SEEDS;
}

export function fairBuilds(ctx: SectionCtx): Promise<Snap[][]> {
  const n = fairSeeds(ctx.quick);
  let p = cache.get(n);
  if (p === undefined) {
    ctx.log(`공정한 구성: 판 ${n}개`);
    p = ctx.pool.map<Snap[]>(
      'probe',
      Array.from({ length: n }, (_, i) => ({ seed: `balance-fair-${i + 1}` })),
    );
    cache.set(n, p);
  }
  return p;
}

/** 씨앗 i 의 그 경 · 그 때의 구성 (없으면 그 앞 경의 마지막 것) */
export function snapFor(all: Snap[][], seed: number, act: number, at: Snap['at']): Snap | null {
  const snaps = all[seed % all.length] ?? [];
  const exact = snaps.find((s) => s.act === act && s.at === at);
  if (exact !== undefined) return exact;
  const before = snaps.filter((s) => s.act <= act);
  return before.length > 0 ? before[before.length - 1] : null;
}

/** 경마다 구성의 평균 표 */
export function fairTable(all: Snap[][], at: Snap['at']): string {
  const rows: string[][] = [];
  for (let act = 1; act <= 5; act++) {
    const ss = all.map((_, i) => snapFor(all, i, act, at)).filter((s): s is Snap => s !== null);
    if (ss.length === 0) continue;
    const avg = (f: (s: Snap) => number): string => num(ss.reduce((a, s) => a + f(s), 0) / ss.length);
    const awk = ss.filter((s) => s.weapon.awakened).length;
    rows.push([
      `${act}경`,
      avg((s) => s.level),
      avg((s) => s.weapon.level),
      `${awk}/${ss.length}`,
      avg((s) => s.skills.length),
      avg((s) => (s.skills.length > 0 ? s.skills.reduce((a, k) => a + k.level, 0) / s.skills.length : 0)),
      avg((s) => s.cards.reduce((a, c) => a + c.stacks, 0)),
      avg((s) => s.maxHp),
    ]);
  }
  return table(['경', '단계', '연장 단계', '연장 각성', '재주 수', '재주 평균 단계', '패 장수', '최대 체력'], rows);
}
