/**
 * 5. 우두머리: 진짜 우두머리 길목에서 싸운다(play.ts forcedFight).
 *  (가) 잡는 데 드는 시간: 공정한 구성(fair.ts)을 든 봇이 쓰러지지 않고(체력을 채운다) 우두머리를 정확히 겨눠 쏜다. 피하기는 봇(눈썰미 1)이 한다.
 *  (나) 손마다(기본: 사람, 솜씨꾼) · 공정한 구성 · 10시간의 굴: 이긴 몫, 걸린 시간, 잃은 체력, 가장 아프게 한 공격.
 *  (다) 초심(손에 있으면, 없으면 첫째 손) · 같은 구성 · 빈 굴(살림 · 밤눈 없음): 처음 하는 사람이 그 우두머리 앞에 섰을 때.
 *      초경 · 이경 우두머리는 초심이 가끔은(다섯에 하나 넘게) 150초 안쪽에 잡아야 한다(거의 반드시 지는 싸움이 없게).
 * 첫째 손이 이긴 싸움에서 잃은 체력은 30–70% 를 겨눈다(길기만 하고 이빨이 없는 싸움을 가린다).
 * 끝 우두머리(첫닭)와 숨은 우두머리(어미)는 오경의 끝 길목에서, 구성은 오경 우두머리 앞의 것을 쓴다.
 * 설계서(bosses.md §0)의 싸움 길이: 60–110초, 첫닭 110–150초, 어미 150–180초.
 */
import { Bosses } from '@/sim/registry';
import { fairBuilds, fairSeeds, fairTable, FAIR_HOURS, FAIR_PILOT, snapFor } from '../fair';
import { forcedFight, type FightOpts, type FightOut } from '../play';
import { NOVICE_PILOT, pilotLabel, type Pilot } from '../profile';
import type { Section, SectionCtx, SectionOut } from '../section';
import { flagRow, judge, num, share, table, type FlagRow } from '../table';
import { BOSS_HP_LOST, BOSS_TIME, BOSS_TIME_DEFAULT, BOSS_WIN_FAIR, NOVICE_EARLY_BOSS_SECONDS, NOVICE_EARLY_WIN } from '../targets';

const MAX_SECONDS = 360;

export function fightJob(o: FightOpts): FightOut {
  return forcedFight(o);
}

interface BossRow {
  id: string;
  name: string;
  act: number;
  aim: FightOut[];
  /** 손마다 (ctx.pilots 차례) */
  fair: FightOut[][];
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
    const pilots = ctx.pilots;
    const head = pilots[0];
    const freshPilot: Pilot = pilots.includes(NOVICE_PILOT) ? NOVICE_PILOT : head;
    const jobs: FightOpts[] = [];
    /** 일 하나가 어느 칸인가: 'aim' · 손 번호 · 'fresh' */
    const slot: Array<'aim' | 'fresh' | number> = [];
    for (const id of ids) {
      const act = bossAct(id);
      for (let s = 0; s < seeds; s++) {
        const build = snapFor(builds, s, act, 'boss');
        const base = { seed: `balance-boss-${s + 1}`, act, kind: { boss: id }, build, maxSeconds: MAX_SECONDS };
        jobs.push({ ...base, hours: FAIR_HOURS, pilot: 1, mode: 'aim' });
        slot.push('aim');
        pilots.forEach((pilot, k) => {
          jobs.push({ ...base, hours: FAIR_HOURS, pilot, mode: 'bot' });
          slot.push(k);
        });
        jobs.push({ ...base, hours: null, pilot: freshPilot, mode: 'bot' });
        slot.push('fresh');
      }
    }
    let done = 0;
    const outs = await ctx.pool.map<FightOut>('fight', jobs, () => {
      done++;
      if (done % 15 === 0 || done === jobs.length) ctx.log(`우두머리 싸움 ${done}/${jobs.length}`);
    });
    const rows: BossRow[] = ids.map((id) => ({ id, name: Bosses.get(id).name.ko, act: bossAct(id), aim: [], fair: pilots.map(() => []), fresh: [] }));
    for (let i = 0; i < jobs.length; i++) {
      const j = jobs[i];
      const row = rows.find((r) => 'boss' in j.kind && r.id === j.kind.boss);
      if (row === undefined) continue;
      const k = slot[i];
      if (k === 'aim') row.aim.push(outs[i]);
      else if (k === 'fresh') row.fresh.push(outs[i]);
      else row.fair[k].push(outs[i]);
    }
    const flags: FlagRow[] = [];
    const t1: string[][] = [];
    const t2: string[][] = [];
    const t3: string[][] = [];
    const wonLost = (fs: FightOut[]): number | null => {
      const w = fs.filter((f) => f.won);
      return w.length > 0 ? mean(w.map((f) => f.hpLost)) : null;
    };
    for (const r of rows) {
      const target = { range: BOSS_TIME[r.id] ?? BOSS_TIME_DEFAULT };
      const aimWon = r.aim.filter((f) => f.won);
      const ttk = aimWon.length > 0 ? mean(aimWon.map((f) => f.time)) : null;
      const jt = judge(ttk, target);
      const fairWon = r.fair[0].filter((f) => f.won);
      const fairTime = fairWon.length > 0 ? mean(fairWon.map((f) => f.time)) : null;
      const jf = judge(fairTime, target);
      const lost = wonLost(r.fair[0]);
      const jl = judge(lost === null ? null : lost * 100, { range: [BOSS_HP_LOST[0] * 100, BOSS_HP_LOST[1] * 100] });
      t1.push([r.name, `${r.act}경`, num(ttk), `${aimWon.length}/${r.aim.length}`, num(fairTime), jt.plan, jt.flag, jf.flag, lost === null ? '—' : share(lost), jl.flag]);
      flags.push(flagRow('우두머리', `${r.name} 잡는 시간 (정확히 겨눔)`, ttk, target, '초'));
      flags.push(flagRow('우두머리', `${r.name} ${pilotLabel(head)}이 이긴 싸움 길이`, fairTime, target, '초'));
      flags.push(flagRow('우두머리', `${r.name} ${pilotLabel(head)}이 이긴 싸움에서 잃은 체력`, lost === null ? null : lost * 100, { range: [BOSS_HP_LOST[0] * 100, BOSS_HP_LOST[1] * 100] }, '%'));
      // 이긴 몫: 하나도 못 이기면 위의 두 줄이 비어 표에서 사라지니 따로 단다
      flags.push(flagRow('우두머리', `${r.name} ${pilotLabel(head)} 이긴 몫`, (100 * fairWon.length) / Math.max(1, r.fair[0].length), { range: [BOSS_WIN_FAIR * 100, 100] }, '%'));
      const line = (fs: FightOut[]): string[] => {
        const won = fs.filter((f) => f.won).length;
        const wl = wonLost(fs);
        return [`${won}/${fs.length}`, num(mean(fs.map((f) => f.time))), wl === null ? '—' : share(wl)];
      };
      t2.push([r.name, ...r.fair.flatMap((fs) => line(fs))]);
      if (r.act <= 2) {
        // 처음 하는 사람(빈 굴)이 초경 · 이경 우두머리 앞에서 거의 반드시 지지 않는가, 이기면 150초 안쪽인가
        const fw = r.fresh.filter((f) => f.won);
        const who = pilotLabel(freshPilot);
        flags.push(flagRow('우두머리', `${r.name} ${who} · 빈 굴 이긴 몫`, (100 * fw.length) / Math.max(1, r.fresh.length), { range: [NOVICE_EARLY_WIN * 100, 100] }, '%'));
        flags.push(flagRow('우두머리', `${r.name} ${who} · 빈 굴 이긴 길이`, fw.length > 0 ? mean(fw.map((f) => f.time)) : null, { range: [0, NOVICE_EARLY_BOSS_SECONDS] }, '초'));
      }
      t3.push([r.name, topAttack(r.fair[0]), ...line(r.fresh), topAttack(r.fresh)]);
    }
    const md = [
      `공정한 구성: 봇(눈썰미 ${FAIR_PILOT})이 ${FAIR_HOURS}시간의 굴로 깊이 0 을 돌며 경마다 우두머리 앞에서 가졌던 구성(씨앗 ${seeds}개의 평균).`,
      '',
      fairTable(builds, 'boss'),
      '',
      `(가) 정확히 겨눔: 쓰러지지 않는 봇이 우두머리만 겨눠 쏜다. 잡는 시간 = 이긴 싸움의 평균. (나) ${pilotLabel(head)}이 이긴 싸움의 평균 길이와 그 싸움에서 잃은 체력(${share(BOSS_HP_LOST[0])}–${share(BOSS_HP_LOST[1])} 을 겨눈다). 표시는 설계 범위와 견준 것. ${pilotLabel(head)}의 이긴 몫은 ${share(BOSS_WIN_FAIR)} 이상을 겨눈다(벗어난 것 표에만 단다).`,
      '',
      table(['우두머리', '경', '잡는 시간', '잡음', `${pilotLabel(head)}이 이긴 길이`, '설계', '(가) 표시', '(나) 표시', '이긴 싸움 잃은 체력', '표시'], t1),
      '',
      `손마다 공정한 구성 + ${FAIR_HOURS}시간의 굴: 이김 · 평균 초(진 싸움 포함) · 이긴 싸움에서 잃은 체력(받은 피해 ÷ 최대 체력, 되살아남 포함).`,
      '',
      table(['우두머리', ...pilots.flatMap((p) => [`${pilotLabel(p)} 이김`, `${pilotLabel(p)} 초`, `${pilotLabel(p)} 잃은 체력`])], t2),
      '',
      `(다) ${pilotLabel(freshPilot)} · 같은 구성 · 빈 굴(살림 · 밤눈 없음). 가장 아픈 것 = 받은 피해에서 가장 큰 몫의 무늬(씨앗 평균). 초경 · 이경 우두머리는 이긴 몫 ${share(NOVICE_EARLY_WIN)} 이상, 이긴 길이 ${NOVICE_EARLY_BOSS_SECONDS}초 안쪽을 겨눈다.`,
      '',
      table(['우두머리', `(나) 가장 아픈 것`, '(다) 이김', '(다) 초', '(다) 이긴 싸움 잃은 체력', '(다) 가장 아픈 것'], t3),
      '',
      `- 싸움은 ${MAX_SECONDS}초에서 끊는다(그때까지 못 잡으면 진 것도 이긴 것도 아니다; "이김" 에 들지 않는다).`,
    ].join('\n');
    return { md, flags };
  },
};
