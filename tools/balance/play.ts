/**
 * 손(profile.ts: 사람 · 솜씨꾼 · 눈썰미 n 의 봇)이 하는 판과 억지로 세운 싸움.
 *
 *  - playRun: tests/bot 과 같은 방식으로 판 하나를 끝까지 돈다(싸움은 그 손, 싸움 밖은 pilotStep). 길목 싸움마다 길이를 적는다.
 *    hpFloor 를 주면 체력이 그 몫 아래로 내려가지 않게 채운다 — "공정한 구성"을 얻으려고 끝까지 가게 할 때 쓴다.
 *    경마다 들머리와 우두머리 앞에서 구성을 찍어 둔다.
 *  - forcedFight: 판을 열어 그 경까지 건너뛴 뒤(dev.ts ?force 와 같은 길: 앞 경의 끝 길목을 쉼터로 바꿔 지나간다)
 *    길목 하나를 바꿔 끼워(우두머리 · 사냥 · 싸움) 찍어 둔 구성으로 들어간다.
 *    그 손이 싸우거나(mode 'bot'), 맞아도 쓰러지지 않는 솜씨꾼이 우두머리를 정확히 겨눠 쏜다(mode 'aim', 잡는 데 드는 시간).
 */
import { giveCard, restoreBuild } from '@/sim';
import { Bosses, Enemies } from '@/sim/registry';
import { FINAL_BOSS, pilotStep, Run } from '@/sim/run';
import type { InputFrame } from '@/input/types';
import type { CardStack, MapNode, Player, RunPhase } from '@/sim/types';
import { botInputs } from '../bot/bot';
import { attachLedger, topOf } from './ledger';
import { metaAt, runConfig, type MetaState } from './meta';
import { guestVariant } from './probe';
import { handsFor, type Pilot } from './profile';

export const BASE_CHAR = 'jokjebi';

export interface Snap {
  act: number;
  at: 'start' | 'boss';
  level: number;
  maxHp: number;
  weapon: { defId: string; level: number; awakened: boolean };
  skills: Array<{ defId: string; level: number; awakened: boolean }>;
  cards: CardStack[];
}

/** 길목 싸움 하나의 길이 */
export interface NodeTime {
  act: number;
  kind: MapNode['kind'];
  objective: string;
  /** 싸움 시간(초) */
  time: number;
  /** 이 싸움에서 쓰러져 판이 끝났는가 */
  lost: boolean;
}

export interface RunOut {
  won: boolean;
  timedOut: boolean;
  /** 끝난 경 */
  act: number;
  /** 끝난 길목: "3경 5째 우두머리" 꼴 */
  where: string;
  time: number;
  level: number;
  killedBy: string | null;
  snaps: Snap[];
  nodes: NodeTime[];
}

const KIND: Record<MapNode['kind'], string> = { fight: '싸움', hunt: '사냥', boss: '우두머리', event: '사건', shop: '장터', rest: '쉼터', chest: '보따리' };

export function nameOf(id: string | null): string {
  if (id === null) return '—';
  return Enemies.find(id)?.name.ko ?? Bosses.find(id)?.name.ko ?? id;
}

function snapOf(run: Run, act: number, at: Snap['at']): Snap {
  const p = run.world.players[0];
  return {
    act,
    at,
    level: run.level,
    maxHp: p.maxHp,
    weapon: { defId: p.weapon.defId, level: p.weapon.level, awakened: p.weapon.awakened },
    skills: p.skills.map((s) => ({ defId: s.defId, level: s.level, awakened: s.awakened })),
    cards: p.cards.map((c) => ({ defId: c.defId, stacks: c.stacks })),
  };
}

export interface RunOpts {
  seed: string;
  /** 누가 조작하나 (profile.ts) */
  pilot: Pilot;
  depth: number;
  /** 놀이 시간(굴의 상태). null 이면 아무것도 없는 굴 */
  hours: number | null;
  maxSeconds: number;
  hpFloor?: number;
}

export function playRun(o: RunOpts): RunOut {
  const meta = o.hours === null ? null : metaAt(o.hours);
  const run = Run.create(runConfig(o.seed, o.depth, meta, BASE_CHAR));
  const frames: Array<InputFrame | null> = [];
  const hands = handsFor(o.pilot, o.seed);
  const snaps: Snap[] = [];
  const nodes: NodeTime[] = [];
  let open: NodeTime | null = null;
  let openAct = -1;
  let openNode = -1;
  let lastStart = 0;
  let lastBoss = 0;
  for (let guard = 0; guard < 50_000_000 && run.phase !== 'ended'; guard++) {
    if (run.phase === 'combat') {
      const node = run.node;
      if (node !== null && node.kind === 'boss' && lastBoss < run.act) {
        lastBoss = run.act;
        snaps.push(snapOf(run, run.act, 'boss'));
      }
      // 단계 고르기 따위로 싸움 국면을 잠깐 떠났다 와도 같은 싸움이다. 시계가 되돌거나 길목이 바뀌면 새 싸움
      const nodeId = node?.id ?? -1;
      if (open === null || openAct !== run.act || openNode !== nodeId || run.world.time < open.time) {
        open = { act: run.act, kind: node?.kind ?? 'fight', objective: run.world.combat.objective, time: 0, lost: false };
        openAct = run.act;
        openNode = nodeId;
        nodes.push(open);
      }
      hands(run.world, frames);
      run.step(frames);
      open.time = run.world.time;
      run.world.fx.length = 0;
      if (o.hpFloor !== undefined) {
        const p = run.world.players[0];
        if (p.hp > 0 && p.hp < p.maxHp * o.hpFloor) p.hp = p.maxHp * o.hpFloor;
      }
      if (run.time > o.maxSeconds) break;
      continue;
    }
    if (run.phase === 'map') open = null;
    if (run.phase === 'map' && lastStart < run.act) {
      lastStart = run.act;
      snaps.push(snapOf(run, run.act, 'start'));
    }
    if (!pilotStep(run)) throw new Error(`[balance] ${run.phase} 에서 멈췄다`);
  }
  const node = run.node;
  const where = node === null ? `${run.act}경 들머리` : `${run.act}경 ${node.col + 1}째 ${KIND[node.kind]}`;
  const timedOut = run.phase !== 'ended';
  if (timedOut) run.abandon();
  const r = run.result;
  if (r === null) throw new Error('[balance] 판이 끝났는데 결과가 없다');
  if (!r.won && !timedOut && nodes.length > 0) nodes[nodes.length - 1].lost = true;
  return { won: r.won, timedOut, act: r.act, where, time: r.time, level: r.level, killedBy: timedOut ? null : r.killedBy, snaps, nodes };
}

// ── 억지로 세운 싸움 ─────────────────────────────────────────────────────────

export type FightKind = { boss: string } | { elite: string } | { purge: true } | { silence: true };

export interface FightOpts {
  seed: string;
  act: number;
  kind: FightKind;
  /** null 이면 그 경에 처음 들어선 그대로(단계 1, 시작 구성) */
  build: Snap | null;
  hours: number | null;
  /** 누가 조작하나. mode 'aim' 이면 보지 않는다(솜씨꾼이 피하고 우두머리만 겨눈다) */
  pilot: Pilot;
  mode: 'bot' | 'aim';
  maxSeconds: number;
  /** 구성 위에 더 쥐여 줄 패 */
  extraCards?: string[];
  /** 싸움이 열린 뒤 한 번 부른다(이 자리에서 돌 때만: 일꾼에게는 함수를 넘기지 못한다). 들여다보기용 */
  onOpen?: (run: Run) => void;
}

export interface FightOut {
  won: boolean;
  died: boolean;
  time: number;
  /** 받은 피해 ÷ 최대 체력 (되살아남 포함, 1 을 넘을 수 있다) */
  hpLost: number;
  /** 가장 많이 넣은 공격: '<id>:<무늬>/<종류>' 또는 '<닭 id>/<종류>' 와 그 몫 */
  top: { key: string; share: number } | null;
  /** 싸움을 연 때 싸움터의 닭 수 (우두머리 · 정예 · 졸개) */
  crowd: number;
  /** 싸움 동안 싸움터에 닭이 가장 많았을 때 */
  peak: number;
}

/** 그 경까지 건너뛴다. 앞 경의 끝 길목을 쉼터로 바꿔 지나간다(dev.ts jumpAct 와 같다) */
function jumpAct(run: Run, act: number): void {
  const frames: Array<InputFrame | null> = [];
  for (let guard = 0; guard < 5000 && run.act < act && run.phase !== 'ended'; guard++) {
    if (run.phase === 'map') {
      const last = run.map.nodes.find((n) => n.kind === 'boss' && n.next.length === 0) ?? run.map.nodes[run.map.nodes.length - 1];
      last.kind = 'rest';
      const parent = run.map.nodes.find((n) => n.next.includes(last.id));
      if (parent !== undefined) run.map.at = parent.id;
      run.pickNode(last.id);
    } else if (run.phase === 'combat') {
      run.step(botInputs(run.world, frames, 1));
      run.world.fx.length = 0;
    } else if (!pilotStep(run)) throw new Error(`[balance] ${run.phase} 에서 멈췄다`);
  }
  for (let guard = 0; guard < 100 && run.phase !== 'map' && run.phase !== 'ended'; guard++) if (!pilotStep(run)) break;
}

/** 바꿔 끼울 길목을 고르고 그 바로 앞에 선다 */
function placeNode(run: Run, kind: FightKind): MapNode {
  const map = run.map;
  let target: MapNode | undefined;
  if ('boss' in kind) {
    const bosses = map.nodes.filter((n) => n.kind === 'boss');
    target = kind.boss === FINAL_BOSS || Bosses.get(kind.boss).act === 0 ? bosses.find((n) => n.next.length === 0) : bosses.sort((a, b) => a.col - b.col)[0];
    if (target === undefined) throw new Error('[balance] 우두머리 길목이 없다');
    target.bossId = kind.boss;
    target.bossNext = undefined;
  } else {
    target = map.nodes.filter((n) => n.kind !== 'boss' && n.col >= 1).sort((a, b) => a.col - b.col || a.row - b.row)[0];
    if (target === undefined) throw new Error('[balance] 바꿔 끼울 길목이 없다');
    if ('elite' in kind) {
      target.kind = 'hunt';
      target.eliteId = kind.elite;
    } else {
      target.kind = 'fight';
      target.objective = 'silence' in kind ? 'silence' : 'purge';
    }
  }
  const parent = map.nodes.find((n) => n.next.includes(target.id));
  if (parent !== undefined) {
    parent.visited = true;
    map.at = parent.id;
  } else map.at = -1;
  return target;
}

function dress(run: Run, b: Snap): void {
  const p = run.world.players[0];
  restoreBuild(p, b);
  const r = run as unknown as { level: number };
  if (b.level > r.level) {
    r.level = b.level;
    run.world.levelUp(b.level);
  }
  p.hp = p.maxHp;
}

export function forcedFight(o: FightOpts): FightOut {
  const meta: MetaState | null = o.hours === null ? null : metaAt(o.hours);
  const charId = guestVariant(BASE_CHAR, { logHurt: true });
  const run = Run.create(runConfig(o.seed, 0, meta, charId));
  for (let guard = 0; guard < 100 && run.phase !== 'map'; guard++) if (!pilotStep(run)) break;
  jumpAct(run, o.act);
  if (run.phase !== 'map' || run.act !== o.act) throw new Error(`[balance] ${o.act}경 지도에 서지 못했다 (${run.phase}, ${run.act}경)`);
  const node = placeNode(run, o.kind);
  if (o.build !== null) dress(run, o.build);
  const p = run.world.players[0] as Player;
  for (const c of o.extraCards ?? []) giveCard(p, c);
  p.hp = p.maxHp;
  run.pickNode(node.id);
  // pickNode 뒤의 국면은 타입이 좁혀 둔 'map' 이 아니다
  const phase = (): RunPhase => run.phase;
  for (let guard = 0; guard < 100 && phase() !== 'combat' && phase() !== 'ended'; guard++) if (!pilotStep(run)) break;
  if (phase() !== 'combat') throw new Error(`[balance] 싸움이 열리지 않았다 (${phase()})`);
  const ledger = attachLedger(run.world);
  o.onOpen?.(run);
  const frames: Array<InputFrame | null> = [];
  const hands = handsFor(o.mode === 'aim' ? 1 : o.pilot, o.seed);
  const t0 = run.world.time;
  const taken0 = p.damageTaken;
  const crowd = run.world.enemies.length;
  let peak = crowd;
  while (phase() === 'combat' && run.world.time - t0 < o.maxSeconds) {
    peak = Math.max(peak, run.world.enemies.length);
    hands(run.world, frames);
    if (o.mode === 'aim') aimAtBoss(run, frames[0]);
    run.step(frames);
    run.world.fx.length = 0;
    if (o.mode === 'aim') p.hp = p.maxHp;
  }
  const time = run.world.time - t0;
  const ended = phase() === 'ended';
  const won = ended ? (run.result?.won ?? false) : phase() !== 'combat';
  const top = topOf(ledger.hurt);
  return {
    won,
    died: ended && !won,
    time,
    hpLost: (p.damageTaken - taken0) / p.maxHp,
    top: top === null ? null : { key: top[0], share: ledger.hurtTotal > 0 ? top[1] / ledger.hurtTotal : 0 },
    crowd,
    peak,
  };
}

/** 우두머리를 정확히 겨눈다. 연장의 결대로 누르거나(모으는 연장은 다 모아 놓는다) */
function aimAtBoss(run: Run, f: InputFrame | null): void {
  if (f === null) return;
  const w = run.world;
  const p = w.players[0];
  const boss = w.getEnemy(w.combat.bossId) ?? w.nearestEnemy(p.x, p.y);
  if (boss === null) return;
  f.aim = Math.atan2(boss.y - p.y, boss.x - p.x);
  f.aimDist = Math.max(40, Math.hypot(boss.x - p.x, boss.y - p.y));
  f.fire = p.weapon.charge >= 1 ? false : true;
}
