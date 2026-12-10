/**
 * 이어하기: 길목 경계에서 뜬 저장으로 판을 되살리면, 그 뒤의 길이 원래 판과 한 치도 다르지 않다.
 */
import './_defs';
import { describe, expect, it } from 'vitest';
import { giveCard, giveSkill, upgradeSkill } from '@/sim/build';
import { worldHash } from '@/sim/hash';
import type { SimPlayer } from '@/sim/internal';
import { killAll } from '@/sim/testkit';
import { pilotStep, RUN_SAVE_VERSION } from '@/sim/run';
import type { InputFrame } from '@/input/types';
import { config, openEvent, playOut, Run, toMap, tracedHooks } from './_defs';

const quiet = { seenStory: (): boolean => true };
const me = (run: Run): SimPlayer => run.world.players[0] as SimPlayer;
const roundTrip = (run: Run): Run => Run.restore(JSON.parse(JSON.stringify(run.serialize())), quiet);

/** 밤손님의 지금 모습 (구성, 수치, 보정치의 차례까지) */
function snapshot(run: Run): unknown {
  return run.world.players.map((p) => {
    const s = p as SimPlayer;
    return {
      hp: s.hp,
      maxHp: s.maxHp,
      coins: s.coins,
      level: s.level,
      weapon: [s.weapon.defId, s.weapon.level, s.weapon.awakened],
      skills: s.skills.map((k) => [k.defId, k.level, k.awakened]),
      cards: s.cards.map((c) => [c.defId, c.stacks]),
      sets: s.sets,
      counters: s.counters,
      revivesUsed: s.revivesUsed,
      kills: s.kills,
      sources: s.stats.sourceIds().map((id) => [id, s.stats.modsOf(id)]),
      stats: ['maxHp', 'damage', 'fireRate', 'moveSpeed', 'luck', 'armor', 'skillSlots', 'rerolls', 'revives'].map((id) => s.stats.get(id as 'maxHp')),
    };
  });
}

/** 같은 조작으로 한 틱. 돌고, 쏘고, 가끔 피한다 */
function scripted(tick: number): InputFrame {
  const a = tick * 0.021;
  return { mx: Math.cos(a), my: Math.sin(a), aim: a * 1.7, aimDist: 220, fire: true, dash: tick % 97 === 0, skill: tick % 211 === 0, interact: false };
}

/**
 * 두 판을 나란히 길목 nodes 개만큼 돌린다. 싸움에서는 같은 조작을 넣고 틱마다 세계가 같은지 본다.
 * 싸움이 길어지지 않게 둘 다 똑같이, 이따금 닭을 쓸어 낸다.
 */
function playTogether(a: Run, b: Run, nodes: number): number {
  let ticks = 0;
  const stop = a.depth + nodes;
  for (let guard = 0; guard < 200000 && a.phase !== 'ended' && a.depth < stop; guard++) {
    expect(b.phase).toBe(a.phase);
    if (a.phase === 'combat') {
      const f = scripted(a.world.tick);
      if (a.world.tick % 240 === 239) {
        killAll(a.world, 0);
        killAll(b.world, 0);
      }
      a.step([f]);
      b.step([f]);
      ticks++;
      expect(worldHash(b.world), `틱 ${a.world.tick}`).toBe(worldHash(a.world));
      a.world.fx.length = 0;
      b.world.fx.length = 0;
    } else {
      expect(JSON.stringify(b.offer)).toBe(JSON.stringify(a.offer));
      expect(b.storyId).toBe(a.storyId);
      const did = pilotStep(a);
      expect(pilotStep(b)).toBe(did);
      if (!did) throw new Error(`${a.phase} 에서 멈췄다`);
    }
  }
  expect(b.phase).toBe(a.phase);
  return ticks;
}

describe('저장과 되살리기', () => {
  it('지도에서만 저장할 수 있고, 저장은 JSON 으로 그대로 오간다', () => {
    const run = Run.create(config(), quiet);
    const saved = run.serialize();
    expect(JSON.parse(JSON.stringify(saved))).toEqual(saved);
    expect((saved as { v: number }).v).toBe(RUN_SAVE_VERSION);
    run.pickNode(run.choices()[0].id);
    expect(() => run.serialize()).toThrow();
    toMap(run);
    expect(() => run.serialize()).not.toThrow();
    // 저장은 판과 따로 논다: 판이 더 가도 저장은 그대로다
    const frozen = JSON.stringify(saved);
    playOut(run, 2);
    expect(JSON.stringify(saved)).toBe(frozen);
  });

  it('되살린 판은 저장한 판과 같은 모습이다', () => {
    const run = Run.create(config({ seed: 'save/same', metaMods: [[{ stat: 'maxHp', add: 20 }]], perks: [['startCard:2']] }), quiet);
    playOut(run, 5);
    expect(run.phase).toBe('map');
    const back = roundTrip(run);
    expect(back.phase).toBe('map');
    expect(back.serialize()).toEqual(run.serialize());
    expect(back.view()).toEqual(run.view());
    expect(snapshot(back)).toEqual(snapshot(run));
    expect(back.choices()).toEqual(run.choices());
    expect(back.kills).toBe(run.kills);
    expect(back.bossKills).toEqual(run.bossKills);
    expect(back.counter('cards')).toBe(run.counter('cards'));
    expect(back.config).toEqual(run.config);
    expect(back.offer).toBeNull();
    expect(back.result).toBeNull();
  });

  it('되살리는 동안에는 훅이 불리지 않는다', () => {
    const run = Run.create(config({ seed: 'save/hooks' }), quiet);
    playOut(run, 2);
    const { hooks, trace } = tracedHooks(() => true);
    const back = Run.restore(run.serialize(), hooks);
    expect(trace.phases).toEqual([]);
    expect(trace.saves).toBe(0);
    expect(trace.counters).toEqual({});
    back.pickNode(back.choices()[0].id);
    expect(trace.phases.length).toBeGreaterThan(0);
  });

  it('되살린 뒤의 두 길목은 원래 판과 똑같이 흘러간다 (같은 조작이면 틱마다 같은 세계)', () => {
    for (const seed of ['save/replay-a', 'save/replay-b', 'save/replay-c']) {
      const a = Run.create(config({ seed }), quiet);
      playOut(a, 3);
      const b = roundTrip(a);
      const ticks = playTogether(a, b, 2);
      expect(ticks).toBeGreaterThan(300);
      expect(a.depth).toBeGreaterThanOrEqual(5);
      expect(b.serialize()).toEqual(a.serialize());
      expect(snapshot(b)).toEqual(snapshot(a));
    }
  });

  it('경을 넘어가는 자리에서 되살려도 같다 (다음 경의 지도와 우두머리까지)', () => {
    const a = Run.create(config({ seed: 'save/act' }), quiet);
    while (a.phase !== 'ended' && !(a.phase === 'map' && a.choices().some((n) => n.kind === 'boss'))) {
      if (a.phase === 'map') playOut(a, 1);
      else toMap(a);
    }
    const b = roundTrip(a);
    playTogether(a, b, 3);
    expect(a.act).toBe(2);
    expect(b.act).toBe(2);
    expect(b.map).toEqual(a.map);
    expect(b.serialize()).toEqual(a.serialize());
  });

  it('여러 번 저장하고 되살려도 끝까지 같은 판이다', () => {
    const a = Run.create(config({ seed: 'save/long' }), quiet);
    let b = roundTrip(a);
    for (let i = 0; i < 7 && a.phase !== 'ended'; i++) {
      playOut(a, 3);
      playOut(b, 3);
      if (a.phase !== 'map') break;
      expect(b.serialize()).toEqual(a.serialize());
      b = roundTrip(b);
    }
    playOut(a);
    playOut(b);
    expect(a.result!.won).toBe(true);
    expect(b.result).toEqual(a.result);
  });

  it('판 내내 쌓인 것이 다 따라온다: 치운 것, 다시 뽑은 횟수, 본 사건, 사건의 보정', () => {
    const run = openEvent('r.shrine', { metaMods: [[{ stat: 'banishes', add: 3 }, { stat: 'rerolls', add: 3 }]] });
    run.eventChoose(0);
    run.eventDone();
    // 다음 싸움에서 단계를 올리며 다시 뽑고 치운다
    run.pickNode((run.choices().find((n) => n.kind === 'fight') ?? run.choices()[0]).id);
    if (run.phase === 'combat') {
      run.world.hooks.xp(run.xpNext);
      run.step([null]);
      run.reroll();
      const offer = run.offer!;
      if (offer.kind === 'levelup') {
        const at = offer.options.findIndex((o) => o.kind === 'card' || o.kind === 'skill');
        if (at >= 0) run.banish(at);
      }
    }
    toMap(run);
    const saved = run.serialize() as { seats: Array<{ banished: string[]; rerollsUsed: number; boons: unknown[]; notes: unknown[] }>; seenEvents: string[] };
    expect(saved.seenEvents).toContain('r.shrine');
    expect(saved.seats[0].boons.length).toBeGreaterThanOrEqual(2);
    expect(saved.seats[0].notes).toEqual([{ ko: '서낭의 기운' }]);
    const back = roundTrip(run);
    expect(back.notesOf(0)).toEqual(run.notesOf(0));
    expect(snapshot(back)).toEqual(snapshot(run));
    expect(back.serialize()).toEqual(saved);
    // 되살린 판에서도 남은 횟수가 같다
    for (const r of [run, back]) {
      r.pickNode((r.choices().find((n) => n.kind === 'fight') ?? r.choices()[0]).id);
      if (r.phase !== 'combat') continue;
      r.world.hooks.xp(r.xpNext);
      r.step([null]);
    }
    expect(JSON.stringify(back.offer)).toBe(JSON.stringify(run.offer));
  });

  it('족보가 늘려 준 칸의 다섯째 재주도 되살아난다', () => {
    const run = Run.create(config({ seed: 'save/five' }), quiet);
    const p = me(run);
    giveCard(p, 'r.pi4');
    giveCard(p, 'r.tti2');
    expect(p.sets).toContain('r.five');
    for (const id of ['r.s1', 'r.s2', 'r.s3', 'r.s4', 'r.s5']) expect(giveSkill(p, id)).toBe(true);
    upgradeSkill(p, 'r.s5');
    playOut(run, 1);
    expect(p.skills.length).toBe(5);
    const back = roundTrip(run);
    const q = me(back);
    expect(q.skills.map((s) => s.defId)).toEqual(p.skills.map((s) => s.defId));
    expect(q.skills.map((s) => s.level)).toEqual(p.skills.map((s) => s.level));
    expect(q.sets).toEqual(p.sets);
    expect(snapshot(back)).toEqual(snapshot(run));
  });

  it('콘텐츠가 스스로 건 보정은 길목을 넘겨도, 되살려도 남는다. 주인을 잃은 것은 걷힌다', () => {
    const run = Run.create(config({ seed: 'save/kept' }), quiet);
    const p = me(run);
    giveCard(p, 'r.pi2');
    // 패가 판 내내 키우는 최대 체력을 흉내 낸다
    p.stats.setMods('card:r.pi2#grow', [{ stat: 'maxHp', add: 14 }]);
    p.stats.setMods('card:r.pi3#stale', [{ stat: 'maxHp', add: 50 }]);
    playOut(run, 1);
    expect(p.stats.modsOf('card:r.pi2#grow')).toEqual([{ stat: 'maxHp', add: 14 }]);
    // r.pi3 은 들고 있지 않다 (보상으로 받지 않았다면)
    if (!p.cards.some((c) => c.defId === 'r.pi3')) expect(p.stats.modsOf('card:r.pi3#stale')).toEqual([]);
    const maxHp = p.maxHp;
    const hp = p.hp;
    const back = roundTrip(run);
    const q = me(back);
    expect(q.stats.modsOf('card:r.pi2#grow')).toEqual([{ stat: 'maxHp', add: 14 }]);
    expect(q.maxHp).toBe(maxHp);
    expect(q.hp).toBe(hp);
    expect(snapshot(back)).toEqual(snapshot(run));
  });

  it('체력은 저장한 그대로 돌아온다 (길목을 넘기며 차거나 깎이지 않는다)', () => {
    const run = Run.create(config({ seed: 'save/hp', whims: ['r.glass'] }), quiet);
    const p = me(run);
    giveCard(p, 'r.pi2');
    playOut(run, 1);
    p.hp = 17.5;
    const back = roundTrip(run);
    expect(me(back).hp).toBe(17.5);
    expect(me(back).maxHp).toBe(p.maxHp);
    playOut(back, 1);
    expect(me(back).maxHp).toBe(p.maxHp);
  });

  it('두 밤손님의 판도 되살아난다', () => {
    const players = [
      { slot: 0, name: '하나', charId: 'r.char', local: true },
      { slot: 1, name: '둘', charId: 'r.char', local: true },
    ];
    const run = Run.create(config({ seed: 'save/two', players }));
    playOut(run, 4);
    const back = roundTrip(run);
    expect(snapshot(back)).toEqual(snapshot(run));
    expect(back.world.players.length).toBe(2);
    expect(back.xpNext).toBe(run.xpNext);
    playOut(run, 2);
    playOut(back, 2);
    expect(back.serialize()).toEqual(run.serialize());
  });

  it('깨진 저장은 까닭을 말하며 거절한다', () => {
    const run = Run.create(config({ seed: 'save/bad' }), quiet);
    playOut(run, 2);
    const good = (): Record<string, unknown> => JSON.parse(JSON.stringify(run.serialize())) as Record<string, unknown>;
    expect(() => Run.restore(good(), quiet)).not.toThrow();
    for (const bad of [null, undefined, 3, 'x', {}, []]) expect(() => Run.restore(bad, quiet)).toThrow(/이어할 수 없는 저장/);
    const tweak = (fn: (s: Record<string, any>) => void): unknown => {
      const s = good();
      fn(s);
      return s;
    };
    expect(() => Run.restore(tweak((s) => (s.v = 999)), quiet)).toThrow(/저장 꼴/);
    expect(() => Run.restore(tweak((s) => (s.config.players[0].charId = '없는 손님')), quiet)).toThrow(/없는 밤손님/);
    expect(() => Run.restore(tweak((s) => (s.biomeId = '없는 경')), quiet)).toThrow(/없는 경/);
    expect(() => Run.restore(tweak((s) => (s.map.at = 9999)), quiet)).toThrow(/지도/);
    expect(() => Run.restore(tweak((s) => (s.map.nodes[0].next = [0])), quiet)).toThrow(/길/);
    expect(() => Run.restore(tweak((s) => (s.seats[0].weapon.defId = '없는 연장')), quiet)).toThrow(/연장/);
    expect(() => Run.restore(tweak((s) => (s.level = 'x')), quiet)).toThrow(/level/);
    expect(() => Run.restore(tweak((s) => delete s.seats), quiet)).toThrow();
    // 없어진 패·재주는 조용히 빠진다 (판은 이어진다)
    const back = Run.restore(
      tweak((s) => {
        s.seats[0].cards.push({ defId: '없어진 패', stacks: 2 });
        s.seats[0].skills.push({ defId: '없어진 재주', level: 2, awakened: false });
      }),
      quiet,
    );
    expect(me(back).cards.some((c) => c.defId === '없어진 패')).toBe(false);
    expect(me(back).skills.some((s) => s.defId === '없어진 재주')).toBe(false);
    playOut(back, 1);
    expect(back.phase).toBe('map');
  });
});
