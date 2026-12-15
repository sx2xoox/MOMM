/**
 * D3 · D4 변덕 열여덟 (docs/plan/meta.md 2장 · 5.1 의 변덕 표).
 * 변덕마다 "켜면 그 판의 규칙 하나가 실제로 바뀌는가"를 엔진 위에서 켜고 끈 두 판을 견주어 본다.
 *  싸움 쪽: 재주 칸 · 메아리, 대장 둘, 낟알, 체력 · 피해, 회피 · 흘리기, 회복 · 부축, 서열, 엽전 · 걸음, 울음 · 울음 값, 닭의 걸음
 *  판 쪽: 지도의 목표 · 장 · 열 수, 우두머리 둘, 엎어 둔 패, 게임 고리의 빠르기
 * 그리고 표의 값(깃털 몫 · 여는 업적)과 0장의 셈(어려운 것을 다 켜면 깃털 ×2.8)을 맞춰 본다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { allProblems, checkContent } from '@/content/_lib/gate';
import { FixedLoop } from '@/game/loop';
import { dailyWhims } from '@/meta/runs';
import { giveCard, skillSlots } from '@/sim/build';
import { hurtPlayer } from '@/sim/damage';
import { composeFlock, NEXT_BOSS_WAIT } from '@/sim/director';
import type { SimEnemy, SimPlayer } from '@/sim/internal';
import { spawnPickup } from '@/sim/pickups';
import { Achievements, Biomes, Cards, Enemies, MetaUpgrades, Mutators, Skills } from '@/sim/registry';
import { buildRunMods, feathersFor, MAP_COLS, pilotStep, QUICK_NIGHT_PACE, Run, SHORT_MAP_COLS } from '@/sim/run';
import type { RunHooks } from '@/sim/run';
import { giveSkill, killAll, makeTestWorld, playerCtx, removeSkill, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import { DT } from '@/sim/types';
import type { Enemy, EnemyTier, MutatorDef, Player, RunConfig, RunMods, StatMod } from '@/sim/types';
import type { World } from '@/sim/world';
import { gateEnv } from './_gate';

const HARD = ['hanumul', 'dudaejang', 'algokman', 'yurisonnim', 'mukkinbalmok', 'ureumjang', 'dumeori', 'gulmeunbam', 'dwijipeunseoyeol'];
const SIDE = ['ppareunbam', 'mugeounjeondae', 'jangeomneun', 'jjalbeungyeong', 'ureumjanchi'];
const KIND = ['neugeutan', 'neongneokan', 'boreumbam', 'eopeunpae'];
const MINE = [...HARD, ...SIDE, ...KIND];

const SOURCES = import.meta.glob(
  [
    '/src/content/mutators/hanumul.ts',
    '/src/content/mutators/dudaejang.ts',
    '/src/content/mutators/algokman.ts',
    '/src/content/mutators/yurisonnim.ts',
    '/src/content/mutators/mukkinbalmok.ts',
    '/src/content/mutators/ureumjang.ts',
    '/src/content/mutators/dumeori.ts',
    '/src/content/mutators/gulmeunbam.ts',
    '/src/content/mutators/dwijipeunseoyeol.ts',
    '/src/content/mutators/ppareunbam.ts',
    '/src/content/mutators/mugeounjeondae.ts',
    '/src/content/mutators/jangeomneun.ts',
    '/src/content/mutators/jjalbeungyeong.ts',
    '/src/content/mutators/ureumjanchi.ts',
    '/src/content/mutators/neugeutan.ts',
    '/src/content/mutators/neongneokan.ts',
    '/src/content/mutators/boreumbam.ts',
    '/src/content/mutators/eopeunpae.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

// ── 도우미 ──────────────────────────────────────────────────────────────────

const sim = (e: Enemy): SimEnemy => e as SimEnemy;
const simP = (p: Player): SimPlayer => p as SimPlayer;
const ticks = (s: number): number => Math.round(s / DT);

/** 변덕을 켠 판의 수치 (깊이 0) */
const modsOf = (...whims: string[]): RunMods => buildRunMods(0, whims).mods;

/** 변덕을 켠 싸움터 하나. 밤손님(족제비)은 맞지 않게 무적을 두르고, 시작 재주(쥐불놀이)는 걷어 둔다 */
function arena(whims: string[], opts: { seed?: number; players?: number; keepSkill?: boolean } = {}): ReturnType<typeof makeTestWorld> {
  const t = makeTestWorld({ seed: opts.seed ?? 7, players: opts.players, spec: { mods: modsOf(...whims) } });
  for (const p of t.world.players) {
    simP(p).iframes = 1e9;
    if (opts.keepSkill !== true) removeSkill(p, 'jwibulnori');
  }
  return t;
}

/** 닭을 그 자리에서 쓰러뜨린다 (밤손님이 잡은 것으로) */
function fell(player: Player, e: Enemy): void {
  playerCtx(player).hit(e, { damage: 1e6, raw: true });
}

/** 싸움터에 떨어져 있는 줍는 것의 값 합 */
const lying = (w: World, kind: string): number => w.pickups.filter((p) => !p.dead && p.kind === kind).reduce((s, p) => s + p.value, 0);

const quiet: RunHooks = {
  phase: () => undefined,
  counter: () => undefined,
  bossIntro: () => undefined,
  saved: () => undefined,
  ended: () => undefined,
  seenStory: () => true,
  flow: () => undefined,
};

function runConfig(seed: string, whims: string[], metaMods: StatMod[] = []): RunConfig {
  return {
    seed,
    mode: 'story',
    depth: 0,
    whims,
    players: [{ slot: 0, name: '시험', charId: 'jokjebi', local: true }],
    metaMods: [metaMods],
    perks: [[]],
    unlocked: [],
  };
}

const newRun = (seed: string, whims: string[], metaMods: StatMod[] = []): Run => Run.create(runConfig(seed, whims, metaMods), quiet);
/** 판의 국면 (함수를 부른 뒤에도 좁혀지지 않게 따로 읽는다) */
const phaseOf = (run: Run): string => run.phase;

/**
 * 지도에서 싸움 길목 하나를 골라 들어간다. 갈 수 있는 길목에 싸움이 없으면(사건 · 장 …) 아직 밟지 않은 길목을
 * 싸움으로 바꿔 끼운다 (판에는 길목을 골라 여는 문이 없다. testkit 의 openEventNode 와 같은 수)
 */
function enterFight(run: Run): void {
  expect(run.phase).toBe('map');
  let node = run.choices().find((n) => n.kind === 'fight');
  if (node === undefined) {
    node = run.choices()[0]!;
    node.kind = 'fight';
  }
  run.pickNode(node.id);
  expect(run.phase).toBe('combat');
}

/** 든 싸움을 끝까지 몬다: 닭을 거듭 쓰러뜨리고, 단계 올림은 대신 고른다. 싸움 뒤 국면을 돌려준다 */
function clearFight(run: Run): string {
  for (let t = 0; t < ticks(240) && (phaseOf(run) === 'combat' || phaseOf(run) === 'levelup'); t++) {
    if (phaseOf(run) === 'levelup') {
      pilotStep(run);
      continue;
    }
    for (const p of run.world.players) simP(p).iframes = 1;
    if (t % 6 === 0) killAll(run.world, 0);
    for (const pk of run.world.pickups) pk.towardId = 0;
    run.step([null]);
    run.world.fx.length = 0;
  }
  return phaseOf(run);
}

const TIER: Record<EnemyTier, number> = { fodder: 0, grunt: 1, heavy: 2, elite: 3 };
/** 뒤집힌 서열의 줄 세우는 값: 급, 그다음 최대 체력 (대장이 될 수 없는 닭은 맨 뒤) */
const rankKey = (id: string): number => {
  const d = Enemies.get(id);
  return (d.noLeader === true ? 1e12 : 0) + TIER[d.tier] * 1e9 + d.hp;
};

// ── 표 ──────────────────────────────────────────────────────────────────────

/** meta.md 2장의 표와 5.1 의 변덕 표: 이름 · 깃털 몫 · 여는 업적과 그 조건 */
const TABLE: Record<string, { name: string; bounty: number; unlock: string; goal: [string, number] }> = {
  hanumul: { name: '한 우물', bounty: 0.15, unlock: 'ach.bamjigi', goal: ['wins', 1] },
  dudaejang: { name: '두 대장', bounty: 0.2, unlock: 'ach.gipi5', goal: ['max:depthWon', 5] },
  algokman: { name: '알곡만', bounty: 0.15, unlock: 'ach.byeondeok', goal: ['max:whimsWon', 3] },
  yurisonnim: { name: '유리 밤손님', bounty: 0.25, unlock: 'ach.bamjigi', goal: ['wins', 1] },
  mukkinbalmok: { name: '묶인 발목', bounty: 0.25, unlock: 'ach.gipi1', goal: ['max:depthWon', 1] },
  ureumjang: { name: '울음 장', bounty: 0.15, unlock: 'ach.keunmok', goal: ['bossCrowCuts', 25] },
  dumeori: { name: '우두머리 둘', bounty: 0.3, unlock: 'ach.gipi20', goal: ['max:depthWon', 20] },
  gulmeunbam: { name: '굶는 밤', bounty: 0.3, unlock: 'ach.gipi15', goal: ['max:depthWon', 15] },
  dwijipeunseoyeol: { name: '뒤집힌 서열', bounty: 0.05, unlock: 'ach.gipi10', goal: ['max:depthWon', 10] },
  ppareunbam: { name: '빠른 밤', bounty: 0, unlock: 'ach.gipi5', goal: ['max:depthWon', 5] },
  mugeounjeondae: { name: '무거운 전대', bounty: 0, unlock: 'ach.gipi10', goal: ['max:depthWon', 10] },
  jangeomneun: { name: '장 없는 밤', bounty: 0, unlock: 'ach.saebyeokeomneun', goal: ['max:endless', 48] },
  jjalbeungyeong: { name: '짧은 경', bounty: 0, unlock: 'ach.gipi1', goal: ['max:depthWon', 1] },
  ureumjanchi: { name: '울음 잔치', bounty: 0, unlock: 'ach.saebyeokdodun', goal: ['crowCuts', 3000] },
  neugeutan: { name: '느긋한 밤', bounty: -0.3, unlock: 'ach.bamjigi', goal: ['wins', 1] },
  neongneokan: { name: '넉넉한 밤', bounty: -0.25, unlock: 'ach.bamjigi', goal: ['wins', 1] },
  boreumbam: { name: '보름밤', bounty: -0.25, unlock: 'ach.bamjigi', goal: ['wins', 1] },
  eopeunpae: { name: '엎어 둔 패', bounty: -0.1, unlock: 'ach.bamjigi', goal: ['wins', 1] },
};

/** 더 보기 끝줄의 깃털 몫: "깃털 +15%" · "깃털 그대로" · "깃털 -30%" (빠른 밤은 "깃털 그대로. 판이 짧아진다") */
function featherLine(bounty: number): string {
  if (bounty === 0) return '깃털 그대로';
  const pct = Math.round(bounty * 100);
  return `깃털 ${pct > 0 ? '+' : '-'}${Math.abs(pct)}%`;
}

describe('변덕 열여덟: 표와 문지기', () => {
  it('정의와 소스가 문지기를 지난다 (글 길이 · 쓰지 않는 말 · 깃발 이름 · 여는 업적)', () => {
    expect(Object.keys(SOURCES).length).toBe(MINE.length);
    const check = { mutators: MINE.map((id) => Mutators.get(id)) };
    const problems = allProblems(checkContent(check, gateEnv({ sources: SOURCES })));
    expect(problems, problems.join('\n')).toEqual([]);
  });

  it('설계서의 표대로: 이름 · 갈래 · 깃털 몫 · 여는 업적(5.1 의 조건까지)', () => {
    for (const id of MINE) {
      const d: MutatorDef = Mutators.get(id);
      const row = TABLE[id]!;
      expect(d.kind, id).toBe('whim');
      expect(d.name.ko, id).toBe(row.name);
      expect(d.bounty, id).toBe(row.bounty);
      expect(d.unlock, id).toBe(row.unlock);
      const feat = Achievements.get(row.unlock);
      expect([feat.goal.counter, feat.goal.gte], `${id} 를 여는 ${row.unlock}`).toEqual(row.goal);
      // 더 보기는 3줄까지, 끝줄은 깃털 몫
      expect(d.detail!.length, id).toBeGreaterThanOrEqual(2);
      expect(d.detail!.length, id).toBeLessThanOrEqual(3);
      expect(d.detail![d.detail!.length - 1]!.ko.startsWith(featherLine(row.bounty)), id).toBe(true);
    }
    // 어려움 아홉은 +, 비킴 다섯은 0, 너그러움 넷은 −
    for (const id of HARD) expect(Mutators.get(id).bounty!).toBeGreaterThan(0);
    for (const id of SIDE) expect(Mutators.get(id).bounty).toBe(0);
    for (const id of KIND) expect(Mutators.get(id).bounty!).toBeLessThan(0);
    // 처음 밤을 지키면(밤지기) 여섯이 한꺼번에 열린다: 너그러운 넷 · 한 우물 · 유리 밤손님
    expect(MINE.filter((id) => Mutators.get(id).unlock === 'ach.bamjigi').sort()).toEqual([...KIND, 'hanumul', 'yurisonnim'].sort());
  });

  it('0장의 셈: 어려운 것을 다 켜면 깃털 ×2.8, 깊이 20 과 겹치면 이긴 판 하나가 4,000 남짓', () => {
    const hard = buildRunMods(0, HARD);
    expect(hard.bounty).toBeCloseTo(1.8, 9);
    expect(buildRunMods(0, KIND).bounty).toBeCloseTo(-0.9, 9);
    expect(buildRunMods(0, SIDE).bounty).toBe(0);
    // 이긴 판, 깊이 0: 시작 6 + 길목 207 + 우두머리 132(22 × 6) + 이김 60 = 405
    const win = { nodeFeathers: 207, bonusFeathers: 0, bossKills: 6, won: true, depth: 0, bounty: 0 };
    expect(feathersFor(win)).toBe(405);
    expect(feathersFor({ ...win, bounty: hard.bounty })).toBe(Math.round(405 * 2.8));
    const deep = feathersFor({ ...win, depth: 20, bounty: hard.bounty });
    expect(deep).toBeGreaterThan(3800);
    expect(deep).toBeLessThan(4200);
    // 너그러운 넷을 다 켜면 바닥(×0.1)에 닿는다
    expect(feathersFor({ ...win, bounty: buildRunMods(0, KIND).bounty })).toBe(Math.round(405 * 0.1));
  });

  it('오늘 밤 판은 어려운 것 하나와 비킨 것 하나를 켠다', () => {
    for (const day of ['2026-12-11', '2026-12-12', '2027-01-01']) {
      const [a, b] = dailyWhims(`daily-${day}`);
      expect(Mutators.get(a!).bounty!).toBeGreaterThan(0);
      expect(Mutators.get(b!).bounty).toBe(0);
    }
  });
});

// ── 어려움 ──────────────────────────────────────────────────────────────────

describe('한 우물 (hanumul)', () => {
  it('재주 칸이 하나뿐이다: 시작 재주를 쥐면 둘째는 들지 않는다', () => {
    const on = arena(['hanumul'], { keepSkill: true });
    expect(skillSlots(on.player)).toBe(1);
    expect(on.player.skills.map((s) => s.defId)).toEqual(['jwibulnori']);
    expect(giveSkill(on.player, 'paengichigi')).toBe(false);
    const off = arena([], { keepSkill: true });
    expect(skillSlots(off.player)).toBe(4);
    expect(giveSkill(off.player, 'paengichigi')).toBe(true);
  });

  it('재주가 0.3초 뒤 한 번 더 나가고, 재사용은 한 번만 돈다', () => {
    const cans = (whims: string[]): { at: number[]; cd: number } => {
      const { world, player } = arena(whims, { keepSkill: true });
      spawnTestEnemy(world, 'amtak', 420, 0);
      const seen = new Set<number>();
      const at: number[] = [];
      runTicks(world, ticks(2), undefined, () => {
        for (const p of world.projectiles) {
          if (p.defId !== 'p.firecan' || seen.has(p.id)) continue;
          seen.add(p.id);
          at.push(world.time);
        }
        return false;
      });
      return { at, cd: player.skills[0]!.cd };
    };
    const on = cans(['hanumul']);
    expect(on.at.length).toBe(2);
    expect(on.at[1]! - on.at[0]!).toBeCloseTo(0.3, 1);
    const off = cans([]);
    expect(off.at.length).toBe(1);
    expect(off.at[0]).toBeCloseTo(on.at[0]!, 6);
    // 메아리는 재사용을 다시 돌리지 않는다: 2초에 재는 남은 재사용이 메아리 없을 때와 같다
    expect(on.cd).toBeCloseTo(off.cd, 6);
    expect(on.cd).toBeGreaterThan(4);
  });

  it('늘 도는 재주(재사용 0)를 쥐면 대신 재주 피해 +60%', () => {
    const power = (whims: string[]): number => {
      const { world, player } = arena(whims);
      expect(giveSkill(player, 'gulleongsoe')).toBe(true);
      runTicks(world, 2);
      return player.stats.get('skillPower');
    };
    expect(power(['hanumul'])).toBeCloseTo(1.6, 9);
    expect(power([])).toBeCloseTo(1, 9);
  });
});

describe('두 대장 (dudaejang)', () => {
  it('넷 이상 무리는 대장이 둘이고, 하나가 쓰러지면 다음 서열이 빈 자리를 채운다', () => {
    const leaders = (whims: string[]): { before: number; after: number; heir: SimEnemy; downed: number } => {
      const { world, player, log } = arena(whims);
      const flock = spawnTestFlock(world, [{ enemy: 'amtak', count: 5 }], 420, 0).map(sim);
      const before = flock.filter((m) => m.leader).length;
      fell(player, flock[0]!);
      runTicks(world, 2);
      // 쓰러진 대장 곁의 무리가 굳는다
      const downed = flock.slice(1).filter((m) => (m.statuses.stun?.t ?? 0) > 0).length;
      runTicks(world, ticks(1.8));
      const after = flock.filter((m) => !m.dead && m.leader).length;
      expect(log.counters.usurps ?? 0).toBe(1);
      return { before, after, heir: flock[2]!, downed };
    };
    const on = leaders(['dudaejang']);
    expect(on.before).toBe(2);
    expect(on.downed).toBe(4);
    expect(on.after).toBe(2);
    // 서열 1 은 이미 대장이니 서열 2 가 물려받는다 (체력 ×1.5 · 수식어)
    expect(on.heir.leader).toBe(true);
    expect(on.heir.promotions).toBe(1);
    expect(on.heir.maxHp).toBeCloseTo(Enemies.get('amtak').hp * 1.5, 6);
    const off = leaders([]);
    expect(off.before).toBe(1);
    expect(off.after).toBe(1);
    expect(off.heir.leader).toBe(false);
  });
});

describe('알곡만 (algokman)', () => {
  it('잔챙이는 낟알을 떨구지 않고, 다른 닭은 낟알 +30%', () => {
    const drops = (whims: string[]): { fodder: number; grunt: number } => {
      const { world, player } = arena(whims);
      const chick = spawnTestEnemy(world, 'byeongari', 420, 0);
      const hen = spawnTestEnemy(world, 'amtak', -420, 0);
      expect(Enemies.get('byeongari').tier).toBe('fodder');
      expect(Enemies.get('amtak').tier).toBe('grunt');
      fell(player, chick);
      runTicks(world, 1);
      const fodder = lying(world, 'xp');
      fell(player, hen);
      runTicks(world, 1);
      return { fodder, grunt: lying(world, 'xp') - fodder };
    };
    const on = drops(['algokman']);
    expect(on.fodder).toBe(0);
    expect(on.grunt).toBeCloseTo(Enemies.get('amtak').xp * 1.3, 6);
    const off = drops([]);
    expect(off.fodder).toBeCloseTo(Enemies.get('byeongari').xp, 6);
    expect(off.grunt).toBeCloseTo(Enemies.get('amtak').xp, 6);
  });
});

describe('유리 밤손님 (yurisonnim)', () => {
  it('최대 체력이 반이고, 같은 한 방이 30% 더 아프다', () => {
    const hit = (whims: string[]): { maxHp: number; hp: number; dealt: number } => {
      const { world, player } = arena(whims);
      const hen = spawnTestEnemy(world, 'amtak', 420, 0);
      const hp0 = hen.hp;
      playerCtx(player).hit(hen, { damage: 10 });
      runTicks(world, 1);
      return { maxHp: player.maxHp, hp: player.hp, dealt: hp0 - hen.hp };
    };
    const on = hit(['yurisonnim']);
    const off = hit([]);
    expect(on.maxHp).toBeCloseTo(off.maxHp * 0.5, 6);
    expect(on.hp).toBeCloseTo(on.maxHp, 6);
    expect(on.dealt).toBeGreaterThan(0);
    expect(on.dealt / off.dealt).toBeCloseTo(1.3, 6);
  });
});

describe('묶인 발목 (mukkinbalmok)', () => {
  it('회피 단추가 듣지 않는다 (회피 칸 0)', () => {
    const dash = (whims: string[]): { max: number; moved: number; dashed: boolean } => {
      const { world, player } = arena(whims);
      const x0 = player.x;
      let dashed = false;
      runTicks(world, 20, { dash: true, mx: 1 }, () => {
        if (simP(player).dashT > 0) dashed = true;
        return false;
      });
      return { max: player.dashMax, moved: player.x - x0, dashed };
    };
    const on = dash(['mukkinbalmok']);
    const off = dash([]);
    expect(on.max).toBe(0);
    expect(on.dashed).toBe(false);
    expect(off.max).toBe(2);
    expect(off.dashed).toBe(true);
    // 걸어서는 움직이고, 걸음은 +10%
    expect(on.moved).toBeGreaterThan(0);
    expect(off.moved).toBeGreaterThan(on.moved);
  });

  it('걸음 +10%, 피해를 흘릴 확률 +10%: 맞을 자리에서 열에 하나는 흘린다', () => {
    const tally = (whims: string[]): { speed: number; dodged: number } => {
      const { world, player } = arena(whims);
      const p = simP(player);
      let dodged = 0;
      for (let i = 0; i < 600; i++) {
        p.iframes = 0;
        p.hp = p.maxHp;
        if (!hurtPlayer(world, p, 1, -1, null, p.x, p.y, null, false, 'bullet')) dodged++;
      }
      return { speed: player.stats.get('moveSpeed'), dodged };
    };
    const on = tally(['mukkinbalmok']);
    const off = tally([]);
    expect(on.speed / off.speed).toBeCloseTo(1.1, 9);
    expect(off.dodged).toBe(0);
    expect(on.dodged / 600).toBeGreaterThan(0.06);
    expect(on.dodged / 600).toBeLessThan(0.15);
  });
});

describe('울음 장 (ureumjang)', () => {
  it('지도의 싸움 길목 목표가 늘 울음 끊기이고, 그 싸움터도 울음 끊기다', () => {
    let other = 0;
    for (let i = 0; i < 4; i++) {
      const seed = `dby/silence/${i}`;
      const on = newRun(seed, ['ureumjang']);
      const fights = on.map.nodes.filter((n) => n.kind === 'fight');
      expect(fights.length).toBeGreaterThan(0);
      for (const n of fights) expect(n.objective).toBe('silence');
      enterFight(on);
      expect(on.world.spec!.objective).toBe('silence');
      other += newRun(seed, []).map.nodes.filter((n) => n.kind === 'fight' && n.objective !== 'silence').length;
    }
    // 끄면 다른 목표가 섞인다
    expect(other).toBeGreaterThan(0);
  });
});

describe('우두머리 둘 (dumeori)', () => {
  it('경의 우두머리 길목에 그 경의 다른 우두머리가 정해지고, 첫째가 쓰러지면 같은 싸움터에 둘째가 선다', () => {
    // 진짜 초경: 우두머리 둘(새벽잡이 · 알할멈)이 든다
    expect([...Biomes.get('chogyeong').bosses].sort()).toEqual(['alhalmeom', 'saebyeokjabi']);
    const run = newRun('dby/double/0', ['dumeori']);
    expect(run.biomeId).toBe('chogyeong');
    const node = run.map.nodes.find((n) => n.kind === 'boss')!;
    expect([node.bossId, node.bossNext].sort()).toEqual(['alhalmeom', 'saebyeokjabi']);
    // 끄면 둘째가 없다
    const plain = newRun(run.config.seed, []);
    expect(plain.biomeId).toBe('chogyeong');
    expect(plain.map.nodes.find((n) => n.kind === 'boss')!.bossNext).toBeUndefined();

    // 판이 세우는 대로 우두머리 싸움을 세운다
    const { world, log } = makeTestWorld({
      idle: false,
      spec: { kind: 'boss', objective: 'boss', biomeId: 'chogyeong', bossId: node.bossId, bossNext: node.bossNext, mods: run.mods },
    });
    const first = world.combat.bossId;
    expect(world.enemyById.get(first)!.boss!.defId).toBe(node.bossId);
    let goneAt = -1;
    for (let i = 0; i < ticks(90) && world.combat.bossId === first; i++) {
      for (const p of world.players) simP(p).iframes = 1;
      if (i % 6 === 0) killAll(world, 0);
      runTicks(world, 1);
      if (goneAt < 0 && !world.enemyById.has(first)) goneAt = world.time;
      expect(world.combat.cleared).toBe(false);
    }
    const second = world.enemyById.get(world.combat.bossId)!;
    expect(second.boss!.defId).toBe(node.bossNext);
    expect(second.hp).toBe(second.maxHp);
    expect(goneAt).toBeGreaterThan(0);
    expect(world.time - goneAt).toBeLessThanOrEqual(NEXT_BOSS_WAIT + 0.1);
    // 둘째까지 쓰러뜨려야 싸움이 끝난다
    for (let i = 0; i < ticks(90) && !world.combat.cleared; i++) {
      for (const p of world.players) simP(p).iframes = 1;
      if (i % 6 === 0) killAll(world, 0);
      runTicks(world, 1);
    }
    expect(world.combat.cleared).toBe(true);
    expect(log.kills.filter((k) => k.boss).map((k) => k.defId)).toEqual([node.bossId, node.bossNext]);
  });
});

describe('굶는 밤 (gulmeunbam)', () => {
  it('무엇도 체력을 채우지 않는다: 회복 · 홍시 · 회복 스탯. 최대 체력 +50%', () => {
    const starve = (whims: string[]): { maxHp: number; healed: number; pickup: number; regen: number } => {
      const { world, player } = arena(whims);
      const p = simP(player);
      hurtPlayer(world, p, 60, -1, null, p.x, p.y, null, true);
      const hp0 = p.hp;
      playerCtx(player).heal(30);
      const healed = p.hp - hp0;
      spawnPickup(world, 'heal', p.x, p.y, 1, 0);
      runTicks(world, 30);
      const pickup = p.hp - hp0 - healed;
      p.stats.setMods('dby', [{ stat: 'regen', add: 5 }]);
      const hp1 = p.hp;
      runTicks(world, ticks(1));
      return { maxHp: p.maxHp, healed, pickup, regen: p.hp - hp1 };
    };
    const on = starve(['gulmeunbam']);
    const off = starve([]);
    expect(on.maxHp).toBeCloseTo(off.maxHp * 1.5, 6);
    expect(on.healed).toBe(0);
    expect(on.pickup).toBe(0);
    expect(on.regen).toBe(0);
    expect(off.healed).toBeCloseTo(30, 6);
    expect(off.pickup).toBeGreaterThan(0);
    expect(off.regen).toBeGreaterThan(0);
  });

  it('되살아나기와 부축은 그대로: 최대 체력의 50% 로 일어선다', () => {
    // 되살아나기 (revives)
    const solo = arena(['gulmeunbam']);
    const p = simP(solo.player);
    p.stats.setMods('dby', [{ stat: 'revives', add: 1 }]);
    runTicks(solo.world, 1);
    p.iframes = 0;
    hurtPlayer(solo.world, p, 1e6, -1, null, p.x, p.y, null, true);
    expect(p.downed).toBe(false);
    expect(p.hp).toBeCloseTo(p.maxHp * 0.5, 6);

    // 부축 (함께하기)
    const duo = arena(['gulmeunbam'], { players: 2 });
    const [a, b] = duo.world.players.map(simP) as [SimPlayer, SimPlayer];
    a.x = a.px = 0;
    a.y = a.py = 0;
    b.x = b.px = 30;
    b.y = b.py = 0;
    b.iframes = 0;
    hurtPlayer(duo.world, b, 1e6, -1, null, b.x, b.y, null, true);
    expect(b.downed).toBe(true);
    runTicks(duo.world, ticks(3.2));
    expect(b.downed).toBe(false);
    expect(b.hp).toBe(Math.round(b.maxHp * 0.5));
  });
});

describe('뒤집힌 서열 (dwijipeunseoyeol)', () => {
  it('무리를 짤 때 급 · 체력이 가장 낮은 닭이 대장 자리에 선다', () => {
    const compose = (whims: string[]): string[][] => {
      const { world } = arena(whims, { seed: 31 });
      const out: string[][] = [];
      for (let i = 0; i < 60; i++) {
        const f = composeFlock(world, 12);
        const ids: string[] = [];
        for (const m of f) for (let k = 0; k < m.count; k++) ids.push(m.enemy);
        out.push(ids);
      }
      return out;
    };
    const lowest = (ids: string[]): boolean => ids.every((id) => rankKey(ids[0]!) <= rankKey(id));
    const on = compose(['dwijipeunseoyeol']);
    for (const ids of on) expect(lowest(ids), ids.join(' ')).toBe(true);
    // 끄면 대장이 가장 약한 닭이 아닌 무리가 있다 (평소 대장은 무리에서 비싼 닭이다)
    const off = compose([]);
    expect(off.filter((ids) => !lowest(ids)).length).toBeGreaterThan(0);
  });

  it('대장이 쓰러질수록 더 큰 닭이 물려받는다', () => {
    const { world, player } = arena(['dwijipeunseoyeol']);
    // 판이 짜는 대로의 무리 가운데 대장이 될 수 있는 닭의 체력이 서로 다른 무리 다섯 (차례는 판이 정한 그대로 둔다)
    const picked: string[][] = [];
    for (let i = 0; i < 400 && picked.length < 5; i++) {
      const f = composeFlock(world, 12);
      const hps = new Set(f.map((m) => Enemies.get(m.enemy)).filter((d) => d.noLeader !== true).map((d) => d.hp));
      // 끝에 대장이 될 수 없는 병아리를 하나 붙인다: 홀로 남은 닭은 물려받지 않으니(곁에 둘 이상), 마지막 큰 닭도 물려받게
      if (hps.size >= 2) picked.push([...f.flatMap((m) => Array.from({ length: m.count }, () => m.enemy)), 'byeongari']);
    }
    expect(picked.length).toBe(5);
    for (const [k, members] of picked.entries()) {
      const flock = spawnTestFlock(world, members.map((enemy) => ({ enemy, count: 1 })), 420, -300 + 150 * k).map(sim);
      let leader = flock[0]!;
      expect(leader.leader).toBe(true);
      const chain: number[] = [leader.def.hp];
      // 대장을 거듭 쓰러뜨린다: 물려받는 닭의 체력(정의)이 줄지 않는다
      for (let round = 0; round < 8; round++) {
        fell(player, leader);
        runTicks(world, ticks(1.8));
        const next = flock.find((m) => !m.dead && m.leader);
        if (next === undefined) break;
        chain.push(next.def.hp);
        leader = next;
      }
      expect(chain.length, members.join(' ')).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < chain.length; i++) expect(chain[i]!, `${members.join(' ')}: ${chain.join(' → ')}`).toBeGreaterThanOrEqual(chain[i - 1]!);
      expect(chain[chain.length - 1]!, members.join(' ')).toBeGreaterThan(chain[0]!);
      killAll(world, 0);
      runTicks(world, 1);
    }
  });
});

// ── 비킴 ────────────────────────────────────────────────────────────────────

describe('빠른 밤 (ppareunbam)', () => {
  it('싸움 동안 게임 고리가 화면 한 장에 1.5틱: 1초에 싸움이 1.5초 흐른다', () => {
    const flow = (whims: string[]): number => {
      const run = newRun('dby/quick', whims);
      enterFight(run);
      // 손님 기기도 같은 규칙: 깃발이 싸움 주문서에 실린다
      expect(run.world.spec!.mods.flags.quickNight === true).toBe(whims.includes('ppareunbam'));
      // src/game/game.ts 의 pace 와 같은 식: 싸움 중이고 판의 깃발이 켜져 있으면 QUICK_NIGHT_PACE
      const loop = new FixedLoop(
        {
          tick: () => run.step([null]),
          draw: () => undefined,
          pace: () => (run.phase === 'combat' && run.mods.flags.quickNight === true ? QUICK_NIGHT_PACE : 1),
          onError: (e) => {
            throw e;
          },
        },
        null,
      );
      const t0 = run.world.time;
      for (let i = 0; i < 60; i++) loop.advance(DT);
      expect(run.phase).toBe('combat');
      return run.world.time - t0;
    };
    expect(flow(['ppareunbam'])).toBeCloseTo(1.5, 6);
    expect(flow([])).toBeCloseTo(1, 6);
  });

  it('진짜 게임 고리(src/game/game.ts)의 pace 가 위의 식과 같다: 싸움 중이고 깃발이 켜지면 QUICK_NIGHT_PACE', () => {
    const game = Object.values(import.meta.glob('/src/game/game.ts', { query: '?raw', import: 'default', eager: true }))[0] as string;
    const pace = /pace: \(\) => \{([\s\S]*?)\n {4}\},/.exec(game)?.[1] ?? '';
    expect(pace).toMatch(/run\.phase === 'combat'/);
    expect(pace).toMatch(/run\.mods\.flags\.quickNight === true \? QUICK_NIGHT_PACE : 1/);
  });
});

describe('무거운 전대 (mugeounjeondae)', () => {
  it('줍는 엽전이 갑절이고, 가진 엽전 20마다 걸음 -1%, -30% 까지', () => {
    const purse = (whims: string[]): { got: number; speed: number[] } => {
      const { world, player } = arena(whims);
      spawnPickup(world, 'coin', player.x, player.y, 3, 0);
      runTicks(world, 30);
      const got = player.coins;
      const speed: number[] = [player.stats.get('moveSpeed')];
      playerCtx(player).addCoins(100 - got);
      runTicks(world, 1);
      speed.push(player.stats.get('moveSpeed'));
      playerCtx(player).addCoins(5000);
      runTicks(world, 1);
      speed.push(player.stats.get('moveSpeed'));
      return { got, speed };
    };
    const on = purse(['mugeounjeondae']);
    const off = purse([]);
    expect(off.got).toBe(3);
    expect(on.got).toBe(6);
    const base = off.speed[0]!;
    expect(on.speed[0]).toBeCloseTo(base, 9);
    expect(on.speed[1]! / base).toBeCloseTo(0.95, 9);
    expect(on.speed[2]! / base).toBeCloseTo(0.7, 9);
    expect(off.speed[2]).toBeCloseTo(base, 9);
  });
});

describe('장 없는 밤 (jangeomneun)', () => {
  it('장 길목이 모두 쉼터가 된다 (지도 모양은 그대로)', () => {
    let shops = 0;
    for (let i = 0; i < 6; i++) {
      const seed = `dby/noshop/${i}`;
      const plain = newRun(seed, []);
      const bare = newRun(seed, ['jangeomneun']);
      expect(bare.map.nodes.length).toBe(plain.map.nodes.length);
      for (const n of plain.map.nodes) {
        const m = bare.map.nodes[n.id]!;
        expect(m.next).toEqual(n.next);
        if (n.kind === 'shop') {
          shops++;
          expect(m.kind).toBe('rest');
        } else expect(m.kind).toBe(n.kind);
      }
    }
    expect(shops).toBeGreaterThan(0);
  });

  it('엽전 1을 주우면 낟알 2가 들고, 엽전은 늘지 않는다', () => {
    const pick = (whims: string[]): { coins: number; xp: number } => {
      const { world, player, log } = arena(whims);
      spawnPickup(world, 'coin', player.x, player.y, 3, 0);
      runTicks(world, 30);
      return { coins: player.coins, xp: log.xp };
    };
    expect(pick(['jangeomneun'])).toEqual({ coins: 0, xp: 6 });
    expect(pick([])).toEqual({ coins: 3, xp: 0 });
  });
});

describe('짧은 경 (jjalbeungyeong)', () => {
  it('우두머리 앞 길목이 7줄에서 4줄로 준다', () => {
    expect(MAP_COLS).toBe(7);
    expect(SHORT_MAP_COLS).toBe(4);
    for (let i = 0; i < 3; i++) {
      const seed = `dby/short/${i}`;
      const short = newRun(seed, ['jjalbeungyeong']);
      const boss = short.map.nodes.find((n) => n.kind === 'boss')!;
      expect(boss.col).toBe(SHORT_MAP_COLS);
      expect(Math.max(...short.map.nodes.filter((n) => n.kind !== 'boss').map((n) => n.col))).toBe(SHORT_MAP_COLS - 1);
      const plain = newRun(seed, []);
      expect(plain.map.nodes.find((n) => n.kind === 'boss')!.col).toBe(MAP_COLS);
      expect(short.map.nodes.length).toBeLessThan(plain.map.nodes.length);
    }
  });
});

describe('울음 잔치 (ureumjanchi)', () => {
  it('울음이 40% 빨리 차고, 울던 닭을 쓰러뜨리면 그 자리에 엽전 3 · 낟알 5', () => {
    const feast = (whims: string[]): { rate: number; coins: number[]; xp: number; cuts: number } => {
      const { world, player, log } = arena(whims);
      const crier = sim(spawnTestEnemy(world, 'ureumdak', 340, 0));
      runTicks(world, ticks(8), undefined, () => crier.crowing);
      expect(crier.crowing).toBe(true);
      const rate = crier.crowRate;
      fell(player, crier);
      runTicks(world, 1);
      const coins = world.pickups.filter((p) => !p.dead && p.kind === 'coin').map((p) => p.value);
      return { rate, coins, xp: lying(world, 'xp'), cuts: log.counters.crowCuts ?? 0 };
    };
    const on = feast(['ureumjanchi']);
    const off = feast([]);
    expect(on.rate / off.rate).toBeCloseTo(1.4, 9);
    expect(on.cuts).toBe(1);
    expect(off.cuts).toBe(1);
    expect(on.coins).toContain(3);
    expect(off.coins).not.toContain(3);
    const hen = Enemies.get('ureumdak').xp;
    expect(on.xp).toBeCloseTo(hen + 5, 6);
    expect(off.xp).toBeCloseTo(hen, 6);
  });
});

// ── 너그러움 ────────────────────────────────────────────────────────────────

describe('느긋한 밤 (neugeutan)', () => {
  it('닭의 걸음 -15%, 울음 빠르기 -25%', () => {
    const lazy = (whims: string[]): { walked: number; rate: number; mul: number } => {
      const { world } = arena(whims);
      const hen = spawnTestEnemy(world, 'amtak', 700, 0);
      const crier = sim(spawnTestEnemy(world, 'ureumdak', 0, 340));
      runTicks(world, ticks(0.5));
      const walked = 700 - hen.x;
      runTicks(world, ticks(8), undefined, () => crier.crowing);
      expect(crier.crowing).toBe(true);
      return { walked, rate: crier.crowRate, mul: world.speedMul };
    };
    const on = lazy(['neugeutan']);
    const off = lazy([]);
    expect(on.mul).toBeCloseTo(0.85, 9);
    expect(off.mul).toBeCloseTo(1, 9);
    expect(off.walked).toBeGreaterThan(10);
    expect(on.walked / off.walked).toBeCloseTo(0.85, 1);
    expect(on.rate / off.rate).toBeCloseTo(0.75, 9);
  });
});

describe('넉넉한 밤 (neongneokan)', () => {
  it('떨어지는 낟알 +30%, 줍는 엽전 +30%', () => {
    const plenty = (whims: string[]): { xp: number; coins: number } => {
      const { world, player } = arena(whims);
      fell(player, spawnTestEnemy(world, 'amtak', 420, 0));
      runTicks(world, 1);
      const xp = lying(world, 'xp');
      spawnPickup(world, 'coin', player.x, player.y, 10, 0);
      runTicks(world, 30);
      return { xp, coins: player.coins };
    };
    const on = plenty(['neongneokan']);
    expect(on.xp).toBeCloseTo(Enemies.get('amtak').xp * 1.3, 6);
    expect(on.coins).toBe(13);
    expect(plenty([])).toEqual({ xp: Enemies.get('amtak').xp, coins: 10 });
  });
});

describe('보름밤 (boreumbam)', () => {
  it('회복 +50%, 최대 체력 +20%', () => {
    const moon = (whims: string[]): { maxHp: number; healed: number } => {
      const { world, player } = arena(whims);
      const p = simP(player);
      hurtPlayer(world, p, 60, -1, null, p.x, p.y, null, true);
      const hp0 = p.hp;
      playerCtx(player).heal(20);
      return { maxHp: p.maxHp, healed: p.hp - hp0 };
    };
    const on = moon(['boreumbam']);
    const off = moon([]);
    expect(on.maxHp).toBeCloseTo(off.maxHp * 1.2, 6);
    expect(on.healed).toBeCloseTo(30, 6);
    expect(off.healed).toBeCloseTo(20, 6);
  });

  it('굶는 밤과 겹치면 회복은 0 그대로, 최대 체력만 +70%', () => {
    for (const order of [
      ['gulmeunbam', 'boreumbam'],
      ['boreumbam', 'gulmeunbam'],
    ]) {
      const { mods, bounty } = buildRunMods(0, order);
      expect(mods.healing).toBe(0);
      expect(bounty).toBeCloseTo(0.05, 9);
      const both = arena(order);
      const plain = arena([]);
      expect(both.player.maxHp).toBeCloseTo(plain.player.maxHp * 1.7, 6);
    }
  });
});

describe('엎어 둔 패 (eopeunpae)', () => {
  /** 첫 싸움에서 단계 올림 하나를 연다 */
  function levelUp(seed: string, whims: string[]): Run {
    const run = newRun(seed, whims);
    enterFight(run);
    run.world.hooks.xp(run.xpNext);
    run.step([null]);
    expect(run.offer?.kind).toBe('levelup');
    return run;
  }

  it('단계 올림의 패가 뒷면으로 깔리고, 피는 나오지 않는다 (피 → 띠, 띠 → 열끗)', () => {
    const ranks = (whims: string[]): { blind: boolean[]; ranks: Set<string> } => {
      const out = { blind: [] as boolean[], ranks: new Set<string>() };
      for (let i = 0; i < 12; i++) {
        const run = levelUp(`dby/blind/${i}`, whims);
        const offer = run.offer!;
        if (offer.kind !== 'levelup') continue;
        out.blind.push(offer.blind === true);
        for (const o of offer.options) if (o.kind === 'card') out.ranks.add(Cards.get(o.id).rank);
        // 다시 뽑아도 엎어 둔 채다
        if (whims.length > 0 && run.reroll()) {
          const again = run.offer!;
          expect(again.kind === 'levelup' && again.blind === true).toBe(true);
          for (const o of again.kind === 'levelup' ? again.options : []) if (o.kind === 'card') out.ranks.add(Cards.get(o.id).rank);
        }
      }
      return out;
    };
    const on = ranks(['eopeunpae']);
    expect(on.blind.every((b) => b)).toBe(true);
    expect(on.ranks.size).toBeGreaterThan(0);
    expect(on.ranks.has('pi')).toBe(false);
    const off = ranks([]);
    expect(off.blind.some((b) => b)).toBe(false);
    expect(off.ranks.has('pi')).toBe(true);
  });

  it('싸움 뒤 보상의 패도 엎어 두고, 피는 나오지 않는다', () => {
    let seen = 0;
    for (let i = 0; i < 6; i++) {
      const run = newRun(`dby/blindreward/${i}`, ['eopeunpae']);
      enterFight(run);
      expect(clearFight(run)).toBe('offer');
      const offer = run.offer!;
      expect(offer.kind).toBe('reward');
      if (offer.kind !== 'reward') continue;
      expect(offer.blind).toBe(true);
      for (const o of offer.options) {
        if (o.kind !== 'card') continue;
        seen++;
        expect(Cards.get(o.id).rank).not.toBe('pi');
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('장의 패는 엎지 않는다: 급도 그대로라 변덕 없는 판과 같은 물건이 깔린다', () => {
    /** 첫 길목을 장으로 바꿔 끼우고 연다 (판에는 장을 골라 여는 문이 없다. testkit 의 openEventNode 와 같은 수) */
    const shopOf = (seed: string, whims: string[]): { blind: unknown; goods: string[]; ranks: string[] } => {
      const run = newRun(seed, whims);
      const node = run.choices()[0]!;
      node.kind = 'shop';
      run.pickNode(node.id);
      const offer = run.offer!;
      expect(offer.kind).toBe('shop');
      if (offer.kind !== 'shop') return { blind: undefined, goods: [], ranks: [] };
      const cards = offer.items.map((it) => it.option).filter((o) => o.kind === 'card');
      return {
        blind: (offer as { blind?: boolean }).blind,
        goods: offer.items.map((it) => `${it.option.kind}:${'id' in it.option ? it.option.id : ''}:${it.price}`),
        ranks: cards.map((o) => Cards.get(o.id).rank),
      };
    };
    const ranks: string[] = [];
    for (let i = 0; i < 8; i++) {
      const seed = `dby/blindshop/${i}`;
      const on = shopOf(seed, ['eopeunpae']);
      expect(on.blind).toBeUndefined();
      expect(on.goods).toEqual(shopOf(seed, []).goods);
      ranks.push(...on.ranks);
    }
    // 장에는 피가 그대로 나온다 (고르기와 달리 급을 올리지 않는다)
    expect(ranks).toContain('pi');
  });
});

// ── 겹칠 때 (meta.md 2장 "겹칠 때"와 이미 있는 콘텐츠) ─────────────────────────

describe('겹칠 때', () => {
  /** 살림 하나를 1단으로 들인 몫 (굴이 판에 넘기는 metaMods) */
  const upgrade = (id: string): StatMod[] => MetaUpgrades.get(id).mods!(1);

  it('한 우물 + 사랑방(살림, 재주 칸 +1): 칸이 둘이고, 두 재주가 다 0.3초 뒤 메아리친다', () => {
    const run = newRun('dby/sarang', ['hanumul'], upgrade('sarangbang'));
    enterFight(run);
    const p = run.world.players[0]!;
    expect(skillSlots(p)).toBe(2);
    expect(giveSkill(p, 'jegichagi')).toBe(true);
    expect(giveSkill(p, 'paengichigi')).toBe(false);
    // 재주의 cast 가 불린 때를 적는다 (끝나면 되돌린다)
    const at: Record<string, number[]> = { jwibulnori: [], jegichagi: [] };
    const restore: Array<() => void> = [];
    for (const id of Object.keys(at)) {
      const def = Skills.get(id);
      const cast = def.cast!;
      def.cast = (ctx) => {
        at[id]!.push(run.world.time);
        cast(ctx);
      };
      restore.push(() => {
        def.cast = cast;
      });
    }
    try {
      for (let t = 0; t < ticks(4) && (at.jwibulnori!.length < 2 || at.jegichagi!.length < 2); t++) {
        for (const pl of run.world.players) simP(pl).iframes = 1;
        if (run.world.enemies.length === 0) spawnTestEnemy(run.world, 'amtak', 380, 0);
        run.step([null]);
      }
    } finally {
      for (const r of restore) r();
    }
    for (const id of Object.keys(at)) {
      expect(at[id]!.length, id).toBeGreaterThanOrEqual(2);
      expect(at[id]![1]! - at[id]![0]!, id).toBeCloseTo(0.3, 1);
    }
  });

  it('묶인 발목 + 뒷문(살림, 회피 횟수 +1): 그래도 회피 칸은 0 이다', () => {
    const run = newRun('dby/dwitmun', ['mukkinbalmok'], upgrade('dwitmun'));
    enterFight(run);
    expect(run.world.players[0]!.dashMax).toBe(0);
    const plain = newRun('dby/dwitmun', [], upgrade('dwitmun'));
    enterFight(plain);
    expect(plain.world.players[0]!.dashMax).toBe(3);
  });

  it('두 대장 + 뒤집힌 서열: 연출가가 보낸 넷 이상 무리에서 가장 약한 둘이 대장이다', () => {
    const { world } = makeTestWorld({ idle: false, seed: 11, spec: { mods: modsOf('dudaejang', 'dwijipeunseoyeol'), budget: 40 } });
    for (const p of world.players) simP(p).iframes = 1e9;
    runTicks(world, ticks(12));
    const big = world.flocks.filter((f) => f.members.length >= 4);
    expect(big.length).toBeGreaterThan(0);
    for (const f of big) {
      const ids = f.members.map((m) => m.defId);
      const leaders = f.members.filter((m) => m.leader);
      expect(leaders.length, ids.join(' ')).toBe(2);
      const worst = Math.max(...leaders.map((m) => rankKey(m.defId)));
      for (const m of f.members) if (!m.leader) expect(rankKey(m.defId), ids.join(' ')).toBeGreaterThanOrEqual(worst);
    }
  });

  it('울음 잔치 + 입막음 값(패): 울던 닭을 쓰러뜨리면 떨어지는 값과 패의 엽전이 다 든다', () => {
    const { world, player, log } = arena(['ureumjanchi']);
    expect(giveCard(player, 'immageum')).toBe(true);
    const crier = sim(spawnTestEnemy(world, 'ureumdak', 340, 0));
    runTicks(world, ticks(8), undefined, () => crier.crowing);
    expect(crier.crowing).toBe(true);
    fell(player, crier);
    runTicks(world, 1);
    expect(log.counters.crowCuts).toBe(1);
    // 패: 엽전 3 이 곧장 든다. 변덕: 그 자리에 엽전 3 · 낟알 5 가 떨어진다
    expect(player.coins).toBe(3);
    expect(world.pickups.filter((p) => !p.dead && p.kind === 'coin').map((p) => p.value)).toContain(3);
    expect(lying(world, 'xp')).toBeCloseTo(Enemies.get('ureumdak').xp + 5, 6);
  });

  it('장 없는 밤 + 무거운 전대: 엽전이 손에 남지 않으니 걸음도 무겁지 않다', () => {
    const { world, player, log } = arena(['jangeomneun', 'mugeounjeondae']);
    const speed = player.stats.get('moveSpeed');
    for (let i = 0; i < 4; i++) spawnPickup(world, 'coin', player.x, player.y, 30, 0);
    runTicks(world, 30);
    expect(player.coins).toBe(0);
    expect(log.xp).toBeGreaterThan(0);
    expect(player.stats.get('moveSpeed')).toBeCloseTo(speed, 9);
  });
});
