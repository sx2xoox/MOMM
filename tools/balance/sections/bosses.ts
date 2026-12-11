/**
 * 5. 우두머리: 진짜 우두머리 길목에서 싸운다(play.ts forcedFight).
 *  (가) 잡는 데 드는 시간: 공정한 구성(fair.ts)을 든 봇이 쓰러지지 않고(체력을 채운다) 우두머리를 정확히 겨눠 쏜다. 피하기는 봇(눈썰미 1)이 한다.
 *  (나) 봇 눈썰미 0.5 · 공정한 구성 · 10시간의 굴: 이긴 몫, 걸린 시간, 잃은 체력, 가장 아프게 한 공격.
 *  (다) 같은 봇 · 같은 구성 · 빈 굴(살림 · 밤눈 없음).
 * 끝 우두머리(첫닭)와 숨은 우두머리(어미)는 오경의 끝 길목에서, 구성은 오경 우두머리 앞의 것을 쓴다.
 * 설계서(bosses.md §0)의 싸움 길이: 60–110초, 첫닭 110–150초, 어미 150–180초.
 */
import { Bosses } from '@/sim/registry';
import { fairBuilds, fairSeeds, fairTable, FAIR_CARE, FAIR_HOURS, snapFor } from '../fair';
import { forcedFight, type FightOpts, type FightOut } from '../play';
import type { Section, SectionCtx, SectionOut } from '../section';
import { flagRow, judge, num, share, table, type FlagRow } from '../table';
import { BOSS_TIME, BOSS_TIME_DEFAULT } from '../targets';

const MAX_SECONDS = 360;

export function fightJob(o: FightOpts): FightOut {
  return forcedFight(o);
}

interface BossRow {
  id: string;
  name: string;
  act: number;
  aim: FightOut[];
  fair: FightOut[];
  fresh: FightOut[];
}

/** 우두머리가 서는 경 (끝 · 숨은 우두머리는 오경) */
export function bossAct(id: string): number {
  const a = Bosses.get(id).act;
  return a === 0 ? 5 : a;
}

const mean = (xs: number[]): number => (xs.length === 0 ? NaN : xs.reduce((a, b) => a + b, 0) / xs.length);

/** 장부가 닭 id 대신 적는 말 (ledger.attackName) */
export const WHO: Record<string, string> = { gone: '쓰러진 닭이 남긴 것', env: '터', body: '몸' };

/** 우두머리 무늬 이름표: 'huindak:dive/bullet' → 'dive (탄)' */
export function attackLabel(key: string): string {
  const [who, kind] = key.split('/');
  const KINDS: Record<string, string> = { touch: '몸', bullet: '탄', zone: '장판', strike: '내려침', dawn: '새벽' };
  const pat = who.includes(':') ? who.slice(who.indexOf(':') + 1) : who;
  return `${WHO[pat] ?? pat} (${KINDS[kind] ?? kind})`;
}

function topAttack(fs: FightOut[]): string {
  const m = new Map<string, number>();
  for (const f of fs) if (f.top !== null) m.set(f.top.key, (m.get(f.top.key) ?? 0) + f.top.share);
  const best = [...m.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  return best === undefined ? '—' : `${attackLabel(best[0])} ${share(best[1] / fs.length)}`;
}

export const bossesSection: Section = {
  id: 'bosses',
  title: '5. 우두머리',
  async run(ctx: SectionCtx): Promise<SectionOut> {
    const builds = await fairBuilds(ctx);
    const seeds = fairSeeds(ctx.quick);
    const ids = Bosses.ids()
      .filter((id) => ctx.only === undefined || ctx.only.includes(id))
      .sort((a, b) => bossAct(a) - bossAct(b) || (Bosses.get(a).act === 0 ? 1 : 0) - (Bosses.get(b).act === 0 ? 1 : 0) || (a === 'cheotdak' ? 1 : 0) - (b === 'cheotdak' ? 1 : 0) || (a < b ? -1 : 1));
    const jobs: FightOpts[] = [];
    for (const id of ids) {
      const act = bossAct(id);
      for (let s = 0; s < seeds; s++) {
        const build = snapFor(builds, s, act, 'boss');
        const base = { seed: `balance-boss-${s + 1}`, act, kind: { boss: id }, build, maxSeconds: MAX_SECONDS };
        jobs.push({ ...base, hours: FAIR_HOURS, care: 1, mode: 'aim' });
        jobs.push({ ...base, hours: FAIR_HOURS, care: FAIR_CARE, mode: 'bot' });
        jobs.push({ ...base, hours: null, care: FAIR_CARE, mode: 'bot' });
      }
    }
    let done = 0;
    const outs = await ctx.pool.map<FightOut>('fight', jobs, () => {
      done++;
      if (done % 15 === 0 || done === jobs.length) ctx.log(`우두머리 싸움 ${done}/${jobs.length}`);
    });
    const rows: BossRow[] = ids.map((id) => ({ id, name: Bosses.get(id).name.ko, act: bossAct(id), aim: [], fair: [], fresh: [] }));
    for (let i = 0; i < jobs.length; i++) {
      const j = jobs[i];
      const row = rows.find((r) => 'boss' in j.kind && r.id === j.kind.boss);
      if (row === undefined) continue;
      if (j.mode === 'aim') row.aim.push(outs[i]);
      else if (j.hours !== null) row.fair.push(outs[i]);
      else row.fresh.push(outs[i]);
    }
    const flags: FlagRow[] = [];
    const t1: string[][] = [];
    const t2: string[][] = [];
    for (const r of rows) {
      const target = { range: BOSS_TIME[r.id] ?? BOSS_TIME_DEFAULT };
      const aimWon = r.aim.filter((f) => f.won);
      const ttk = aimWon.length > 0 ? mean(aimWon.map((f) => f.time)) : null;
      const jt = judge(ttk, target);
      const fairWon = r.fair.filter((f) => f.won);
      const fairTime = fairWon.length > 0 ? mean(fairWon.map((f) => f.time)) : null;
      const jf = judge(fairTime, target);
      t1.push([r.name, `${r.act}경`, num(ttk), `${aimWon.length}/${r.aim.length}`, num(fairTime), jt.plan, jt.flag, jf.flag]);
      flags.push(flagRow('우두머리', `${r.name} 잡는 시간 (정확히 겨눔)`, ttk, target, '초'));
      flags.push(flagRow('우두머리', `${r.name} 봇이 이긴 싸움 길이`, fairTime, target, '초'));
      const line = (fs: FightOut[]): string[] => {
        const won = fs.filter((f) => f.won).length;
        return [`${won}/${fs.length}`, num(mean(fs.map((f) => f.time))), share(mean(fs.map((f) => f.hpLost)))];
      };
      t2.push([r.name, ...line(r.fair), topAttack(r.fair), ...line(r.fresh), topAttack(r.fresh)]);
    }
    const md = [
      `공정한 구성: 봇(눈썰미 ${FAIR_CARE})이 ${FAIR_HOURS}시간의 굴로 깊이 0 을 돌며 경마다 우두머리 앞에서 가졌던 구성(씨앗 ${seeds}개의 평균).`,
      '',
      fairTable(builds, 'boss'),
      '',
      `(가) 정확히 겨눔: 쓰러지지 않는 봇이 우두머리만 겨눠 쏜다. 잡는 시간 = 이긴 싸움의 평균. (나) 봇 눈썰미 ${FAIR_CARE} 가 이긴 싸움의 평균 길이. 표시는 설계 범위와 견준 것.`,
      '',
      table(['우두머리', '경', '잡는 시간', '잡음', '봇이 이긴 길이', '설계', '(가) 표시', '(나) 표시'], t1),
      '',
      `(나) 공정한 구성 + ${FAIR_HOURS}시간의 굴, (다) 같은 구성 + 빈 굴. 잃은 체력 = 받은 피해 ÷ 최대 체력(되살아남 포함). 가장 아픈 것 = 받은 피해에서 가장 큰 몫의 무늬(씨앗 평균).`,
      '',
      table(['우두머리', '(나) 이김', '(나) 초', '(나) 잃은 체력', '(나) 가장 아픈 것', '(다) 이김', '(다) 초', '(다) 잃은 체력', '(다) 가장 아픈 것'], t2),
      '',
      `- 싸움은 ${MAX_SECONDS}초에서 끊는다(그때까지 못 잡으면 진 것도 이긴 것도 아니다; "이김" 에 들지 않는다).`,
    ].join('\n');
    return { md, flags };
  },
};
