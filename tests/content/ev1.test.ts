/**
 * EV1 사건 ㄱ 12 (story.md §3.1-1 ~ 12). 사건마다 진짜 판을 세워 그 사건을 열고, 고를 말마다 결과가 밤손님에게
 * 실제로 들어가는지 본다: 체력 · 최대 체력 · 엽전 · 패 · 연장과 재주의 단계 · 판 끝까지 가는 덤 · 깃털 · 도감 카운터 · 싸움.
 * 노름(chance)은 판의 씨앗을 바꿔 가며 두 갈래를 다 들인다. 경(acts)과 값(cost) · 패 조건(needs)도 본다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { Rng } from '@/core/rng';
import { freshSave } from '@/meta/defaults';
import { applyResult, runInfoFrom } from '@/meta/runs';
import { spawnPickup } from '@/sim/pickups';
import { Biomes, Cards, Events, Lores } from '@/sim/registry';
import { eventPool, pilotStep, rankWeights, rollOutcomes, Run } from '@/sim/run';
import { giveCard, input, killAll, openEvent, runTicks } from '@/sim/testkit';
import type { CardRank, EventOutcome, Player, RunConfig, RunGain, RunResult, StatId, Suit } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';

const EV1 = [
  'jangseung',
  'bobusang',
  'umul',
  'seonangdang',
  'dokkaebissireum',
  'jeomjaengi',
  'kkachipan',
  'geowi',
  'geumdokki',
  'tteokhalmeom',
  'jumak',
  'bamyeot',
] as const;

/** story.md §3.0.1 의 경 (생략 = 전부) */
const ACTS: Record<(typeof EV1)[number], number[] | undefined> = {
  jangseung: undefined,
  bobusang: [1, 2, 4],
  umul: [1, 2],
  seonangdang: [1, 3, 4],
  dokkaebissireum: [1, 2, 4, 5],
  jeomjaengi: [2, 4, 5],
  kkachipan: [2, 4],
  geowi: [1, 4],
  geumdokki: [1, 3, 4],
  tteokhalmeom: [1, 4],
  jumak: [2, 4],
  bamyeot: [1, 2],
};

function config(seed: string): RunConfig {
  return {
    seed,
    mode: 'story',
    depth: 0,
    whims: [],
    players: [{ slot: 0, name: '시험', charId: 'jokjebi', local: true }],
    metaMods: [[]],
    perks: [[]],
    unlocked: [],
  };
}

/** 싸우지 않고 그 경의 지도까지 간다: 경의 끝 길목을 쉼터로 바꿔 지난다 (src/game/dev.ts 의 jumpAct 와 같은 길) */
function toAct(run: Run, act: number): void {
  for (let guard = 0; guard < 2000 && (run.act < act || run.phase !== 'map') && run.phase !== 'ended'; guard++) {
    if (run.phase === 'map') {
      const nodes = run.map.nodes;
      const last = nodes.find((n) => n.kind === 'boss' && n.next.length === 0) ?? nodes[nodes.length - 1]!;
      last.kind = 'rest';
      const parent = nodes.find((n) => n.next.includes(last.id));
      if (parent) (run.map as { at: number }).at = parent.id;
      run.pickNode(last.id);
    } else pilotStep(run);
  }
  expect(run.act).toBe(act);
  expect(run.phase).toBe('map');
}

interface Snap {
  hp: number;
  maxHp: number;
  coins: number;
  cards: string[];
  weapon: number;
  skills: Record<string, number>;
  feathers: number;
}

function snap(run: Run, p: Player): Snap {
  const skills: Record<string, number> = {};
  for (const s of p.skills) skills[s.defId] = s.level;
  return {
    hp: p.hp,
    maxHp: p.maxHp,
    coins: p.coins,
    cards: p.cards.map((c) => c.defId),
    weapon: p.weapon.level,
    skills,
    feathers: (run as unknown as { bonusFeathers: number }).bonusFeathers,
  };
}

interface Picked {
  run: Run;
  p: Player;
  before: Snap;
  after: Snap;
  gains: RunGain[];
  said: string | null;
}

interface PickOpts {
  seed?: string;
  act?: number;
  coins?: number;
  /** 고르기 전 체력 비율 (기본: 반) */
  hp?: number;
  /** 고르기 전에 쥐여 줄 패 */
  cards?: string[];
}

/** 판을 세워 그 사건을 열고 index 번째 말을 고른다 */
function pick(id: string, index: number, o: PickOpts = {}): Picked {
  const run = Run.create(config(o.seed ?? `ev1/${id}/${index}`), { seenStory: () => true });
  const act = o.act ?? 1;
  if (act > 1) toAct(run, act);
  const p = run.world.players[0]!;
  p.coins = o.coins ?? 200;
  for (const c of o.cards ?? []) expect(giveCard(p, c)).toBe(true);
  p.hp = Math.round(p.maxHp * (o.hp ?? 0.5));
  openEvent(run, id);
  const before = snap(run, p);
  expect(run.eventChoose(index)).toBe(true);
  const offer = run.offer;
  if (offer === null || offer.kind !== 'event') throw new Error('사건이 닫혔다');
  expect(offer.resolved).toBe(index);
  return { run, p, before, after: snap(run, p), gains: offer.gains ?? [], said: offer.after?.ko ?? null };
}

/** 씨앗을 바꿔 가며 고르다가, 두 갈래(win 의 표지 · lose 의 표지)가 다 나오면 둘을 돌려준다 */
function bothWays(id: string, index: number, winMark: RunGain['type'], o: PickOpts = {}): { win: Picked; lose: Picked } {
  let win: Picked | null = null;
  let lose: Picked | null = null;
  for (let s = 0; s < 60 && (win === null || lose === null); s++) {
    const got = pick(id, index, { ...o, seed: `ev1/${id}/${index}/${s}` });
    if (got.gains.some((g) => g.type === winMark)) win ??= got;
    else lose ??= got;
  }
  if (win === null || lose === null) throw new Error(`${id}[${index}] 두 갈래가 다 나오지 않았다`);
  return { win, lose };
}

const healed = (r: Picked, pct: number): void => {
  expect(r.after.hp - r.before.hp).toBeCloseTo(r.p.maxHp * pct, 5);
};
const hurt = (r: Picked, pct: number): void => {
  expect(r.before.hp - r.after.hp).toBe(Math.round(r.p.maxHp * pct));
};
const gained = (r: Picked): string[] => r.after.cards.filter((c, i) => r.after.cards.indexOf(c) === i && !r.before.cards.includes(c));
const cardOf = (r: Picked, rank: CardRank, suit?: Suit): void => {
  const got = r.gains.filter((g): g is { type: 'card'; id: string } => g.type === 'card');
  expect(got.length).toBe(1);
  const def = Cards.get(got[0]!.id);
  expect(def.rank).toBe(rank);
  if (suit !== undefined) expect(def.suit).toBe(suit);
  expect(r.after.cards).toContain(def.id);
};
const stat = (r: Picked, s: StatId): number => r.p.stats.get(s);
/** 사건을 거치지 않은 같은 밤손님의 스탯 */
let freshPlayer: Player | null = null;
const baseStat = (s: StatId): number => {
  freshPlayer ??= Run.create(config('ev1/fresh'), { seenStory: () => true }).world.players[0]!;
  return freshPlayer.stats.get(s);
};
const notes = (r: Picked): string[] => r.run.notesOf(0).map((n) => n.ko);
const after = (id: string, i: number): string => Events.get(id).choices[i]!.after!.ko;

// ── 공통 ────────────────────────────────────────────────────────────────────

describe('EV1 공통', () => {
  it('열두 사건이 다 있고, 말은 셋, 그 가운데 하나 이상은 엽전 없이 고른다', () => {
    for (const id of EV1) {
      const def = Events.get(id);
      expect(def.choices.length, id).toBe(3);
      expect(def.choices.some((c) => (c.cost ?? 0) === 0 && c.needs === undefined), id).toBe(true);
    }
  });

  it('경마다 나올 수 있는 사건이 설계서의 표와 같다', () => {
    for (let act = 1; act <= 5; act++) {
      const pool = new Set(eventPool(act, new Set()).map((e) => e.id));
      for (const id of EV1) {
        const acts = ACTS[id];
        expect(pool.has(id), `${id} @ ${act}`).toBe(acts === undefined || acts.includes(act));
      }
    }
    expect(Events.get('jangseung').weight).toBe(1.2);
    for (const id of EV1) if (id !== 'jangseung') expect(Events.get(id).weight, id).toBe(1);
  });

  it('나올 수 없는 경에서는 열리지 않는다', () => {
    // 초경에는 점쟁이 · 까치 · 주막이 없고, 삼경에는 우물 · 엿장수 · 까치가 없다
    const at = (act: number): Run => {
      const run = Run.create(config(`ev1/acts/${act}`), { seenStory: () => true });
      if (act > 1) toAct(run, act);
      return run;
    };
    for (const id of ['jeomjaengi', 'kkachipan', 'jumak']) expect(() => openEvent(at(1), id)).toThrow(new RegExp(id));
    for (const id of ['umul', 'bamyeot', 'kkachipan']) expect(() => openEvent(at(3), id)).toThrow(new RegExp(id));
  });

  it('노름의 확률이 설계서의 수와 같다 (씨앗 2000개)', () => {
    // [사건, 말, 이긴 쪽을 가리는 결과, 확률]
    const odds: Array<[string, number, (out: EventOutcome[]) => boolean, number]> = [
      ['jangseung', 0, (o) => o.some((x) => x.type === 'skillUp'), 0.5],
      ['jangseung', 1, (o) => o.some((x) => x.type === 'weaponUp'), 0.5],
      ['bobusang', 1, (o) => o.some((x) => x.type === 'card'), 0.55],
      ['umul', 1, (o) => o.some((x) => x.type === 'card'), 0.5],
      ['dokkaebissireum', 0, (o) => o.some((x) => x.type === 'weaponUp'), 0.65],
      ['dokkaebissireum', 1, (o) => o.some((x) => x.type === 'weaponUp'), 0.3],
      ['kkachipan', 0, (o) => o.some((x) => x.type === 'coins'), 0.45],
      ['kkachipan', 1, (o) => o.some((x) => x.type === 'card'), 0.5],
      ['geowi', 2, (o) => o.some((x) => x.type === 'heal'), 0.5],
      ['geumdokki', 1, (o) => o.some((x) => x.type === 'coins'), 0.4],
      ['bamyeot', 1, (o) => o.some((x) => x.type === 'card' && x.rank === 'kkut'), 0.35],
    ];
    const n = 2000;
    for (const [id, i, won, p] of odds) {
      const choice = Events.get(id).choices[i]!;
      let hit = 0;
      for (let s = 0; s < n; s++) if (won(rollOutcomes(choice.outcome, new Rng(`odds/${s}`)))) hit++;
      expect(Math.abs(hit / n - p), `${id}[${i}]`).toBeLessThan(0.04);
    }
  });
});

// ── 사건마다 ────────────────────────────────────────────────────────────────

describe('jangseung 장승의 물음', () => {
  it('닭이 먼저다: 재주 한 단계, 아니면 꿀밤(체력 -12%)', () => {
    const { win, lose } = bothWays('jangseung', 0, 'skillUp');
    expect(win.after.skills['jwibulnori']).toBe(win.before.skills['jwibulnori']! + 1);
    expect(win.after.hp).toBe(win.before.hp);
    hurt(lose, 0.12);
    expect(lose.after.skills).toEqual(lose.before.skills);
    expect(win.said).toBe(after('jangseung', 0));
  });

  it('알이 먼저다: 연장 한 단계, 아니면 꿀밤', () => {
    const { win, lose } = bothWays('jangseung', 1, 'weaponUp');
    expect(win.after.weapon).toBe(win.before.weapon + 1);
    hurt(lose, 0.12);
    expect(lose.after.weapon).toBe(lose.before.weapon);
  });

  it('모른다고 한다: 조금 쉬고 도감 「장승의 물음」이 열린다', () => {
    const r = pick('jangseung', 2);
    healed(r, 0.15);
    expect(r.run.counter('lore:l.09.jangseung')).toBe(1);
    expect(r.gains).toContainEqual({ type: 'lore', id: 'l.09.jangseung' });
  });

  it('어느 경에서나 나온다', () => {
    const r = pick('jangseung', 2, { act: 5 });
    expect(r.run.act).toBe(5);
    expect(r.run.counter('lore:l.09.jangseung')).toBe(1);
  });
});

describe('bobusang 잠든 보부상', () => {
  it('값을 두고 하나 집는다: 엽전 60닢에 열끗 패', () => {
    const r = pick('bobusang', 0, { coins: 70 });
    expect(r.after.coins).toBe(10);
    cardOf(r, 'kkut');
  });

  it('엽전 60닢이 없으면 고를 수 없다', () => {
    const run = Run.create(config('ev1/bobusang/poor'), { seenStory: () => true });
    run.world.players[0]!.coins = 59;
    openEvent(run, 'bobusang');
    const offer = run.offer;
    expect(offer?.kind === 'event' && offer.open).toEqual([false, true, true]);
    expect(run.eventChoose(0)).toBe(false);
  });

  it('짐을 뒤진다: 띠 패와 엽전 +20, 아니면 작대기(체력 -15%, 엽전 -15)', () => {
    const { win, lose } = bothWays('bobusang', 1, 'card', { coins: 100 });
    cardOf(win, 'tti');
    expect(win.after.coins).toBe(120);
    hurt(lose, 0.15);
    expect(lose.after.coins).toBe(85);
    expect(gained(lose)).toEqual([]);
  });

  it('짐을 여며 주고 간다: 깃털 +6', () => {
    const r = pick('bobusang', 2);
    expect(r.after.feathers - r.before.feathers).toBe(6);
    expect(r.after.hp).toBe(r.before.hp);
  });
});

describe('umul 달 빠진 우물', () => {
  it('물을 마신다: 체력 +25%', () => {
    healed(pick('umul', 0), 0.25);
  });

  it('달을 건져 본다: 달 기운 띠 패, 아니면 줄이 끊긴다(체력 -10%)', () => {
    const { win, lose } = bothWays('umul', 1, 'card');
    cardOf(win, 'tti', 'moon');
    hurt(lose, 0.1);
  });

  it('엽전을 던지고 빈다: 엽전 15닢에 운 +0.2, 판 끝까지 남는다', () => {
    const r = pick('umul', 2, { coins: 15 });
    const luck0 = baseStat('luck');
    expect(r.after.coins).toBe(0);
    expect(stat(r, 'luck')).toBeCloseTo(luck0 + 0.2, 6);
    expect(notes(r)).toContain('우물에 빌었다. 운 +0.2');
    expect(r.run.eventDone()).toBe(true);
    expect(r.p.stats.get('luck')).toBeCloseTo(luck0 + 0.2, 6);
  });
});

describe('seonangdang 서낭당의 젯밥', () => {
  it('밥을 먹는다: 체력 +40%, 운 -0.2', () => {
    const r = pick('seonangdang', 0, { hp: 0.3 });
    healed(r, 0.4);
    expect(stat(r, 'luck')).toBeCloseTo(baseStat('luck') - 0.2, 6);
    expect(notes(r)).toContain('남의 젯밥을 먹었다. 운 -0.2');
  });

  it('엽전을 얹고 절한다: 엽전 25닢에 최대 체력 +12', () => {
    const r = pick('seonangdang', 1, { coins: 40 });
    expect(r.after.coins).toBe(15);
    expect(r.after.maxHp - r.before.maxHp).toBe(12);
    expect(r.after.hp - r.before.hp).toBe(12);
    expect(r.run.eventDone()).toBe(true);
    expect(r.p.maxHp).toBe(r.after.maxHp);
  });

  it('돌 하나를 얹는다: 체력 +10%, 깃털 +4', () => {
    const r = pick('seonangdang', 2);
    healed(r, 0.1);
    expect(r.after.feathers - r.before.feathers).toBe(4);
  });

  it('삼경에도 나온다', () => {
    expect(pick('seonangdang', 2, { act: 3 }).run.act).toBe(3);
  });
});

describe('dokkaebissireum 취한 도깨비', () => {
  it('왼다리를 건다: 연장 한 단계, 아니면 체력 -15%', () => {
    const { win, lose } = bothWays('dokkaebissireum', 0, 'weaponUp');
    expect(win.after.weapon).toBe(win.before.weapon + 1);
    expect(gained(win)).toEqual([]);
    hurt(lose, 0.15);
  });

  it('오른다리를 건다: 이기면 연장 한 단계에 열끗 패까지', () => {
    const { win, lose } = bothWays('dokkaebissireum', 1, 'weaponUp');
    expect(win.after.weapon).toBe(win.before.weapon + 1);
    cardOf(win, 'kkut');
    hurt(lose, 0.15);
    expect(gained(lose)).toEqual([]);
  });

  it('메밀묵을 사 준다: 엽전 20닢에 최대 체력 +10, 체력 +10%', () => {
    const r = pick('dokkaebissireum', 2, { coins: 20 });
    expect(r.after.coins).toBe(0);
    expect(r.after.maxHp - r.before.maxHp).toBe(10);
    // 최대 체력이 늘면 체력도 그만큼 늘고, 그 뒤 늘어난 최대 체력의 10%를 되찾는다
    expect(r.after.hp - r.before.hp).toBeCloseTo(10 + r.after.maxHp * 0.1, 5);
  });

  it('오경에도 나온다', () => {
    expect(pick('dokkaebissireum', 2, { act: 5 }).run.act).toBe(5);
  });
});

describe('jeomjaengi 밤 점쟁이', () => {
  it('복채를 내고 듣는다: 엽전 20닢에 복 기운 피 패', () => {
    const r = pick('jeomjaengi', 0, { act: 2, coins: 30 });
    expect(r.after.coins).toBe(10);
    cardOf(r, 'pi', 'luck');
  });

  it('점괘를 바꿔 달란다: 엽전 50닢에 다시 뽑기 +2, 다음 고르기에서 그만큼 다시 뽑는다', () => {
    const r = pick('jeomjaengi', 1, { act: 2, coins: 50 });
    expect(r.after.coins).toBe(0);
    expect(stat(r, 'rerolls')).toBe(baseStat('rerolls') + 2);
    expect(notes(r)).toContain('점괘를 고쳐 받았다. 다시 뽑기 +2');
  });

  it('닭이 왜 우는지 묻는다: 도감 「겁」과 깃털 +4, 값은 없다', () => {
    const r = pick('jeomjaengi', 2, { act: 2, coins: 0 });
    expect(r.run.counter('lore:l.20.geop')).toBe(1);
    expect(r.after.feathers - r.before.feathers).toBe(4);
    expect(r.after.coins).toBe(0);
  });
});

describe('kkachipan 까치 노름판', () => {
  it('엽전을 건다: 25닢을 걸고, 따면 +100 (잃으면 건 것만 잃는다)', () => {
    const { win, lose } = bothWays('kkachipan', 0, 'coins', { act: 2, coins: 25 });
    expect(win.after.coins).toBe(100);
    expect(lose.after.coins).toBe(0);
    expect(lose.gains).toEqual([]);
  });

  it('패 한 장을 건다: 건 패는 사라지고, 따면 열끗', () => {
    const { win, lose } = bothWays('kkachipan', 1, 'card', { act: 2, cards: ['gaepyeong'] });
    for (const r of [win, lose]) {
      expect(r.gains[0]).toEqual({ type: 'loseCard', id: 'gaepyeong' });
      expect(r.after.cards).not.toContain('gaepyeong');
    }
    cardOf(win, 'kkut');
    expect(lose.after.cards).toEqual([]);
  });

  it('쥔 패가 없으면 패를 걸 수 없다', () => {
    const run = Run.create(config('ev1/kkachipan/empty'), { seenStory: () => true });
    toAct(run, 2);
    const p = run.world.players[0]!;
    p.coins = 100;
    expect(p.cards.length).toBe(0);
    openEvent(run, 'kkachipan');
    const offer = run.offer;
    expect(offer?.kind === 'event' && offer.open).toEqual([true, false, true]);
    expect(run.eventChoose(1)).toBe(false);
  });

  it('구경만 한다: 패 「개평」 한 장, 그만큼 다시 뽑기가 는다', () => {
    const r = pick('kkachipan', 2, { act: 2, coins: 0 });
    expect(r.gains).toEqual([{ type: 'card', id: 'gaepyeong' }]);
    expect(r.after.cards).toEqual(['gaepyeong']);
    expect(stat(r, 'rerolls')).toBe(baseStat('rerolls') + 1);
  });
});

describe('geowi 거위 통행세', () => {
  it('통행세를 낸다: 엽전 25닢에 체력 +30%', () => {
    const r = pick('geowi', 0, { coins: 25 });
    expect(r.after.coins).toBe(0);
    healed(r, 0.3);
  });

  it('돈통을 들고 뛴다: 엽전 +40, 사건이 닫히면 그 경의 닭 무리와 싸운다', () => {
    const r = pick('geowi', 1, { coins: 0 });
    expect(r.after.coins).toBe(40);
    expect(r.gains).toEqual([
      { type: 'coins', n: 40 },
      { type: 'fight', elite: false },
    ]);
    expect(r.run.phase).toBe('offer');
    expect(r.run.eventDone()).toBe(true);
    expect(r.run.phase).toBe('combat');
    const spec = r.run.world.spec;
    expect(spec?.kind).toBe('fight');
  });

  it('값을 깎는다: 공짜로 쉬거나(체력 +30%) 물린다(체력 -10%)', () => {
    const { win, lose } = bothWays('geowi', 2, 'heal');
    healed(win, 0.3);
    hurt(lose, 0.1);
    expect(win.after.coins).toBe(win.before.coins);
  });

  it('사경에도 나온다', () => {
    expect(pick('geowi', 0, { act: 4 }).run.act).toBe(4);
  });
});

describe('geumdokki 산신령의 연못', () => {
  it('제 것이 아니다: 값 없이 연장 한 단계', () => {
    const r = pick('geumdokki', 0, { coins: 0 });
    expect(r.after.weapon).toBe(r.before.weapon + 1);
    expect(r.after.hp).toBe(r.before.hp);
    expect(r.after.coins).toBe(0);
  });

  it('제 것이다: 엽전 +140, 아니면 혼이 난다(체력 -20%)', () => {
    const { win, lose } = bothWays('geumdokki', 1, 'coins', { coins: 0 });
    expect(win.after.coins).toBe(140);
    hurt(lose, 0.2);
    expect(lose.after.coins).toBe(0);
  });

  it('은으로 된 것은 없나: 띠 패 한 장', () => {
    cardOf(pick('geumdokki', 2), 'tti');
  });

  it('삼경에도 나온다', () => {
    expect(pick('geumdokki', 0, { act: 3 }).run.act).toBe(3);
  });
});

describe('tteokhalmeom 고개의 떡 할멈', () => {
  it('하나만 받는다: 체력 +20%', () => {
    healed(pick('tteokhalmeom', 0), 0.2);
  });

  it('전부 달라고 한다: 체력 +50%, 운 -0.2', () => {
    const r = pick('tteokhalmeom', 1, { hp: 0.2 });
    healed(r, 0.5);
    expect(stat(r, 'luck')).toBeCloseTo(baseStat('luck') - 0.2, 6);
    expect(notes(r)).toContain('할멈의 한마디. 운 -0.2');
  });

  it('광주리를 들어 준다: 피 패 한 장과 깃털 +4', () => {
    const r = pick('tteokhalmeom', 2);
    cardOf(r, 'pi');
    expect(r.after.feathers - r.before.feathers).toBe(4);
  });
});

describe('jumak 불 켜진 주막', () => {
  it('먹고 값을 둔다: 엽전 20닢에 체력 +45%', () => {
    const r = pick('jumak', 0, { act: 2, coins: 20, hp: 0.3 });
    expect(r.after.coins).toBe(0);
    healed(r, 0.45);
  });

  it('먹고 그냥 간다: 체력 +45%, 판 끝까지 엽전 -12%', () => {
    const r = pick('jumak', 1, { act: 2, hp: 0.3 });
    healed(r, 0.45);
    expect(stat(r, 'coinGain')).toBeCloseTo(baseStat('coinGain') - 0.12, 6);
    expect(notes(r)).toContain('외상값이 따라온다. 엽전 -12%');
  });

  it('장작만 넣어 주고 간다: 체력 +20%, 깃털 +3', () => {
    const r = pick('jumak', 2, { act: 2 });
    healed(r, 0.2);
    expect(r.after.feathers - r.before.feathers).toBe(3);
  });

  it('사경에도 나온다', () => {
    expect(pick('jumak', 2, { act: 4 }).run.act).toBe(4);
  });
});

describe('bamyeot 밤 엿장수', () => {
  it('엿을 산다: 엽전 20닢에 줍는 범위 +40%', () => {
    const base = baseStat('pickupRadius');
    const r = pick('bamyeot', 0, { coins: 20 });
    expect(r.after.coins).toBe(0);
    expect(stat(r, 'pickupRadius')).toBeCloseTo(base * 1.4, 6);
    expect(notes(r)).toContain('엿이 붙었다. 줍는 범위 +40%');
  });

  it('패와 바꾼다: 쥔 패 한 장이 나가고 열끗이나 띠가 들어온다', () => {
    // 늘 한 장이 들어오므로 두 갈래는 들어온 패의 급으로 가른다
    const seen = new Set<string>();
    for (let s = 0; s < 40 && seen.size < 2; s++) {
      const r = pick('bamyeot', 1, { seed: `ev1/bamyeot/swap/${s}`, cards: ['gaepyeong'] });
      expect(r.gains[0]).toEqual({ type: 'loseCard', id: 'gaepyeong' });
      expect(r.after.cards).not.toContain('gaepyeong');
      const c = r.gains.filter((g): g is { type: 'card'; id: string } => g.type === 'card');
      expect(c.length).toBe(1);
      const rank = Cards.get(c[0]!.id).rank;
      expect(['kkut', 'tti']).toContain(rank);
      expect(r.after.cards).toEqual([c[0]!.id]);
      seen.add(rank);
    }
    expect([...seen].sort()).toEqual(['kkut', 'tti']);
  });

  it('쥔 패가 없으면 바꿀 수 없다', () => {
    const run = Run.create(config('ev1/bamyeot/empty'), { seenStory: () => true });
    openEvent(run, 'bamyeot');
    const offer = run.offer;
    expect(offer?.kind === 'event' && offer.open?.[1]).toBe(false);
    expect(run.eventChoose(1)).toBe(false);
  });

  it('가위 장단만 듣는다: 판 끝까지 이동 속도 +4%', () => {
    const base = baseStat('moveSpeed');
    const r = pick('bamyeot', 2, { coins: 0 });
    expect(stat(r, 'moveSpeed')).toBeCloseTo(base * 1.04, 6);
    expect(notes(r)).toContain('가위 장단. 이동 속도 +4%');
  });
});

// ── 한 판 안에서 ────────────────────────────────────────────────────────────
// 위의 시험은 고른 그 자리의 장부를 본다. 아래는 사건을 닫고 다음 길목의 싸움에 들어가, 사건이 준 것이 싸움에서
// 실제로 일하는지 본다(줍는 범위 · 걸음 · 주운 엽전 · 단계 올림의 다시 뽑기 · 최대 체력 · 싸움 · 도감과 깃털).

/** 사건을 닫고 다음 길목을 싸움으로 바꿔 들어선다. 재는 동안 끼어들지 않게 연출가를 세우고 소품을 걷는다 */
function nextFight(run: Run): World {
  if (run.phase === 'offer') expect(run.eventDone()).toBe(true);
  expect(run.phase).toBe('map');
  const node = run.choices()[0]!;
  node.kind = 'fight';
  node.objective = 'purge';
  expect(run.pickNode(node.id)).toBe(true);
  expect(run.phase).toBe('combat');
  const w = run.world;
  w.director!.done = true;
  killAll(w);
  w.props.length = 0;
  w.propGrid.build(w.arena, w.props);
  w.breakables = 0;
  runTicks(w, Math.round(0.5 / DT), {}, () => w.pickups.every((pk) => pk.dead));
  return w;
}

const SECOND = Math.round(1 / DT);

describe('EV1 한 판 안에서: 사건이 준 것이 다음 싸움에서 일한다', () => {
  it('bamyeot 엿을 산다: 다음 싸움에서 낟알을 더 먼 데서 끌어온다 (가위 장단을 고른 판은 못 끈다)', () => {
    const base = baseStat('pickupRadius');
    const reach = (r: Picked): boolean => {
      const w = nextFight(r.run);
      const pk = spawnPickup(w, 'xp', r.p.x + base * 1.25, r.p.y, 1, 0);
      runTicks(w, SECOND);
      return pk.dead;
    };
    const yeot = pick('bamyeot', 0, { seed: 'ev1/play/yeot', coins: 20 });
    const plain = pick('bamyeot', 2, { seed: 'ev1/play/yeot', coins: 20 });
    expect(reach(yeot)).toBe(true);
    expect(stat(yeot, 'pickupRadius')).toBeCloseTo(base * 1.4, 6);
    expect(reach(plain)).toBe(false);
  });

  it('bamyeot 가위 장단만 듣는다: 다음 싸움에서 같은 1초에 4% 더 걷는다', () => {
    const walk = (r: Picked): number => {
      const w = nextFight(r.run);
      const x0 = r.p.x;
      runTicks(w, SECOND, { mx: 1 });
      return r.p.x - x0;
    };
    const fast = walk(pick('bamyeot', 2, { seed: 'ev1/play/walk' }));
    const plain = walk(pick('bamyeot', 0, { seed: 'ev1/play/walk', coins: 20 }));
    expect(plain).toBeGreaterThan(100);
    expect(fast / plain).toBeCloseTo(1.04, 4);
  });

  it('jumak 먹고 그냥 간다: 다음 싸움에서 주운 엽전이 12% 줄어든다 (값을 둔 판은 그대로)', () => {
    const purse = (r: Picked): number => {
      const w = nextFight(r.run);
      const c0 = r.p.coins;
      spawnPickup(w, 'coin', r.p.x + 10, r.p.y, 50, 0);
      runTicks(w, SECOND);
      return r.p.coins - c0;
    };
    const paid = purse(pick('jumak', 0, { act: 2, seed: 'ev1/play/jumak', coins: 20 }));
    const owed = purse(pick('jumak', 1, { act: 2, seed: 'ev1/play/jumak' }));
    expect(paid).toBe(50);
    expect(owed).toBe(44);
  });

  it('jeomjaengi 점괘를 바꿔 달란다: 다음 싸움의 단계 올림에서 다시 뽑기를 두 번 더 한다', () => {
    const rerolls = (r: Picked): number => {
      const w = nextFight(r.run);
      spawnPickup(w, 'xp', r.p.x + 10, r.p.y, 400, 0);
      for (let t = 0; t < 2 * SECOND && r.run.phase === 'combat'; t++) r.run.step([input()]);
      expect(r.run.phase).toBe('levelup');
      const offer = r.run.offer;
      if (offer?.kind !== 'levelup') throw new Error('단계 올림이 열리지 않았다');
      let n = 0;
      while (n < 10 && r.run.reroll()) n++;
      expect(offer.rerolls).toBe(0);
      return n;
    };
    const paid = rerolls(pick('jeomjaengi', 1, { act: 2, seed: 'ev1/play/reroll', coins: 50 }));
    const asked = rerolls(pick('jeomjaengi', 2, { act: 2, seed: 'ev1/play/reroll' }));
    expect(paid - asked).toBe(2);
  });

  it('seonangdang 엽전을 얹고 절한다: 다음 싸움에서도 최대 체력이 12 높다', () => {
    const r = pick('seonangdang', 1, { coins: 25 });
    nextFight(r.run);
    expect(r.p.maxHp).toBe(baseStat('maxHp') + 12);
  });

  it('geowi 돈통을 들고 뛴다: 그 경의 닭 무리가 실제로 오고, 이기면 싸움 길목의 보상을 받는다', () => {
    const r = pick('geowi', 1, { coins: 0, hp: 1 });
    expect(r.run.eventDone()).toBe(true);
    const w = r.run.world;
    expect(w.spec?.act).toBe(1);
    const table = new Set(Biomes.get(w.spec!.biomeId).spawns.map((s) => s.enemy));
    const seen = new Set<string>();
    let kills = 0;
    for (let t = 0; t < 120 * SECOND; t++) {
      const ph = r.run.phase;
      if (ph === 'offer' && r.run.offer?.kind === 'reward') break;
      if (ph === 'combat') {
        r.run.step([input()]);
        for (const e of w.enemies) if (!e.dead) seen.add(e.defId);
        if (t % 20 === 19) kills += killAll(w);
      } else if (ph === 'levelup') pilotStep(r.run);
      else break;
    }
    expect(r.run.phase).toBe('offer');
    expect(r.run.offer?.kind).toBe('reward');
    expect([...seen].some((id) => table.has(id))).toBe(true);
    expect(kills).toBeGreaterThan(0);
  });

  it('jangseung 모른다고 한다 · jeomjaengi 닭이 왜 우는지 묻는다: 판이 끝나면 굴의 도감이 열리고 깃털이 4닢 더 든다', () => {
    const play = (asked: boolean): { result: RunResult; cfg: RunConfig } => {
      const cfg = config('ev1/play/lore');
      let result: RunResult | null = null;
      const run = Run.create(cfg, {
        seenStory: () => true,
        ended: (x) => {
          result = x;
        },
      });
      toAct(run, 2);
      run.world.players[0]!.coins = 100;
      openEvent(run, 'jangseung');
      expect(run.eventChoose(asked ? 2 : 0)).toBe(true);
      expect(run.eventDone()).toBe(true);
      openEvent(run, 'jeomjaengi');
      expect(run.eventChoose(asked ? 2 : 0)).toBe(true);
      expect(run.eventDone()).toBe(true);
      run.abandon();
      if (result === null) throw new Error('판이 끝나지 않았다');
      return { result, cfg };
    };
    const asked = play(true);
    const not = play(false);
    expect(asked.result.feathers - not.result.feathers).toBe(4);
    const save = freshSave(0);
    applyResult(save, asked.result, runInfoFrom(asked.cfg)!, 0);
    const other = freshSave(0);
    applyResult(other, not.result, runInfoFrom(not.cfg)!, 0);
    for (const id of ['l.09.jangseung', 'l.20.geop']) {
      expect(Lores.get(id).when).toEqual({ counter: `lore:${id}`, gte: 1 });
      expect(save.codex.lore[id], id).toBe(true);
      expect(other.codex.lore[id] === true, id).toBe(false);
    }
  });
});

// ── 다른 콘텐츠와 함께 ──────────────────────────────────────────────────────

describe('EV1 다른 콘텐츠와 함께', () => {
  it('umul 달을 건져 본다: 달 패 둘을 쥐고 이기면 셋째가 들어와 족보 팔땡이 선다', () => {
    let stood = 0;
    for (let s = 0; s < 40 && stood === 0; s++) {
      const r = pick('umul', 1, { seed: `ev1/mix/palttaeng/${s}`, cards: ['dalmuri', 'songpyeon'] });
      if (!r.gains.some((g) => g.type === 'card')) {
        expect(r.p.sets).not.toContain('palttaeng');
        continue;
      }
      expect(r.p.sets).toContain('palttaeng');
      expect(stat(r, 'skillHaste')).toBeCloseTo(baseStat('skillHaste') + 0.1, 6);
      stood++;
    }
    expect(stood).toBe(1);
  });

  it('bamyeot 패와 바꾼다: 팔땡을 이룬 달 패 한 장이 나가면 족보가 내려간다(받은 패가 달이 아니면)', () => {
    let fell = 0;
    for (let s = 0; s < 40 && fell === 0; s++) {
      const r = pick('bamyeot', 1, { seed: `ev1/mix/swap/${s}`, cards: ['dalmuri', 'songpyeon', 'jeonghwasu'] });
      expect(r.before.cards.length).toBe(3);
      const moons = r.p.cards.filter((c) => Cards.get(c.defId).suit === 'moon').reduce((n, c) => n + c.stacks, 0);
      expect(r.p.sets.includes('palttaeng'), `${s}`).toBe(moons >= 3);
      expect(stat(r, 'skillHaste')).toBeCloseTo(baseStat('skillHaste') + (moons >= 3 ? 0.1 : 0), 6);
      if (moons < 3) fell++;
    }
    expect(fell).toBe(1);
  });

  it('jumak 외상(엽전 -12%)과 패 돼지꿈(엽전 +12%)은 서로 지운다', () => {
    const r = pick('jumak', 1, { act: 2, cards: ['dwaejikkum'] });
    expect(stat(r, 'coinGain')).toBeCloseTo(baseStat('coinGain'), 6);
    const w = nextFight(r.run);
    const c0 = r.p.coins;
    spawnPickup(w, 'coin', r.p.x + 10, r.p.y, 50, 0);
    runTicks(w, SECOND);
    expect(r.p.coins - c0).toBe(50);
  });

  it('seonangdang 젯밥(운 -0.2)과 umul 빌기(운 +0.2)를 한 판에 고르면 운은 제자리, 까닭은 둘 다 남는다', () => {
    const r = pick('seonangdang', 0, { seed: 'ev1/mix/luck' });
    const odds: [number, number, number, number] = [60, 30, 9, 1];
    const low = rankWeights(odds, stat(r, 'luck'));
    const fresh = rankWeights(odds, baseStat('luck'));
    // 운이 깎인 동안은 열끗 · 광의 몫이 준다
    expect(low[2]! / low[0]!).toBeLessThan(fresh[2]! / fresh[0]!);
    expect(low[3]! / low[0]!).toBeLessThan(fresh[3]! / fresh[0]!);
    expect(r.run.eventDone()).toBe(true);
    openEvent(r.run, 'umul');
    expect(r.run.eventChoose(2)).toBe(true);
    expect(stat(r, 'luck')).toBeCloseTo(baseStat('luck'), 6);
    expect(notes(r)).toEqual(['남의 젯밥을 먹었다. 운 -0.2', '우물에 빌었다. 운 +0.2']);
  });
});
