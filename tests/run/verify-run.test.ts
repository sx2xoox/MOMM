/**
 * 판 진행 층(engine-run) 검증: 보고서가 말한 것을 하나하나 깨 보려는 시험.
 *  어미 길목의 모든 갈래(그만두기 포함) · 우두머리 둘(첫째에게 지기 · 둘째에게 지기 · 황금알) · 엎어 둔 패의 빈 급 ·
 *  짧은 경 + 사냥철 · 장 없는 밤 · 빠른 밤의 손님 · 특전의 0 과 끝 · 곗돈 · 반닫이 · 카운터의 한 번 · 꼴 1 저장 · 차례 셈.
 */
import './_defs';
import { describe, expect, it } from 'vitest';
import { Rng } from '@/core/rng';
import { t } from '@/i18n/ko';
import { hurtPlayer } from '@/sim/damage';
import type { SimPlayer } from '@/sim/internal';
import { MAX_LEVEL } from '@/sim/build';
import { Bosses, Cards, defineBoss, defineCharacter, defineMutator } from '@/sim/registry';
import {
  accountXpFor,
  generateMap,
  HIDDEN_BOSS,
  interestOn,
  kkutOptions,
  MAP_COLS,
  OMEN_STORY,
  pilotStep,
  rollCard,
  SHORT_MAP_COLS,
} from '@/sim/run';
import type { OfferCtx, RunFlow } from '@/sim/run';
import { BOSS_HEAL } from '@/sim/run/scaling';
import { killAll } from '@/sim/testkit';
import type { MapNode, RunMap } from '@/sim/types';
import { byOrder, isSecondsCounter } from '@/ui/logic/codex';
import { config, playOut, Run, seek, toMap, tracedHooks, winFight } from './_defs';

const T = (ko: string): { ko: string } => ({ ko });
const quiet = { seenStory: (): boolean => true };
const me = (run: Run): SimPlayer => run.world.players[0] as SimPlayer;

const flagWhim = (flag: string): string => {
  const id = `r.v.${flag}`;
  defineMutator({ id, kind: 'whim', bounty: 0, name: T(flag), desc: T('시험 깃발.'), apply: (m) => void (m.flags[flag] = true) });
  return id;
};
const DOUBLE = flagWhim('doubleBoss');
defineCharacter({
  id: 'r.v.char',
  name: T('글방 손님'),
  epithet: T('시험용'),
  blurb: [T('시험한다.')],
  rig: 'test',
  base: { maxHp: 100, moveSpeed: 200 },
  weapon: 'r.gun',
  startSkill: 'r.s2',
  passive: { name: T('없음'), desc: T('없다.') },
  active: { name: T('막'), desc: T('막는다.'), cooldown: 6, icon: { motif: 'test' }, cast: (ctx) => ctx.addShield(15) },
  dash: { dist: 120, time: 0.2, iframes: 0.3, cooldown: 1, charges: 1 },
});
const QUICK = flagWhim('quickNight');
const NO_SHOPS = flagWhim('noShops');

/** 지금 싸움의 밤손님을 쓰러뜨리고 판이 끝날 때까지 민다 */
function wipe(run: Run, by: string): void {
  for (let i = 0; i < 30; i++) run.step([null]);
  const p = me(run);
  hurtPlayer(run.world, p, 99999, -1, by, p.x, p.y, null, true);
  for (let i = 0; i < 900 && run.phase === 'combat'; i++) run.step([null]);
}

/** 판을 kind 우두머리 싸움이 막 열릴 때까지 민다 (test 가 맞는 싸움에서 멈춘다) */
function toBoss(run: Run, test: (n: MapNode) => boolean): void {
  for (let guard = 0; guard < 20000 && run.phase !== 'ended'; guard++) {
    if (run.phase === 'combat') {
      if (run.node !== null && test(run.node)) return;
      winFight(run);
    } else if (!pilotStep(run)) throw new Error(`${run.phase} 에서 멈췄다`);
  }
  throw new Error('그 우두머리 싸움에 닿지 못했다');
}

// ── 어미: 풀리지 않은 콘텐츠 먼저 (아래에서 어미를 등록한다) ─────────────────

describe('어미 길목 — 우두머리가 아직 없을 때', () => {
  it('풀린 목록에 어미가 있어도 우두머리 정의가 없으면 길목이 붙지 않고 이긴 판으로 끝난다', () => {
    expect(Bosses.has(HIDDEN_BOSS)).toBe(false);
    const run = Run.create(config({ seed: 'v/eomi/none', unlocked: [HIDDEN_BOSS] }), quiet);
    toBoss(run, (n) => n.bossId === 'cheotdak');
    winFight(run);
    playOut(run);
    expect(run.result!.won).toBe(true);
    expect(run.result!.counters.quietCheotdak).toBe(1);
    expect(run.map.nodes.some((n) => n.bossId === HIDDEN_BOSS)).toBe(false);
  });
});

describe('어미 길목', () => {
  it('(등록)', () => {
    defineBoss({
      id: HIDDEN_BOSS,
      name: T('어미'),
      title: T('해를 품은 닭'),
      act: 0,
      look: { body: 'hen', size: 120, palette: { body: '#c8b79a' } },
      hp: 600,
      speed: 40,
      radius: 36,
      touch: 8,
      bar: { paper: '#eee', ink: '#a00', seal: '품', edge: 'ink' },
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
      intro: [T('뿌리 밑이 밝다.')],
      blurb: T('시험용 어미다.'),
      unlock: '뿌리 밑',
    });
    expect(Bosses.has(HIDDEN_BOSS)).toBe(true);
  });

  it('어미 싸움 중에 그만둬도 판은 이긴 판이다 (첫닭은 이미 넘었다)', () => {
    const run = Run.create(config({ seed: 'v/eomi/quit', unlocked: [HIDDEN_BOSS] }), quiet);
    toBoss(run, (n) => n.bossId === 'cheotdak');
    winFight(run);
    while (run.phase === 'story') run.ackStory();
    expect(run.node!.bossId).toBe(HIDDEN_BOSS);
    expect(run.phase).toBe('combat');
    run.abandon();
    const r = run.result!;
    expect(r.won).toBe(true);
    expect(r.killedBy).toBeNull();
    expect(r.counters.wins).toBe(1);
    expect(r.counters.dawns).toBeUndefined();
    expect(r.counters.quietCheotdak).toBe(1);
  });

  it('이야기꾼의 두 줄을 읽는 동안 그만둬도 이긴 판이다', () => {
    const run = Run.create(config({ seed: 'v/eomi/quit2', unlocked: [HIDDEN_BOSS] }), quiet);
    toBoss(run, (n) => n.bossId === 'cheotdak');
    winFight(run);
    expect(run.storyId).toBe(OMEN_STORY);
    run.abandon();
    expect(run.result!.won).toBe(true);
  });

  it('첫닭 싸움 중에 그만두면 여전히 진 판이다', () => {
    const run = Run.create(config({ seed: 'v/eomi/quit3', unlocked: [HIDDEN_BOSS] }), quiet);
    toBoss(run, (n) => n.bossId === 'cheotdak');
    run.abandon();
    expect(run.result!.won).toBe(false);
    expect(run.result!.counters.dawns).toBe(1);
  });

  it('어미를 넘겨도 경은 다섯만 넘긴 셈이다 (밤눈 경험치)', () => {
    const run = Run.create(config({ seed: 'v/eomi/xp', depth: 1, unlocked: [HIDDEN_BOSS] }), quiet);
    toBoss(run, (n) => n.bossId === 'cheotdak');
    winFight(run);
    while (run.phase === 'story') run.ackStory();
    winFight(run);
    playOut(run);
    const r = run.result!;
    expect(r.won).toBe(true);
    expect(r.bossKills.slice(-2)).toEqual(['cheotdak', HIDDEN_BOSS]);
    expect(r.accountXp).toBe(accountXpFor(r.time, 5, true));
    // 황금알: 경의 우두머리 다섯 + 이김 둘 (어미 · 첫닭은 경의 우두머리가 아니다)
    expect(r.eggs).toBe(5 + 2);
  });

  it('어미에게 지면 이긴 판 · killedBy 어미, 그리고 quietCheotdak 은 한 번만', () => {
    const { hooks, trace } = tracedHooks(() => true);
    const run = Run.create(config({ seed: 'v/eomi/lose', unlocked: [HIDDEN_BOSS] }), hooks);
    toBoss(run, (n) => n.bossId === 'cheotdak');
    winFight(run);
    while (run.phase === 'story') run.ackStory();
    wipe(run, HIDDEN_BOSS);
    const r = run.result!;
    expect(r.won).toBe(true);
    expect(r.killedBy).toBe(HIDDEN_BOSS);
    expect(r.counters.quietCheotdak).toBe(1);
    expect(trace.counters.quietCheotdak).toBe(1);
    expect(r.counters[`boss:${HIDDEN_BOSS}`]).toBeUndefined();
  });
});

describe('어미 길목 (함께하기: 방장 기기 + 손님 기기)', () => {
  it('손님 기기도 방장의 step(crows 0) 하나로 같은 어미 길목을 붙이고 같은 싸움에 든다', () => {
    const players = [
      { slot: 0, name: '방장', charId: 'r.char', local: true },
      { slot: 1, name: '손님', charId: 'r.char', local: false },
    ];
    const cfg = config({ seed: 'v/eomi/net', unlocked: [HIDDEN_BOSS], players });
    const toGuest: RunFlow[] = [];
    const toHost: RunFlow[] = [];
    const host = Run.create(cfg, { ...quiet, flow: (f) => void toGuest.push(f) }, { net: true });
    const guestCfg = JSON.parse(JSON.stringify({ ...cfg, players: players.map((p) => ({ ...p, local: p.slot === 1 })) })) as typeof cfg;
    const guest = Run.create(guestCfg, { ...quiet, flow: (f) => void toHost.push(f) }, { guest: true });
    const pump = (): void => {
      for (let i = 0; i < 64 && (toGuest.length > 0 || toHost.length > 0); i++) {
        while (toGuest.length > 0) guest.follow(toGuest.shift()!);
        while (toHost.length > 0) if (toHost.shift()!.t === 'done') host.remoteDone(1);
      }
    };
    const IDLE = { mx: 0, my: 0, aim: 0, aimDist: 200, fire: false, dash: false, skill: false, interact: false };
    /** 방장의 싸움 한 틱 (닭은 나오는 족족 쓰러진다) */
    const tick = (i: number): void => {
      const w = host.world;
      for (const p of w.players) (p as { iframes: number }).iframes = 1;
      if (i % 6 === 0) killAll(w, 0);
      for (const pk of w.pickups) pk.towardId = 0;
      host.step([IDLE, null]);
      w.fx.length = 0;
    };
    let i = 0;
    let atFinal = false;
    for (let guard = 0; guard < 400000 && host.phase !== 'ended'; guard++) {
      pump();
      if (host.phase === 'combat') {
        if (host.node?.bossId === 'cheotdak') atFinal = true;
        if (host.node?.bossId === HIDDEN_BOSS) break;
        tick(i++);
        continue;
      }
      let did = false;
      if (guest.offer !== null) did = pilotStep(guest) || did;
      if (host.phase === 'map' || host.phase === 'story' || host.offer !== null) did = pilotStep(host) || did;
      if (!did && guest.phase === 'story') did = guest.ackStory();
      if (!did && toGuest.length === 0 && toHost.length === 0) throw new Error(`멈췄다: 방장 ${host.phase} · 손님 ${guest.phase}`);
    }
    pump();
    expect(atFinal).toBe(true);
    expect(host.node?.bossId).toBe(HIDDEN_BOSS);
    expect(host.counter('quietCheotdak')).toBe(1);
    // 손님도 같은 자리에 같은 길목을 붙이고, 같은 싸움 번호로 어미 싸움에 들었다
    expect(guest.phase).toBe('combat');
    expect(guest.map.nodes.map((n) => [n.id, n.bossId ?? null])).toEqual(host.map.nodes.map((n) => [n.id, n.bossId ?? null]));
    expect(guest.node?.id).toBe(host.node?.id);
    expect(guest.world.spec!.bossId).toBe(HIDDEN_BOSS);
    expect(guest.world.spec!.seed).toBe(host.world.spec!.seed);
    expect(guest.counter('quietCheotdak')).toBe(1);
    expect(guest.depth).toBe(host.depth);
  });
});

// ── 우두머리 둘 ─────────────────────────────────────────────────────────────

describe('우두머리 둘 (doubleBoss)', () => {
  it('첫째에게 지면 진 판이고, 어느 우두머리도 잡은 것으로 세지 않는다', () => {
    const run = Run.create(config({ seed: 'v/double/lose1', depth: 1, whims: [DOUBLE] }), quiet);
    toBoss(run, (n) => n.kind === 'boss');
    const node = run.node!;
    expect(node.bossNext).toBeDefined();
    wipe(run, node.bossId!);
    const r = run.result!;
    expect(r.won).toBe(false);
    expect(r.killedBy).toBe(node.bossId);
    expect(r.bossKills).toEqual([]);
    expect(r.counters[`boss:${node.bossId}`]).toBeUndefined();
    expect(r.counters[`boss:${node.bossNext}`]).toBeUndefined();
    expect(r.counters.bossKills).toBeUndefined();
    expect(r.eggs).toBe(0);
  });

  it('첫째를 쓰러뜨리고 둘째에게 지면, 첫째는 잡은 우두머리로 센다 (깃털 · 황금알 · 카운터)', () => {
    const run = Run.create(config({ seed: 'v/double/lose2', depth: 1, whims: [DOUBLE] }), quiet);
    toBoss(run, (n) => n.kind === 'boss');
    const node = run.node!;
    const w = run.world;
    const first = w.combat.bossId;
    for (let i = 0; i < 60 * 120 && w.combat.bossId === first; i++) {
      for (const p of w.players) (p as { iframes: number }).iframes = 1;
      if (i % 6 === 0) killAll(w, 0);
      run.step([null]);
    }
    expect(w.enemyById.get(w.combat.bossId)!.boss!.defId).toBe(node.bossNext);
    wipe(run, node.bossNext!);
    const r = run.result!;
    expect(r.won).toBe(false);
    expect(r.killedBy).toBe(node.bossNext);
    expect(r.bossKills).toEqual([node.bossId]);
    expect(r.counters[`boss:${node.bossId}`]).toBe(1);
    expect(r.counters[`boss:${node.bossNext}`]).toBeUndefined();
    expect(r.counters.bossKills).toBe(1);
    // 깊이 1: 경의 우두머리 하나를 잡았다
    expect(r.eggs).toBe(1);
  });

  it('둘 다 넘기면 황금알과 깃털은 우두머리마다 센다 (meta.md 2장)', () => {
    const run = Run.create(config({ seed: 'v/double/eggs', depth: 1, whims: [DOUBLE] }), quiet);
    toBoss(run, (n) => n.kind === 'boss');
    winFight(run);
    const offer = run.offer!;
    expect(offer.kind === 'reward' && offer.from).toBe('boss');
    if (offer.kind !== 'reward') return;
    expect(offer.eggs).toBe(2);
    run.abandon();
    expect(run.result!.eggs).toBe(2);
    expect(run.result!.bossKills).toHaveLength(2);
  });

  it('오경: 경의 우두머리 길목만 둘째를 받고, 첫닭 길목은 따로 홀로 선다', () => {
    const run = Run.create(config({ seed: 'v/double/act5', whims: [DOUBLE] }), quiet);
    toBoss(run, (n) => n.bossId === 'cheotdak');
    const bosses = run.map.nodes.filter((n) => n.kind === 'boss');
    expect(bosses.map((n) => n.bossId)).toEqual(['r.boss5', 'cheotdak']);
    // 오경 견본에는 우두머리가 하나뿐이다
    for (const n of bosses) expect(n.bossNext).toBeUndefined();
    expect(run.world.spec!.bossNext).toBeUndefined();
  });
});

// ── 엎어 둔 패 ──────────────────────────────────────────────────────────────

describe('엎어 둔 패: 올린 급이 비었을 때', () => {
  const ctxOf = (run: Run, banished: string[], seed: string): OfferCtx => ({
    rng: new Rng(seed),
    unlocked: new Set(),
    banished: new Set(banished),
    act: 1,
    mods: run.mods,
    blind: true,
  });

  it('띠를 굴렸는데 열끗이 하나도 남지 않았으면 띠 그대로', () => {
    const run = Run.create(config({ seed: 'v/blind/empty' }), quiet);
    const kkuts = Cards.all().filter((c) => c.rank === 'kkut' && c.special !== true).map((c) => `card:${c.id}`);
    for (let i = 0; i < 40; i++) {
      const card = rollCard(me(run), ctxOf(run, kkuts, `tti/${i}`), [0, 1, 0, 0], new Set());
      expect(card).not.toBeNull();
      expect(card!.rank).toBe('tti');
    }
  });

  it('피를 굴렸는데 띠가 하나도 없으면 피 그대로 (열끗으로 두 급 뛰지 않는다)', () => {
    const run = Run.create(config({ seed: 'v/blind/empty2' }), quiet);
    const ttis = Cards.all().filter((c) => c.rank === 'tti').map((c) => `card:${c.id}`);
    for (let i = 0; i < 40; i++) {
      const card = rollCard(me(run), ctxOf(run, ttis, `pi/${i}`), [1, 0, 0, 0], new Set());
      expect(card!.rank).toBe('pi');
    }
  });

  it('열끗 · 광은 오르지 않는다', () => {
    const run = Run.create(config({ seed: 'v/blind/top' }), quiet);
    for (let i = 0; i < 40; i++) {
      expect(rollCard(me(run), ctxOf(run, [], `k/${i}`), [0, 0, 1, 0], new Set())!.rank).toBe('kkut');
      expect(rollCard(me(run), ctxOf(run, [], `g/${i}`), [0, 0, 0, 1], new Set())!.rank).toBe('gwang');
    }
  });
});

// ── 지도: 짧은 경 · 사냥철 · 장 없는 밤 ────────────────────────────────────

const hunts = (m: RunMap): number => m.nodes.filter((n) => n.kind === 'hunt').length;

describe('짧은 경 + 사냥철', () => {
  const avg = (extraHunt: boolean, cols: number): number => {
    let sum = 0;
    for (let i = 0; i < 300; i++) {
      sum += hunts(generateMap(new Rng(`v/short/${i}`), { act: 2, events: 9, hunts: true, bosses: ['r.boss2'], extraHunt, cols }));
    }
    return sum / 300;
  };

  it('짧은 지도에도 사냥철이면 사냥 길목이 하나 더 선다', () => {
    const plain = avg(false, SHORT_MAP_COLS);
    const extra = avg(true, SHORT_MAP_COLS);
    expect(plain).toBeGreaterThan(0.9);
    expect(extra - plain).toBeGreaterThan(0.5);
  });

  it('긴 지도의 사냥철은 그대로 하나 더', () => {
    expect(avg(true, MAP_COLS) - avg(false, MAP_COLS)).toBeGreaterThan(0.5);
  });

  it('짧은 지도의 사냥 길목은 서로 붙어 서지 않고, 첫 열 · 마지막 열에 서지 않는다', () => {
    for (let i = 0; i < 300; i++) {
      const map = generateMap(new Rng(`v/short/${i}`), { act: 2, events: 9, hunts: true, bosses: ['r.boss2'], extraHunt: true, cols: SHORT_MAP_COLS });
      const hs = map.nodes.filter((n) => n.kind === 'hunt');
      for (const h of hs) {
        expect(h.col).toBeGreaterThan(0);
        expect(h.col).toBeLessThan(SHORT_MAP_COLS - 1);
        for (const id of h.next) expect(map.nodes[id]!.kind).not.toBe('hunt');
      }
    }
  });

  it('긴 지도는 이 고침과 상관없이 전과 같다 (같은 씨앗 → 같은 지도)', () => {
    const a = generateMap(new Rng('v/long'), { act: 3, events: 9, hunts: true, bosses: ['r.boss3'], extraHunt: true });
    const b = generateMap(new Rng('v/long'), { act: 3, events: 9, hunts: true, bosses: ['r.boss3'], extraHunt: true, cols: MAP_COLS });
    expect(b).toEqual(a);
  });
});

describe('장 없는 밤 (판)', () => {
  it('판의 모든 경 지도에 장이 없다', () => {
    for (let i = 0; i < 6; i++) {
      const run = Run.create(config({ seed: `v/noshop/${i}`, whims: [NO_SHOPS] }), quiet);
      expect(run.map.nodes.some((n) => n.kind === 'shop')).toBe(false);
      // 우두머리 앞 열은 여전히 숨 돌릴 곳뿐이다
      const last = Math.max(...run.map.nodes.filter((n) => n.kind !== 'boss').map((n) => n.col));
      for (const n of run.map.nodes.filter((x) => x.col === last)) expect(n.kind).toBe('rest');
    }
  });
});

// ── 빠른 밤: 함께하기는 방장의 판 규칙을 따른다 ─────────────────────────────

describe('빠른 밤 (함께하기)', () => {
  it('손님 기기의 판은 방장이 보낸 설정의 변덕으로 같은 깃발을 든다', () => {
    const players = [
      { slot: 0, name: '방장', charId: 'r.char', local: true },
      { slot: 1, name: '손님', charId: 'r.char', local: false },
    ];
    const host = Run.create(config({ seed: 'v/quick/coop', whims: [QUICK], players }), quiet, { net: true });
    const guestCfg = config({ seed: 'v/quick/coop', whims: [QUICK], players: players.map((p) => ({ ...p, local: p.slot === 1 })) });
    const guest = Run.create(JSON.parse(JSON.stringify(guestCfg)), quiet, { guest: true });
    expect(host.mods.flags.quickNight).toBe(true);
    expect(guest.mods.flags.quickNight).toBe(true);
    expect(guest.mods).toEqual(host.mods);
    host.abandon();
    guest.abandon();
  });
});

// ── 특전: 0 단계와 끝 단계 ─────────────────────────────────────────────────

describe('특전의 0 과 끝', () => {
  it('":0" · 이상한 단계는 없는 것과 같다', () => {
    const run = Run.create(config({ seed: 'v/perk/zero', perks: [['scout:0', 'interest:0', 'actHeal:x', 'startSkill:-2', 'startKkut:0']] }), quiet);
    expect(run.scout).toBe(0);
    expect(run.phase).toBe('map');
  });

  it('망루는 가장 높은 이름표를 따른다', () => {
    expect(Run.create(config({ seed: 'v/perk/scout', perks: [['scout', 'scout:2']] }), quiet).scout).toBe(2);
    expect(Run.create(config({ seed: 'v/perk/scout', perks: [['scout']] }), quiet).scout).toBe(1);
  });

  it('곗돈: 정수 셈과 같고, 단계마다 15 닢에서 잘린다', () => {
    for (let rank = 0; rank <= 3; rank++) {
      for (let coins = -5; coins <= 1000; coins++) {
        const want = rank <= 0 || coins <= 0 ? 0 : Math.min(Math.floor((coins * rank) / 10), 15 * rank);
        expect(interestOn(coins, rank)).toBe(want);
      }
    }
    expect(interestOn(Number.NaN, 2)).toBe(0);
    expect(interestOn(100, Number.NaN)).toBe(0);
  });

  it('글방은 5단계에서 멈추고, 대장간은 시작 연장을 2단계로만 올린다', () => {
    const players = [{ slot: 0, name: '시험', charId: 'r.v.char', local: true }];
    const run = Run.create(config({ seed: 'v/perk/caps', players, perks: [['startSkill:9', 'startWeapon:3']] }), quiet);
    const p = me(run);
    expect(p.weapon.level).toBe(2);
    expect(p.skills.find((s) => s.defId === 'r.s2')!.level).toBe(MAX_LEVEL);
    expect(p.hp).toBe(p.maxHp);
    const none = Run.create(config({ seed: 'v/perk/caps', players, perks: [['startSkill:0']] }), quiet);
    expect(me(none).skills.find((s) => s.defId === 'r.s2')!.level).toBe(1);
    expect(me(none).weapon.level).toBe(1);
  });

  it('약탕기 1단계(이름표만)는 0.65', () => {
    const run = Run.create(config({ seed: 'acthealer', depth: 1, perks: [['actHeal']] }), quiet);
    toBoss(run, (n) => n.kind === 'boss');
    me(run).hp = 1;
    winFight(run);
    while (run.phase === 'levelup') pilotStep(run);
    const offer = run.offer!;
    if (offer.kind !== 'reward') throw new Error('보상이 아니다');
    expect(offer.heal).toBe(Math.round(me(run).maxHp * (BOSS_HEAL + 0.15)));
  });
});

describe('반닫이 (startKkut)', () => {
  it('줄 열끗이 하나도 없으면 빈 목록이다 (판은 곧장 지도로 간다)', () => {
    const run = Run.create(config({ seed: 'v/kkut/none' }), quiet);
    const kkuts = Cards.all().filter((c) => c.rank === 'kkut').map((c) => `card:${c.id}`);
    const ctx: OfferCtx = { rng: new Rng('k'), unlocked: new Set(), banished: new Set(kkuts), act: 1, mods: run.mods };
    expect(kkutOptions(me(run), ctx)).toEqual([]);
  });

  it('열끗이 둘뿐이면 둘만, 겹치지 않게', () => {
    const run = Run.create(config({ seed: 'v/kkut/two' }), quiet);
    const ctx: OfferCtx = { rng: new Rng('k2'), unlocked: new Set(), banished: new Set(), act: 1, mods: run.mods };
    const opts = kkutOptions(me(run), ctx);
    expect(opts.map((o) => o.id).sort()).toEqual(['r.kkut1', 'r.kkut2']);
  });

  it('반닫이는 엎어 두지 않고(blind 없음), 넘겨도 엽전을 주지 않는다', () => {
    const run = Run.create(config({ seed: 'v/kkut/blind', perks: [['startKkut']], whims: [flagWhim('blindCards')] }), quiet);
    const offer = run.offer!;
    expect(offer.kind === 'reward' && offer.opening).toBe(true);
    if (offer.kind !== 'reward') return;
    expect(offer.blind).toBeUndefined();
    expect(offer.skipCoins).toBeUndefined();
    const coins = me(run).coins;
    run.skipOffer();
    expect(me(run).coins).toBe(coins);
    toMap(run);
    expect(run.phase).toBe('map');
  });
});

// ── 카운터 ──────────────────────────────────────────────────────────────────

describe('카운터는 한 번, 그만두면 이긴 판의 것은 없다', () => {
  it('그만둔 판: coopWins · max:whimsWon · lostTo 없음, max:awakensRun 은 연 각성이 없으면 없음', () => {
    const players = [
      { slot: 0, name: '하나', charId: 'r.char', local: true },
      { slot: 1, name: '둘', charId: 'r.char', local: true },
    ];
    const run = Run.create(config({ seed: 'v/count/quit', whims: [QUICK, NO_SHOPS], players }), quiet);
    run.pickNode(run.choices()[0]!.id);
    run.abandon();
    const c = run.result!.counters;
    expect(c.coopWins).toBeUndefined();
    expect(c['max:whimsWon']).toBeUndefined();
    expect(c['max:awakensRun']).toBeUndefined();
    expect(Object.keys(c).some((k) => k.startsWith('lostTo:'))).toBe(false);
    expect(c.dawns).toBe(1);
  });

  it('이긴 판: 겹쳐 적은 변덕 · 깊이는 한 번만 센다', () => {
    const run = Run.create(config({ seed: 'v/count/whims', depth: 1, whims: [QUICK, QUICK, NO_SHOPS, 'r.d1', '없는 변덕'] }), quiet);
    playOut(run);
    expect(run.result!.won).toBe(true);
    expect(run.result!.counters['max:whimsWon']).toBe(2);
  });
});

// ── 판 저장: 꼴 1 ───────────────────────────────────────────────────────────

describe('꼴 1 저장 (바뀌기 전에 남긴 것)', () => {
  it('경 하나를 지나 남긴 꼴 1 저장도 이어서 끝까지 돌고, 다시 뜨면 꼴 2 다', () => {
    const run = Run.create(config({ seed: 'v/save/v1', whims: [DOUBLE] }), quiet);
    playOut(run, 9);
    toMap(run);
    expect(run.act).toBe(2);
    const old = JSON.parse(JSON.stringify(run.serialize())) as { v: number; map: { nodes: MapNode[] } };
    old.v = 1;
    for (const n of old.map.nodes) {
      delete n.bossNext;
      delete n.eliteId;
      delete n.eventId;
    }
    const back = Run.restore(old, quiet);
    expect((back.serialize() as { v: number }).v).toBe(2);
    playOut(back);
    expect(back.result).not.toBeNull();
    // 이어한 경은 둘째 우두머리를 미리 받지 못했지만, 다음 경부터는 받는다
    expect(back.result!.bossKills.length).toBeGreaterThanOrEqual(5);
  });
});

// ── 화면이 쓰는 차례 · 시간 ─────────────────────────────────────────────────

describe('차례와 시간 단위', () => {
  it('byOrder: order 있는 것을 작은 순으로, 없는 것은 그 뒤에 id 순으로', () => {
    const defs = [{ id: 'c' }, { id: 'b', order: 2 }, { id: 'a' }, { id: 'd', order: 1 }, { id: 'e', order: 2 }, { id: 'f', order: Number.NaN }];
    expect(byOrder(defs).map((d) => d.id)).toEqual(['d', 'b', 'e', 'a', 'c', 'f']);
    // 받은 목록은 건드리지 않는다
    expect(defs.map((d) => d.id)).toEqual(['c', 'b', 'a', 'd', 'e', 'f']);
  });

  it('놀이 시간 업적은 시간 단위로 읽힌다', () => {
    expect(isSecondsCounter('playSeconds')).toBe(true);
    expect(isSecondsCounter('kills')).toBe(false);
    expect(t('feats.hours', { a: '0', b: '200' })).toBe('0 / 200시간');
    expect(t('tale.bossEomi')).toBe('어미, 도로 앉은 뒤');
  });
});
