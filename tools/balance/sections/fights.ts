/**
 * 7. 싸움: 정예 사냥과 싸움을 여는 사건.
 *  - 정예: 경(biome)마다의 정예를 그 경의 사냥 길목에서.
 *  - 사건: 고르면 싸움이 나는 사건(결과 나무 어디에든 { type: 'fight' } 가 있는 것)을 그 사건이 나오는 경마다.
 *    사건이 여는 싸움과 같은 길(이름 붙은 닭 → 그 닭 사냥, 정예 → 그 경의 정예 사냥, 나머지 → 쓸어내기 싸움)로 길목을 바꿔 끼운다.
 *    사건의 다른 결과(엽전 · 회복 · 연장 강화)는 넣지 않는다.
 *  - 울음 끊기: 경마다 울음 끊기 길목 하나(우는 닭의 체력 상한 CROWER_HP 를 보는 줄).
 *  - 공정한 구성(fair.ts)의 그 경 들머리 구성, 10시간의 굴, 첫째 손(기본 사람). 씨앗 여럿.
 *  - 손에 초심이 있으면 같은 싸움을 초심 · 빈 굴로도 든다. 초경 · 이경 싸움은 초심이 다섯에 둘은 이겨야 한다(거의 반드시 지는 싸움이 없게).
 * 서당: 단계 1 · 빈 굴로 사경 훈장 사냥에 들면 몇 초 만에 쓰러지는가(설계서가 걱정한 "5초 안팎").
 */
import { Biomes, Enemies, Events } from '@/sim/registry';
import type { EventOutcome } from '@/sim/types';
import { fairBuilds, fairSeeds, FAIR_HOURS, snapFor } from '../fair';
import { NOVICE_PILOT, pilotLabel } from '../profile';
import type { FightKind, FightOpts, FightOut } from '../play';
import type { Section, SectionCtx, SectionOut } from '../section';
import { WHO } from './bosses';
import { flagRow, num, share, table, type FlagRow } from '../table';
import { NOVICE_EARLY_WIN } from '../targets';

const MAX_SECONDS = 240;

interface FightCase {
  label: string;
  act: number;
  kind: FightKind;
  /** null: 공정한 구성 · 'fresh': 단계 1, 빈 굴 */
  start?: 'fresh';
}

function fightOf(outs: EventOutcome[]): { elite: boolean; enemy?: string } | null {
  for (const o of outs) {
    if (o.type === 'fight') return { elite: o.elite === true, enemy: o.enemy };
    if (o.type === 'chance') {
      const f = fightOf(o.win) ?? fightOf(o.lose);
      if (f !== null) return f;
    }
  }
  return null;
}

export function fightCases(only?: string[]): FightCase[] {
  const out: FightCase[] = [];
  const biomes = Biomes.all()
    .slice()
    .sort((a, b) => a.act - b.act || (a.id < b.id ? -1 : 1));
  for (const b of biomes) {
    for (const id of b.elites) {
      if (!Enemies.has(id)) continue;
      out.push({ label: `정예 ${Enemies.get(id).name.ko}`, act: b.act, kind: { elite: id } });
    }
  }
  // 같은 경 · 같은 싸움을 여는 사건은 한 줄로 묶는다(사건의 다른 결과는 넣지 않으니 싸움이 같다)
  const byFight = new Map<string, { act: number; kind: FightKind; what: string; events: string[] }>();
  for (const e of Events.all().slice().sort((a, b) => (a.id < b.id ? -1 : 1))) {
    let f: { elite: boolean; enemy?: string } | null = null;
    for (const c of e.choices) f = f ?? fightOf(c.outcome);
    if (f === null) continue;
    for (const act of e.acts ?? [1, 2, 3, 4, 5]) {
      const named = f.enemy !== undefined && Enemies.has(f.enemy) ? f.enemy : null;
      const elite = named ?? (f.elite ? (biomes.find((b) => b.act === act)?.elites[0] ?? null) : null);
      const key = `${act}/${elite ?? 'purge'}`;
      const got = byFight.get(key) ?? { act, kind: elite !== null ? { elite } : { purge: true }, what: elite !== null ? `${Enemies.get(elite).name.ko} 사냥` : '쓸어내기', events: [] };
      got.events.push(e.title.ko);
      byFight.set(key, got);
    }
  }
  for (const g of [...byFight.values()].sort((a, b) => a.act - b.act || (a.what < b.what ? -1 : 1))) {
    const same = 'elite' in g.kind ? out.find((c) => c.act === g.act && 'elite' in c.kind && 'elite' in g.kind && c.kind.elite === g.kind.elite) : undefined;
    if (same !== undefined) same.label += ` (사건: ${g.events.join(' · ')})`;
    else out.push({ label: `사건 ${g.what}: ${g.events.join(' · ')}`, act: g.act, kind: g.kind });
  }
  for (const b of biomes) if (b.act >= 1 && b.act <= 5) out.push({ label: '울음 끊기 길목', act: b.act, kind: { silence: true } });
  if (Enemies.has('hunjang')) out.push({ label: '서당 훈장, 단계 1 · 빈 굴', act: 4, kind: { elite: 'hunjang' }, start: 'fresh' });
  return only === undefined ? out : out.filter((c) => only.some((o) => c.label.includes(o)));
}

/** 장부의 열쇠('<닭 id>/<종류>')에서 닭 이름 */
function whoOf(key: string): string {
  const who = key.split('/')[0];
  const id = who.split(':')[0];
  return Enemies.find(id)?.name.ko ?? WHO[id] ?? id;
}

const mean = (xs: number[]): number => (xs.length === 0 ? NaN : xs.reduce((a, b) => a + b, 0) / xs.length);

export const fightsSection: Section = {
  id: 'fights',
  title: '7. 정예와 사건 싸움',
  async run(ctx: SectionCtx): Promise<SectionOut> {
    const builds = await fairBuilds(ctx);
    const seeds = fairSeeds(ctx.quick);
    const cases = fightCases(ctx.only);
    const jobs: FightOpts[] = [];
    const owner: number[] = [];
    const novice = ctx.pilots.includes(NOVICE_PILOT) && ctx.pilots[0] !== NOVICE_PILOT;
    /** 초심 · 빈 굴 일: 싸움 번호 (owner 와 따로 센다) */
    const nJobs: FightOpts[] = [];
    const nOwner: number[] = [];
    cases.forEach((c, ci) => {
      for (let s = 0; s < seeds; s++) {
        const fresh = c.start === 'fresh';
        jobs.push({
          seed: `balance-fight-${s + 1}`,
          act: c.act,
          kind: c.kind,
          build: fresh ? null : snapFor(builds, s, c.act, 'start'),
          hours: fresh ? null : FAIR_HOURS,
          pilot: ctx.pilots[0],
          mode: 'bot',
          maxSeconds: MAX_SECONDS,
        });
        owner.push(ci);
        if (novice && !fresh) {
          nJobs.push({ seed: `balance-fight-${s + 1}`, act: c.act, kind: c.kind, build: snapFor(builds, s, c.act, 'start'), hours: null, pilot: NOVICE_PILOT, mode: 'bot', maxSeconds: MAX_SECONDS });
          nOwner.push(ci);
        }
      }
    });
    let done = 0;
    const all = [...jobs, ...nJobs];
    const both = await ctx.pool.map<FightOut>('fight', all, () => {
      done++;
      if (done % 20 === 0 || done === all.length) ctx.log(`싸움 ${done}/${all.length}`);
    });
    const outs = both.slice(0, jobs.length);
    const nOuts = both.slice(jobs.length);
    const flags: FlagRow[] = [];
    const rows: string[][] = [];
    const notes: string[] = [];
    cases.forEach((c, ci) => {
      const fs = outs.filter((_, i) => owner[i] === ci);
      const won = fs.filter((f) => f.won);
      const died = fs.filter((f) => f.died);
      const m = new Map<string, number>();
      for (const f of fs) if (f.top !== null) m.set(f.top.key, (m.get(f.top.key) ?? 0) + f.top.share);
      const top = [...m.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
      const ns = nOuts.filter((_, i) => nOwner[i] === ci);
      const nWon = ns.filter((f) => f.won);
      const nCells = novice
        ? ns.length === 0
          ? ['—', '—', '—']
          : [`${nWon.length}/${ns.length}`, num(nWon.length > 0 ? mean(nWon.map((f) => f.time)) : null), share(mean(ns.map((f) => f.hpLost)))]
        : [];
      if (novice && ns.length > 0 && c.act <= 2) flags.push(flagRow('싸움', `${c.act}경 ${c.label} 초심 · 빈 굴 이긴 몫`, (100 * nWon.length) / ns.length, { range: [NOVICE_EARLY_WIN * 100, 100] }, '%'));
      rows.push([
        c.label,
        `${c.act}경`,
        `${won.length}/${fs.length}`,
        num(won.length > 0 ? mean(won.map((f) => f.time)) : null),
        died.length > 0 ? `${died.length} (${num(mean(died.map((f) => f.time)))}초)` : '—',
        share(mean(fs.map((f) => f.hpLost))),
        num(mean(fs.map((f) => f.peak)), 0),
        top === undefined ? '—' : `${whoOf(top[0])} ${share(top[1] / fs.length)}`,
        ...nCells,
      ]);
      if (c.start === 'fresh') {
        const t = died.length > 0 ? mean(died.map((f) => f.time)) : null;
        notes.push(`- 서당(단계 1 · 빈 굴 · 사경 훈장 사냥): ${died.length}/${fs.length} 판에서 쓰러졌다${t !== null ? `, 평균 ${num(t)}초` : ''}. 닭이 가장 많을 때 ${num(mean(fs.map((f) => f.peak)), 0)}마리.`);
      }
    });
    const md = [
      `공정한 구성(그 경 들머리, ${pilotLabel(ctx.pilots[0])} 손, ${FAIR_HOURS}시간의 굴, 씨앗 ${seeds}개)으로 싸움 하나에 든다. ${MAX_SECONDS}초에서 끊는다.`,
      '',
      table(['싸움', '경', '이김', '이긴 싸움 초', '쓰러짐 (초)', '잃은 체력', '닭이 가장 많을 때', '가장 아프게 한 닭', ...(novice ? ['초심 · 빈 굴 이김', '초심 이긴 초', '초심 잃은 체력'] : [])], rows),
      '',
      ...notes,
      '- 설계서에 싸움 하나의 길이 목표가 없어 길이에는 표시를 달지 않는다. 울음 끊기 길목은 15–25초쯤을 본다(enemies.md, 우는 닭의 체력 상한).',
      ...(novice ? [`- 초심 · 빈 굴: 같은 구성을 처음 쥔 사람(살림 · 밤눈 없음). 초경 · 이경 싸움은 이긴 몫 ${share(NOVICE_EARLY_WIN)} 이상을 겨눈다.`] : []),
    ].join('\n');
    return { md, flags };
  },
};
