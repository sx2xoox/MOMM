/**
 * 일꾼이 하는 일의 이름표. 일꾼(worker.ts)과 이 자리 실행(pool.ts, 일꾼 0)이 함께 쓴다.
 * 일은 인자만 보고 같은 답을 내야 한다(누가 언제 돌리든 표가 같게).
 */
import { loadContent } from './content';
import { probeJob } from './fair';
import { fightJob } from './sections/bosses';
import { cardJob, comboJob, sakJob, setJob } from './sections/cards';
import { guestJob } from './sections/guests';
import { dancerJob, echoJob, godoriJob, hoopJob } from './sections/suspects';
import { registerProbes } from './probe';
import { runJob as playJob } from './sections/runs';
import { skillJob } from './sections/skills';
import { weaponJob } from './sections/weapons';

const JOBS: Record<string, (args: never) => unknown> = {
  weapon: weaponJob,
  skill: skillJob,
  run: playJob,
  probe: probeJob,
  fight: fightJob,
  guest: guestJob,
  card: cardJob,
  set: setJob,
  combo: comboJob,
  sak: sakJob,
  hoop: hoopJob,
  dancers: dancerJob,
  echo: echoJob,
  godori: godoriJob,
};

let ready: Promise<void> | null = null;

export async function runJob(fn: string, args: unknown): Promise<unknown> {
  if (ready === null) ready = loadContent().then(registerProbes);
  await ready;
  const job = JOBS[fn];
  if (job === undefined) throw new Error(`[balance] 그런 일은 없다: ${fn}`);
  return (job as (a: unknown) => unknown)(args);
}
