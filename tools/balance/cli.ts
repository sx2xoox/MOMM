/**
 * 저울. 첫닭의 수가 함께 어떻게 노는지 진짜 시뮬레이션으로 잰다.
 *
 *   npm run balance                       구역 전부
 *   npm run balance -- weapons            한 구역 (weapons · skills · guests · cards · bosses · runs · fights · suspects)
 *   npm run balance -- runs --quick       씨앗 하나, 눈썰미 0.5 만
 *   npm run balance -- weapons --out x.md 표를 파일로도
 *   npm run balance -- weapons --only saechong,hwal   그 콘텐츠만 (구역이 받는 것만)
 *   npm run balance -- runs --threads 0   일꾼 없이 이 자리에서 (기본 3)
 *   npm run balance -- runs --human       사람 손만 (기본은 사람 + 초심 + 솜씨꾼)
 *   npm run balance -- runs --profile human,novice,expert,0.35,0.5,0.7   손을 골라서 (숫자는 봇의 눈썰미)
 *   npm run balance -- runs --seeds 16    판 구역의 씨앗 수
 *
 * 같은 커밋 · 같은 인자면 표가 글자 하나까지 같다(맨 끝 "걸린 시간" 줄만 다르다). 진행 상황은 stderr 로 나간다.
 */
import { writeFileSync } from 'node:fs';
import { loadContent } from './content';
import { Pool, MAX_THREADS } from './pool';
import { registerProbes } from './probe';
import { EXPERT_PILOT, HUMAN_PILOT, NOVICE_PILOT, parsePilot, pilotLabel, type Pilot } from './profile';
import type { Section, SectionCtx } from './section';
import { headline, type FlagRow } from './table';

export interface CliArgs {
  sections: string[];
  quick: boolean;
  out: string | null;
  threads: number;
  only?: string[];
  pilots: Pilot[];
  seeds?: number;
}

/** 손을 따로 고르지 않으면: 사람(표시를 다는 손), 초심(바닥), 솜씨꾼(천장) */
export const DEFAULT_PILOTS: Pilot[] = [HUMAN_PILOT, NOVICE_PILOT, EXPERT_PILOT];

export function parseArgs(argv: string[]): CliArgs {
  const a: CliArgs = { sections: [], quick: false, out: null, threads: MAX_THREADS, pilots: DEFAULT_PILOTS };
  for (let i = 0; i < argv.length; i++) {
    const s = argv[i];
    if (s === '--quick') a.quick = true;
    else if (s === '--out') a.out = argv[++i] ?? null;
    else if (s === '--threads') a.threads = Number(argv[++i] ?? MAX_THREADS);
    else if (s === '--only') a.only = (argv[++i] ?? '').split(',').filter((x) => x !== '');
    else if (s === '--human') a.pilots = [HUMAN_PILOT];
    else if (s === '--profile') a.pilots = (argv[++i] ?? '').split(',').filter((x) => x !== '').map(parsePilot);
    else if (s === '--seeds') a.seeds = Math.max(1, Math.floor(Number(argv[++i] ?? 1)));
    else if (s.startsWith('--')) throw new Error(`모르는 인자: ${s}`);
    else a.sections.push(s);
  }
  return a;
}

export async function allSections(): Promise<Section[]> {
  const [{ weaponsSection }, { skillsSection }, { guestsSection }, { cardsSection }, { bossesSection }, { runsSection }, { fightsSection }, { suspectsSection }] = await Promise.all([
    import('./sections/weapons'),
    import('./sections/skills'),
    import('./sections/guests'),
    import('./sections/cards'),
    import('./sections/bosses'),
    import('./sections/runs'),
    import('./sections/fights'),
    import('./sections/suspects'),
  ]);
  return [weaponsSection, skillsSection, guestsSection, cardsSection, bossesSection, runsSection, fightsSection, suspectsSection];
}

/** 구역들을 돌려 마크다운 한 덩어리를 돌려준다(걸린 시간 줄은 빼고) */
export async function runBalance(args: CliArgs, log: (s: string) => void = () => {}): Promise<{ md: string; seconds: Record<string, number> }> {
  await loadContent();
  registerProbes();
  const all = await allSections();
  const want = args.sections.length === 0 ? all : args.sections.map((id) => {
    const s = all.find((x) => x.id === id);
    if (s === undefined) throw new Error(`그런 구역은 없다: ${id} (있는 것: ${all.map((x) => x.id).join(', ')})`);
    return s;
  });
  const pool = new Pool(args.threads);
  const flags: FlagRow[] = [];
  const parts: string[] = [];
  const seconds: Record<string, number> = {};
  try {
    for (const s of want) {
      const t0 = performance.now();
      log(`[balance] ${s.title} 시작`);
      const ctx: SectionCtx = { quick: args.quick, pool, log, only: args.only, pilots: args.pilots.length > 0 ? args.pilots : DEFAULT_PILOTS, seeds: args.seeds };
      const out = await s.run(ctx);
      seconds[s.id] = (performance.now() - t0) / 1000;
      log(`[balance] ${s.title} 끝 (${seconds[s.id].toFixed(0)}초)`);
      flags.push(...out.flags);
      parts.push(`## ${s.title}\n\n${out.md}\n`);
    }
  } finally {
    await pool.close();
  }
  const head = [
    '# 첫닭 저울',
    '',
    `구역: ${want.map((s) => s.id).join(' · ')}${args.quick ? ' (--quick)' : ''}${args.only ? ` · 좁힘: ${args.only.join(',')}` : ''} · 손: ${args.pilots.map(pilotLabel).join(' · ')}`,
    '',
    '## 벗어난 것 (많이 벗어난 것부터)',
    '',
    headline(flags),
    '',
  ].join('\n');
  return { md: `${head}\n${parts.join('\n')}`, seconds };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const t0 = performance.now();
  const { md, seconds } = await runBalance(args, (s) => process.stderr.write(`${s}\n`));
  const wall = `걸린 시간: ${((performance.now() - t0) / 1000).toFixed(0)}초 (${Object.entries(seconds)
    .map(([k, v]) => `${k} ${v.toFixed(0)}초`)
    .join(' · ')})`;
  const text = `${md}\n${wall}\n`;
  process.stdout.write(text);
  if (args.out !== null) writeFileSync(args.out, text);
}

const direct = process.argv[1] !== undefined && /tools[\\/]balance[\\/]cli\.ts$/.test(process.argv[1]);
if (direct) {
  main().catch((e: unknown) => {
    process.stderr.write(`${e instanceof Error ? (e.stack ?? e.message) : String(e)}\n`);
    process.exit(1);
  });
}
