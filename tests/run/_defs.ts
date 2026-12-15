/**
 * 판 진행 층 시험 전용 콘텐츠. 실제 콘텐츠(src/content)가 바뀌어도 이 시험들이 흔들리지 않게,
 * 숫자가 단순한 것들을 따로 등록한다. id 는 전부 'r.' 으로 시작한다.
 *
 *  경 다섯(r.act1..5) · 우두머리 여섯 + 끝 우두머리(cheotdak) · 패 13장(급마다) · 재주 6 · 연장 3 ·
 *  사건 7 · 이야기 5 · 깊이 2 · 변덕 2
 */
import {
  defineBiome,
  defineBoss,
  defineCard,
  defineCharacter,
  defineEnemy,
  defineEvent,
  defineMutator,
  defineProjectile,
  defineSet,
  defineSkill,
  defineStory,
  defineWeapon,
} from '@/sim/registry';
import type { InputFrame } from '@/input/types';
import type { ChickenLook } from '@/render/look';
import { Run, pilotStep } from '@/sim/run';
import type { RunHooks } from '@/sim/run';
import { killAll } from '@/sim/testkit';
import type { CardRank, MapNode, RunConfig, StatMod, Suit } from '@/sim/types';

const LOOK: ChickenLook = { body: 'hen', size: 28, palette: { body: '#c8b79a' } };
const ICON = { motif: 'test' };
const T = (ko: string): { ko: string } => ({ ko });
const LEVELS = [{ desc: T('둘') }, { desc: T('셋') }, { desc: T('넷') }, { desc: T('다섯') }] as [
  { desc: { ko: string } },
  { desc: { ko: string } },
  { desc: { ko: string } },
  { desc: { ko: string } },
];

defineProjectile({ id: 'r.shot', look: { shape: 'orb' }, radius: 4, motion: { kind: 'linear' } });

// ── 연장 · 재주 ─────────────────────────────────────────────────────────────
function weapon(id: string, extra: { awaken?: string; unlock?: string } = {}): void {
  defineWeapon({
    id,
    name: T('시험 연장'),
    desc: T('한 발.'),
    element: 'phys',
    icon: ICON,
    held: 'test',
    rate: 5,
    levels: LEVELS,
    awaken: extra.awaken === undefined ? undefined : { requires: extra.awaken, name: T('깨어난 연장'), desc: T('더 세다.') },
    unlock: extra.unlock,
    fire(ctx, ev) {
      ctx.shoot({ proj: 'r.shot', angle: ev.angle, speed: 640, damage: 9 + 3 * ctx.level, range: 520 });
    },
  });
}
weapon('r.gun', { awaken: 'r.pi1' });
weapon('r.bow');
weapon('r.sealed', { unlock: '잠긴 연장' });

function skill(id: string, extra: { awaken?: string; unlock?: string } = {}): void {
  defineSkill({
    id,
    name: T('시험 재주'),
    desc: T('둘레를 친다.'),
    element: 'moon',
    icon: ICON,
    cooldown: 3,
    levels: LEVELS,
    awaken: extra.awaken === undefined ? undefined : { requires: extra.awaken, name: T('깨어난 재주'), desc: T('더 넓다.') },
    unlock: extra.unlock,
    cast(ctx) {
      ctx.hitCircle(ctx.player.x, ctx.player.y, 110, { damage: 6 * ctx.level, element: 'moon' });
    },
  });
}
skill('r.s1', { awaken: 'r.kkut1' });
skill('r.s2');
skill('r.s3');
skill('r.s4');
skill('r.s5');
skill('r.sSealed', { unlock: '잠긴 재주' });

// ── 패 · 족보 ───────────────────────────────────────────────────────────────
function card(id: string, rank: CardRank, suit: Suit, mods: (n: number) => StatMod[], extra: { maxStacks?: number; unlock?: string; special?: boolean } = {}): void {
  defineCard({ id, name: T('시험 패'), desc: T('조금 세진다.'), suit, rank, icon: ICON, mods, ...extra });
}
card('r.pi1', 'pi', 'fire', (n) => [{ stat: 'damage', pct: 0.06 * n }]);
card('r.pi2', 'pi', 'frost', (n) => [{ stat: 'maxHp', add: 8 * n }]);
card('r.pi3', 'pi', 'luck', (n) => [{ stat: 'fireRate', pct: 0.05 * n }]);
card('r.pi4', 'pi', 'wind', (n) => [{ stat: 'moveSpeed', pct: 0.03 * n }]);
card('r.tti1', 'tti', 'fire', (n) => [{ stat: 'damage', pct: 0.1 * n }]);
card('r.tti2', 'tti', 'frost', (n) => [{ stat: 'armor', add: n }]);
card('r.tti3', 'tti', 'luck', (n) => [{ stat: 'luck', add: 0.2 * n }]);
card('r.kkut1', 'kkut', 'moon', (n) => [{ stat: 'skillPower', pct: 0.2 * n }]);
card('r.kkut2', 'kkut', 'fire', (n) => [{ stat: 'critChance', add: 0.08 * n }]);
card('r.gwang1', 'gwang', 'moon', () => [{ stat: 'damage', pct: 0.3 }]);
card('r.gwang2', 'gwang', 'luck', () => [{ stat: 'rerolls', add: 1 }]);
/** 고르기에 나오지 않는 패 (사건 전용) */
card('r.rare', 'kkut', 'shadow', () => [{ stat: 'damage', pct: 0.2 }], { special: true });
/** 조건을 채워야 풀리는 패 */
card('r.sealed', 'pi', 'shadow', (n) => [{ stat: 'damage', pct: 0.01 * n }], { unlock: '잠긴 패' });
/** 재주 칸을 하나 더 주는 족보 — 이어하기에서 다섯째 재주가 떨어지지 않는지 본다 */
defineSet({ id: 'r.five', name: T('다섯 손'), desc: T('재주 칸이 하나 는다.'), need: { cards: ['r.pi4', 'r.tti2'] }, mods: [{ stat: 'skillSlots', add: 1 }] });

// ── 밤손님 ──────────────────────────────────────────────────────────────────
defineCharacter({
  id: 'r.char',
  name: T('시험 손님'),
  epithet: T('시험용'),
  blurb: [T('시험한다.')],
  rig: 'test',
  base: { maxHp: 100, moveSpeed: 200 },
  weapon: 'r.gun',
  passive: { name: T('없음'), desc: T('없다.') },
  active: { name: T('막'), desc: T('보호막을 두른다.'), cooldown: 6, icon: ICON, cast: (ctx) => ctx.addShield(15) },
  dash: { dist: 120, time: 0.2, iframes: 0.3, cooldown: 1, charges: 1 },
});

// ── 닭 · 경 · 우두머리 ──────────────────────────────────────────────────────
const base = { blurb: T('시험용 닭이다.'), look: LOOK, radius: 12 };
defineEnemy({ ...base, id: 'r.leader', name: T('앞닭'), tier: 'grunt', hp: 40, speed: 50, touch: 6, xp: 3, move: { kind: 'chase' } });
defineEnemy({ ...base, id: 'r.minion', name: T('뒷닭'), tier: 'fodder', hp: 12, speed: 60, touch: 4, xp: 1, radius: 9, move: { kind: 'chase' } });
defineEnemy({ ...base, id: 'r.elite', name: T('큰닭'), tier: 'elite', hp: 260, speed: 40, touch: 8, xp: 20, radius: 20, move: { kind: 'chase' } });

function boss(id: string, act: 0 | 1 | 2 | 3 | 4 | 5, extra: { unlock?: string } = {}): void {
  defineBoss({
    id,
    name: T('시험 우두머리'),
    title: T('시험의 문지기'),
    act,
    look: { ...LOOK, size: 110 },
    hp: 600,
    speed: 40,
    radius: 36,
    touch: 8,
    bar: { paper: '#eee', ink: '#a00', seal: '試', edge: 'ink' },
    phases: [
      {
        until: 0,
        patterns: [
          {
            id: 'ring',
            *run(ctx) {
              yield* ctx.patternAndWait({ shape: 'ring', proj: 'r.shot', count: 8, speed: 140, damage: 6 });
            },
          },
        ],
        rest: [0.6, 0.9],
        move: { kind: 'static' },
      },
    ],
    intro: [T('시험이 시작된다.')],
    blurb: T('시험용 우두머리다.'),
    ...extra,
  });
}
boss('r.boss1', 1);
boss('r.boss1b', 1);
boss('r.boss2', 2);
boss('r.boss3', 3);
boss('r.boss4', 4);
boss('r.boss5', 5);
/** 끝 우두머리: 오경의 우두머리 뒤에 선다 */
boss('cheotdak', 5);
/** 어느 경에도 속하지 않는 숨은 우두머리: 풀려야 나온다 */
boss('r.hidden', 0, { unlock: '숨은 우두머리' });

for (let act = 1; act <= 5; act++) {
  defineBiome({
    id: `r.act${act}`,
    act,
    name: T('시험 마당'),
    place: T('시험장'),
    ground: 'test',
    ambient: { night: '#000', fog: '#111', light: '#fff' },
    props: [],
    spawns: [
      { enemy: 'r.leader', cost: 3, weight: 1 },
      { enemy: 'r.minion', cost: 1, weight: 1, role: 'minion' },
    ],
    elites: ['r.elite'],
    bosses: act === 1 ? ['r.boss1', 'r.boss1b'] : [`r.boss${act}`],
    arena: { w: [1200, 1200], h: [900, 900] },
    jangdan: 0,
  });
}

// ── 사건 ────────────────────────────────────────────────────────────────────
const ev = { icon: ICON, body: [T('길목에 무엇인가 있다.')] };
defineEvent({
  ...ev,
  id: 'r.well',
  title: T('우물'),
  choices: [
    { label: T('마신다'), outcome: [{ type: 'heal', pct: 0.3 }], after: T('물이 차다.') },
    { label: T('동전을 건진다'), outcome: [{ type: 'coins', add: 30 }, { type: 'hurt', pct: 0.1 }] },
  ],
});
defineEvent({
  ...ev,
  id: 'r.peddler',
  title: T('방물장수'),
  choices: [
    { label: T('산다'), cost: 20, outcome: [{ type: 'card', rank: 'tti' }] },
    { label: T('지나친다'), outcome: [] },
  ],
});
defineEvent({
  ...ev,
  id: 'r.toll',
  title: T('통행세'),
  choices: [{ label: T('낸다'), cost: 100000, outcome: [{ type: 'maxHp', add: 10 }] }],
});
defineEvent({
  ...ev,
  id: 'r.ambush',
  title: T('덫'),
  choices: [
    { label: T('맞선다'), outcome: [{ type: 'fight', elite: true }, { type: 'feathers', add: 5 }] },
    { label: T('돌아간다'), outcome: [{ type: 'hurt', pct: 0.05 }] },
  ],
});
defineEvent({
  ...ev,
  id: 'r.shrine',
  title: T('서낭당'),
  choices: [
    {
      label: T('빈다'),
      outcome: [
        { type: 'maxHp', add: 12 },
        { type: 'mods', mods: [{ stat: 'damage', pct: 0.1 }], note: T('서낭의 기운') },
        { type: 'weaponUp' },
        { type: 'skillUp' },
        { type: 'card', id: 'r.rare' },
        { type: 'lore', id: 'r.lore' },
      ],
    },
    { label: T('패를 태운다'), outcome: [{ type: 'loseCard' }] },
  ],
});
defineEvent({
  ...ev,
  id: 'r.dice',
  title: T('주사위'),
  choices: [{ label: T('굴린다'), outcome: [{ type: 'chance', p: 0.5, win: [{ type: 'coins', add: 50 }], lose: [{ type: 'hurt', pct: 0.9 }, { type: 'hurt', pct: 0.9 }] }] }],
});
/** 삼경에서만 나오는 사건 */
defineEvent({ ...ev, id: 'r.late', title: T('늦은 손'), acts: [3], choices: [{ label: T('받는다'), outcome: [{ type: 'coins', add: 5 }] }] });

// ── 이야기 ──────────────────────────────────────────────────────────────────
defineStory({ id: 'r.intro', when: 'intro', lines: [T('밤이 온다.')] });
defineStory({ id: 'r.hello', when: 'char:r.char', lines: [T('손님이 온다.')] });
defineStory({ id: 'r.act1', when: 'act:1', lines: [T('초경이다.')] });
defineStory({ id: 'r.act2', when: 'act:2', lines: [T('이경이다.')] });
defineStory({ id: 'r.b1', when: 'boss:r.boss1', lines: [T('하나가 쓰러졌다.')] });
defineStory({ id: 'r.dawn1', when: 'dawn:1', lines: [T('날이 밝았다.')] });

// ── 깊이 · 변덕 ─────────────────────────────────────────────────────────────
defineMutator({ id: 'r.d1', kind: 'depth', depth: 1, name: T('깊이 하나'), desc: T('닭이 질겨진다.'), apply: (m) => void (m.enemyHp *= 1.2) });
defineMutator({ id: 'r.d3', kind: 'depth', depth: 3, name: T('깊이 셋'), desc: T('우두머리가 질겨진다.'), apply: (m) => void (m.bossHp *= 1.5) });
defineMutator({
  id: 'r.glass',
  kind: 'whim',
  bounty: 0.25,
  name: T('유리몸'),
  desc: T('체력이 절반이다.'),
  apply: (m) => void m.playerMods.push({ stat: 'maxHp', mult: 0.5 }),
});
defineMutator({
  id: 'r.stingy',
  kind: 'whim',
  bounty: 0.1,
  name: T('깍쟁이'),
  desc: T('고를 것이 준다.'),
  apply: (m) => {
    m.flags.fewerChoices = true;
    m.flags.noRestHeal = true;
    m.flags.costlyShop = true;
    m.flags.extraHunt = true;
  },
});

// ── 도우미 ──────────────────────────────────────────────────────────────────

export function config(over: Partial<RunConfig> = {}): RunConfig {
  const players = over.players ?? [{ slot: 0, name: '시험', charId: 'r.char', local: true }];
  return {
    seed: 'run-test',
    mode: 'story',
    depth: 0,
    whims: [],
    players,
    metaMods: players.map(() => []),
    perks: players.map(() => []),
    unlocked: [],
    ...over,
  };
}

export interface Trace {
  phases: string[];
  counters: Record<string, number>;
  bosses: string[];
  saves: number;
  ended: number;
}

export function tracedHooks(seen: (id: string) => boolean = () => false): { hooks: RunHooks; trace: Trace } {
  const trace: Trace = { phases: [], counters: {}, bosses: [], saves: 0, ended: 0 };
  const hooks: RunHooks = {
    phase: (p) => void trace.phases.push(p),
    counter: (key, n) => {
      trace.counters[key] = key.startsWith('max:') ? Math.max(trace.counters[key] ?? 0, n) : (trace.counters[key] ?? 0) + n;
    },
    bossIntro: (id) => void trace.bosses.push(id),
    saved: () => void trace.saves++,
    ended: () => void trace.ended++,
    seenStory: seen,
    // 함께하기의 흐름은 혼자 하는 시험에서는 들을 이가 없다
    flow: () => undefined,
  };
  return { hooks, trace };
}

const IDLE: InputFrame = { mx: 0, my: 0, aim: 0, aimDist: 200, fire: false, dash: false, skill: false, interact: false };

/**
 * 싸움을 곧바로 끝낸다: 닭이 나오는 족족 쓰러뜨리고 밤손님은 다치지 않게 둔다.
 * 세계는 진짜로 굴러가므로(무리가 나오고, 낟알이 떨어지고, 목표가 채워진다) 판 진행 층이 받는 신호는 실제와 같다.
 */
export function winFight(run: Run, maxSeconds = 240): void {
  const limit = Math.round(maxSeconds * 60);
  for (let i = 0; i < limit && (run.phase === 'combat' || run.phase === 'levelup'); i++) {
    if (run.phase === 'levelup') {
      if (!outside(run)) throw new Error('단계 올림에서 멈췄다');
      continue;
    }
    const w = run.world;
    for (const p of w.players) (p as { iframes: number }).iframes = 1;
    if (i % 6 === 0) killAll(w, 0);
    // 주울 것은 곧장 끌어온다
    for (const pk of w.pickups) pk.towardId = 0;
    run.step([IDLE]);
    w.fx.length = 0;
  }
  if (run.phase === 'combat' || run.phase === 'levelup') throw new Error(`싸움이 ${maxSeconds}초 안에 끝나지 않았다`);
}

/** 싸움 밖의 한 걸음. 남의 기기의 밤손님은 곧바로 골랐다고 친다 */
function outside(run: Run): boolean {
  if ((run.phase === 'offer' || run.phase === 'levelup') && run.offer === null && run.waitingOn.length > 0) {
    run.remoteDone(run.waitingOn[0]);
    return true;
  }
  return pilotStep(run);
}

/** 판을 끝까지(또는 maxNodes 길목까지) 돈다. 싸움은 winFight 로, 나머지는 pilot 으로 */
export function playOut(run: Run, maxNodes = Infinity): void {
  const stop = run.depth + maxNodes;
  for (let guard = 0; guard < 20000 && run.phase !== 'ended' && run.depth < stop; guard++) {
    if (run.phase === 'combat') winFight(run);
    else if (!outside(run)) throw new Error(`${run.phase} 에서 멈췄다: ${JSON.stringify(run.offer)}`);
  }
}

/** 지도에 설 때까지 싸움 밖의 일을 넘긴다 (이야기를 읽고, 고를 것을 고른다) */
export function toMap(run: Run): void {
  for (let guard = 0; guard < 2000 && run.phase !== 'map' && run.phase !== 'ended'; guard++) {
    if (run.phase === 'combat') winFight(run);
    else if (!outside(run)) throw new Error(`${run.phase} 에서 멈췄다`);
  }
}

/**
 * kind 길목을 고를 수 있게 될 때까지 판을 돈다(씨앗을 바꿔 가며). 그 길목은 아직 고르지 않은 채로 돌려준다.
 * 가는 길에는 싸움을 먼저 골라 엽전과 단계를 모은다.
 */
export function seek(seedBase: string, kind: MapNode['kind'], over: Partial<RunConfig> = {}, from = 0): { run: Run; node: MapNode; tried: number } {
  for (let i = from; i < from + 60; i++) {
    const run = Run.create(config({ seed: `${seedBase}/${i}`, ...over }), { seenStory: () => true });
    for (let guard = 0; guard < 12 && run.phase === 'map'; guard++) {
      const node = run.choices().find((n) => n.kind === kind);
      if (node) return { run, node, tried: i };
      const next = run.choices().find((n) => n.kind === 'fight') ?? run.choices()[0];
      run.pickNode(next.id);
      toMap(run);
    }
  }
  throw new Error(`${kind} 길목을 찾지 못했다`);
}

/** 사건 id 가 열린 판을 찾는다 (그 사건의 고르기가 떠 있는 채로 돌려준다). nth 로 몇 번째로 찾은 판인지 고른다 */
export function openEvent(id: string, over: Partial<RunConfig> = {}, nth = 0): Run {
  let from = 0;
  let found = 0;
  for (let i = 0; i < 200; i++) {
    const { run, node, tried } = seek(`event/${id}`, 'event', over, from);
    run.pickNode(node.id);
    const offer = run.offer;
    if (offer !== null && offer.kind === 'event' && offer.eventId === id && found++ === nth) return run;
    from = tried + 1;
  }
  throw new Error(`사건 ${id} 이 나오지 않았다`);
}

export { Run };
