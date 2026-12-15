/**
 * 판 하나의 흐름: 이야기 → 지도 → 싸움 → 보상 → … → 우두머리 → 다음 경 → 끝.
 * 싸움은 곧바로 끝내고(닭이 나오는 족족 쓰러뜨린다) 판 진행 층이 국면을 제대로 넘기는지 본다.
 */
import './_defs';
import { describe, expect, it } from 'vitest';
import { hurtPlayer } from '@/sim/damage';
import type { SimPlayer } from '@/sim/internal';
import { buildRunMods, MAP_COLS, pilotStep, xpToNext } from '@/sim/run';
import type { MapNode } from '@/sim/types';
import { cardStacks, giveCard } from '@/sim/build';
import { Cards } from '@/sim/registry';
import { config, playOut, Run, seek, toMap, tracedHooks, winFight } from './_defs';

const seenAll = (): boolean => true;
const quiet = { seenStory: seenAll };
const me = (run: Run): SimPlayer => run.world.players[0] as SimPlayer;
const firstOf = (run: Run, kind: MapNode['kind']): MapNode | undefined => run.choices().find((n) => n.kind === kind);

describe('판의 시작', () => {
  it('혼자면 이야기부터: 첫머리 → 밤손님 → 초경, 다 읽으면 지도', () => {
    const { hooks, trace } = tracedHooks();
    const run = Run.create(config(), hooks);
    // 만드는 동안에는 훅이 불리지 않는다
    expect(trace.phases).toEqual([]);
    expect(run.phase).toBe('story');
    expect(run.storyId).toBe('r.intro');
    expect(run.pickNode(0)).toBe(false);
    expect(run.ackStory()).toBe(true);
    expect(run.storyId).toBe('r.hello');
    run.ackStory();
    expect(run.storyId).toBe('r.act1');
    expect(run.phase).toBe('story');
    run.ackStory();
    expect(run.phase).toBe('map');
    expect(run.storyId).toBeNull();
    expect(trace.phases).toEqual(['story', 'story', 'map']);
    expect(trace.saves).toBe(1);
    expect(run.ackStory()).toBe(false);
  });

  it('본 이야기는 다시 나오지 않는다', () => {
    const run = Run.create(config(), { seenStory: (id) => id !== 'r.act1' });
    expect(run.storyId).toBe('r.act1');
    run.ackStory();
    expect(run.phase).toBe('map');
    expect(Run.create(config(), quiet).phase).toBe('map');
  });

  it('여럿이면 이야기는 나오지 않는다', () => {
    const players = [
      { slot: 0, name: '하나', charId: 'r.char', local: true },
      { slot: 1, name: '둘', charId: 'r.char', local: true },
    ];
    const run = Run.create(config({ players }));
    expect(run.phase).toBe('map');
    expect(run.storyId).toBeNull();
  });

  it('처음 상태: 초경, 1단계, 첫 열의 길목들', () => {
    const run = Run.create(config(), quiet);
    expect(run.act).toBe(1);
    expect(run.depth).toBe(0);
    expect(run.level).toBe(1);
    expect(run.xp).toBe(0);
    expect(run.xpNext).toBe(xpToNext(1));
    expect(run.biomeId).toBe('r.act1');
    expect(run.map.at).toBe(-1);
    expect(run.node).toBeNull();
    expect(run.offer).toBeNull();
    expect(run.result).toBeNull();
    expect(run.choices().length).toBeGreaterThanOrEqual(2);
    expect(run.choices().every((n) => n.col === 0 && n.kind === 'fight')).toBe(true);
    expect(me(run).hp).toBe(me(run).maxHp);
  });

  it('밤손님이 없으면 만들 수 없다', () => {
    expect(() => Run.create(config({ players: [] }))).toThrow();
  });
});

describe('길목 하나', () => {
  it('싸움 → 보상 → 지도', () => {
    const { hooks, trace } = tracedHooks(seenAll);
    const run = Run.create(config(), hooks);
    expect(run.pickNode(9999)).toBe(false);
    const node = run.choices()[0];
    expect(run.pickNode(node.id)).toBe(true);
    expect(run.phase).toBe('combat');
    expect(run.node).toBe(run.map.nodes[node.id]);
    expect(run.node!.visited).toBe(true);
    expect(run.world.inCombat).toBe(true);
    expect(run.world.combat.objective).toBe('purge');
    // 싸우는 중에는 길목을 고를 수 없다
    expect(run.pickNode(run.map.nodes[node.id].next[0])).toBe(false);
    expect(() => run.serialize()).toThrow();

    const coinsBefore = me(run).coins;
    winFight(run);
    expect(run.phase).toBe('offer');
    const offer = run.offer!;
    expect(offer.kind).toBe('reward');
    if (offer.kind !== 'reward') return;
    expect(offer.from).toBe('fight');
    expect(offer.options.length).toBe(3);
    expect(offer.coins).toBeGreaterThan(0);
    expect(me(run).coins).toBeGreaterThanOrEqual(coinsBefore + offer.coins);
    expect(run.time).toBeGreaterThan(0);
    expect(run.depth).toBe(0);

    const cards = me(run).cards.reduce((a, c) => a + c.stacks, 0);
    expect(run.choose(7)).toBe(false);
    expect(run.choose(0)).toBe(true);
    expect(me(run).cards.reduce((a, c) => a + c.stacks, 0)).toBe(cards + 1);
    expect(run.phase).toBe('map');
    expect(run.depth).toBe(1);
    expect(run.world.inCombat).toBe(false);
    expect(run.choices().map((n) => n.id)).toEqual(run.map.nodes[node.id].next);
    expect(trace.saves).toBe(1);
    expect(trace.phases[0]).toBe('combat');
    expect(trace.phases[trace.phases.length - 1]).toBe('map');
    expect(trace.counters.cards).toBe(me(run).cards.reduce((a, c) => a + c.stacks, 0));
    expect(run.kills).toBeGreaterThan(0);
  });

  it('그새 받을 수 없게 된 것은 고를 수 없다. 다른 것을 고르거나 넘긴다', () => {
    const run = Run.create(config(), quiet);
    run.pickNode(run.choices()[0].id);
    winFight(run);
    const offer = run.offer!;
    if (offer.kind !== 'reward') throw new Error('보상이 아니다');
    const id = offer.options[0].id;
    const max = Cards.get(id).maxStacks ?? { pi: 5, tti: 3, kkut: 2, gwang: 1 }[Cards.get(id).rank];
    while (cardStacks(me(run), id) < max) giveCard(me(run), id);
    expect(run.choose(0)).toBe(false);
    expect(run.phase).toBe('offer');
    expect(run.offer).toBe(offer);
    expect(run.choose(1)).toBe(true);
    expect(run.phase).toBe('map');
  });

  it('훅은 일부만 줘도 되고, 빈 칸이 있어도 된다', () => {
    const phases: string[] = [];
    const run = Run.create(config(), { phase: (p) => void phases.push(p), counter: undefined, seenStory: seenAll });
    run.pickNode(run.choices()[0].id);
    winFight(run);
    run.skipOffer();
    expect(phases).toContain('combat');
    expect(phases[phases.length - 1]).toBe('map');
  });

  it('보상은 넘길 수 있다', () => {
    const run = Run.create(config(), quiet);
    run.pickNode(run.choices()[0].id);
    winFight(run);
    const cards = me(run).cards.length;
    expect(run.skipOffer()).toBe(true);
    expect(me(run).cards.length).toBe(cards);
    expect(run.phase).toBe('map');
  });

  it('시작하자마자 접은 판은 빈 판이다: 나아간 것도, 나설 때의 깃털도 없다', () => {
    const now = Run.create(config(), quiet);
    now.abandon();
    expect(now.result!.idle).toBe(true);
    expect(now.result!.reach).toBe(0);
    expect(now.result!.feathers).toBe(0);

    // 첫 싸움 가운데서 접어도 같다 (서 있는 길목은 끝내야 센다)
    const mid = Run.create(config(), quiet);
    mid.pickNode(mid.choices()[0].id);
    for (let i = 0; i < 30; i++) mid.step([null]);
    mid.abandon();
    expect(mid.result!.idle).toBe(true);
    expect(mid.result!.reach).toBe(0);
  });

  it('길목 하나를 끝내고 접으면 그만큼 나아간 판이다', () => {
    const run = Run.create(config(), quiet);
    run.pickNode(run.choices()[0].id);
    winFight(run);
    expect(run.skipOffer()).toBe(true);
    expect(run.phase).toBe('map');
    run.abandon();
    const r = run.result!;
    expect(r.idle).toBe(false);
    // 경 하나는 끝 우두머리까지 MAP_COLS + 1 열
    expect(r.reach).toBeCloseTo(1 / (MAP_COLS + 1), 6);
    expect(r.feathers).toBeGreaterThan(0);
  });

  it('쓰러지면 판이 끝난다: 날이 밝았다', () => {
    const { hooks, trace } = tracedHooks(seenAll);
    const run = Run.create(config(), hooks);
    run.pickNode(run.choices()[0].id);
    for (let i = 0; i < 30; i++) run.step([null]);
    const p = me(run);
    hurtPlayer(run.world, p, 99999, -1, 'r.leader', p.x, p.y, null, true);
    for (let i = 0; i < 600 && run.phase === 'combat'; i++) run.step([null]);
    expect(run.phase).toBe('ended');
    const r = run.result!;
    expect(r.won).toBe(false);
    expect(r.killedBy).toBe('r.leader');
    expect(r.act).toBe(1);
    expect(r.counters.runs).toBe(1);
    expect(r.counters.dawns).toBe(1);
    expect(r.counters.wins).toBeUndefined();
    expect(r.counters['char:r.char']).toBe(1);
    expect(r.counters['max:depthWon']).toBeUndefined();
    // 첫 길목에서 쓰러졌다: 끝낸 길목이 없으니 나설 때의 깃털도, 나아간 만큼도 없다. 스스로 접은 것이 아니니 빈 판은 아니다
    expect(r.feathers).toBe(0);
    expect(r.reach).toBe(0);
    expect(r.idle).toBe(false);
    expect(r.eggs).toBe(0);
    expect(r.build.charId).toBe('r.char');
    expect(trace.ended).toBe(1);
    // 끝난 판은 아무것도 받지 않는다
    expect(run.pickNode(0)).toBe(false);
    expect(run.choose(0)).toBe(false);
    expect(pilotStep(run)).toBe(false);
    run.abandon();
    expect(trace.ended).toBe(1);
  });

  it('그만두면 진 판으로 끝난다', () => {
    const { hooks, trace } = tracedHooks(seenAll);
    const run = Run.create(config(), hooks);
    run.pickNode(run.choices()[0].id);
    winFight(run);
    run.abandon();
    expect(run.phase).toBe('ended');
    expect(run.offer).toBeNull();
    expect(run.result!.won).toBe(false);
    expect(run.result!.killedBy).toBeNull();
    expect(trace.ended).toBe(1);
  });
});

describe('단계 올림', () => {
  it('낟알이 차면 싸움이 멈추고 셋 가운데 하나를 고른다', () => {
    const run = Run.create(config(), quiet);
    run.pickNode(run.choices()[0].id);
    run.world.hooks.xp(run.xpNext);
    run.step([null]);
    expect(run.phase).toBe('levelup');
    expect(run.level).toBe(2);
    expect(me(run).level).toBe(2);
    expect(run.world.paused).toBe(true);
    const offer = run.offer!;
    expect(offer.kind).toBe('levelup');
    if (offer.kind !== 'levelup') return;
    expect(offer.options.length).toBe(3);
    expect(offer.pending).toBe(0);
    expect(offer.rerolls).toBe(1);
    const tick = run.world.tick;
    run.step([null]);
    expect(run.world.tick).toBe(tick);
    expect(run.choose(0)).toBe(true);
    expect(run.phase).toBe('combat');
    expect(run.world.paused).toBe(false);
    run.step([null]);
    expect(run.world.tick).toBe(tick + 1);
  });

  it('한꺼번에 여러 단계가 오르면 차례로 고른다', () => {
    const run = Run.create(config(), quiet);
    run.pickNode(run.choices()[0].id);
    run.world.hooks.xp(xpToNext(1) + xpToNext(2) + xpToNext(3) + 1);
    run.step([null]);
    expect(run.level).toBe(4);
    expect(run.xp).toBe(1);
    const pending: number[] = [];
    while (run.phase === 'levelup') {
      const offer = run.offer!;
      if (offer.kind === 'levelup') pending.push(offer.pending);
      run.choose(0);
    }
    expect(pending).toEqual([2, 1, 0]);
    expect(run.phase).toBe('combat');
  });

  it('다시 뽑기는 남은 만큼만, 넘기면 아무것도 얻지 않는다', () => {
    const run = Run.create(config(), quiet);
    run.pickNode(run.choices()[0].id);
    run.world.hooks.xp(run.xpNext);
    run.step([null]);
    expect(run.reroll()).toBe(true);
    const offer = run.offer!;
    expect(offer.kind === 'levelup' && offer.rerolls).toBe(0);
    expect(run.reroll()).toBe(false);
    // 치우기는 스탯이 있어야 한다
    expect(run.banish(0)).toBe(false);
    const before = JSON.stringify([me(run).cards, me(run).skills, me(run).weapon.level]);
    expect(run.skipOffer()).toBe(true);
    expect(JSON.stringify([me(run).cards, me(run).skills, me(run).weapon.level])).toBe(before);
    expect(run.phase).toBe('combat');
  });

  it('싸움이 끝나는 틱에 단계가 오르면, 단계부터 고르고 보상으로 간다', () => {
    const run = Run.create(config(), quiet);
    run.pickNode(run.choices()[0].id);
    const kinds: string[] = [];
    for (let i = 0; i < 20000 && run.phase !== 'map'; i++) {
      if (run.phase === 'combat') {
        // 끝나기 직전까지 낟알을 넉넉히 넣어 둔다
        if (run.world.combat.cleared && run.xp < run.xpNext) run.world.hooks.xp(run.xpNext - run.xp);
        winFightTick(run);
      } else {
        kinds.push(run.offer!.kind);
        run.choose(0);
      }
    }
    expect(kinds[kinds.length - 1]).toBe('reward');
    expect(kinds).toContain('levelup');
    expect(kinds.indexOf('reward')).toBe(kinds.length - 1);
  });
});

/** winFight 의 한 틱 */
function winFightTick(run: Run): void {
  const before = run.phase;
  if (before !== 'combat') return;
  const w = run.world;
  for (const p of w.players) (p as SimPlayer).iframes = 1;
  for (const e of w.enemies) if (!e.dead && e.spawnT <= 0) (e as { hp: number }).hp = Math.min(e.hp, 0.5);
  run.step([{ mx: 0, my: 0, aim: 0, aimDist: 200, fire: true, dash: false, skill: false, interact: false }]);
  w.fx.length = 0;
}

describe('판 하나를 끝까지', () => {
  it('다섯 경과 끝 우두머리를 넘기면 밤을 지켰다', () => {
    const { hooks, trace } = tracedHooks(seenAll);
    const run = Run.create(config({ seed: 'whole' }), hooks);
    const acts: number[] = [];
    const biomes: string[] = [];
    for (let guard = 0; guard < 20000 && run.phase !== 'ended'; guard++) {
      if (run.phase === 'map' && run.map.at < 0) {
        acts.push(run.act);
        biomes.push(run.biomeId);
        expect(run.map.act).toBe(run.act);
      }
      if (run.phase === 'combat') winFight(run);
      else if (!pilotStep(run)) throw new Error(`${run.phase} 에서 멈췄다`);
    }
    expect(acts).toEqual([1, 2, 3, 4, 5]);
    expect(biomes).toEqual(['r.act1', 'r.act2', 'r.act3', 'r.act4', 'r.act5']);
    const r = run.result!;
    expect(r.won).toBe(true);
    expect(r.act).toBe(5);
    expect(r.killedBy).toBeNull();
    expect(r.depth).toBe(0);
    expect(r.bossKills.length).toBe(6);
    expect(r.bossKills.slice(1)).toEqual(['r.boss2', 'r.boss3', 'r.boss4', 'r.boss5', 'cheotdak']);
    expect(['r.boss1', 'r.boss1b']).toContain(r.bossKills[0]);
    expect(trace.bosses).toEqual(r.bossKills);
    // 경마다 길목 일곱과 우두머리 하나, 오경은 끝 우두머리까지
    expect(run.depth).toBe(5 * (MAP_COLS + 1) + 1);
    expect(r.level).toBe(run.level);
    expect(r.level).toBeGreaterThan(5);
    expect(r.time).toBeGreaterThan(0);
    expect(r.kills).toBeGreaterThan(100);
    const c = r.counters;
    expect(c.runs).toBe(1);
    expect(c.wins).toBe(1);
    expect(c.dawns).toBeUndefined();
    expect(c.kills).toBe(r.kills);
    expect(c.bossKills).toBe(6);
    expect(c['boss:cheotdak']).toBe(1);
    expect(c['kill:r.minion']).toBeGreaterThan(0);
    expect(c['char:r.char']).toBe(1);
    expect(c['win:r.char']).toBe(1);
    expect(c[`weapon:${r.build.weapon.defId}`]).toBe(1);
    expect(c['max:act']).toBe(5);
    expect(c['max:depthWon']).toBe(0);
    expect(c['max:level']).toBe(r.level);
    expect(c.playSeconds).toBeCloseTo(r.time, 1);
    expect(c['max:endless']).toBeUndefined();
    expect(r.feathers).toBeGreaterThanOrEqual(250);
    expect(r.feathers).toBeLessThanOrEqual(430);
    expect(r.eggs).toBe(2);
    expect(r.accountXp).toBe(Math.round(r.time / 4) + 5 * 40 + 150);
    expect(trace.ended).toBe(1);
    expect(trace.phases[trace.phases.length - 1]).toBe('ended');
    // 지도에 설 때마다 저장 신호가 한 번 (만들 때의 첫 지도는 빼고: 그때는 아직 훅이 불리지 않는다)
    expect(trace.saves).toBe(run.depth - 1);
    // 훅으로 나간 통계는 결과의 통계와 같다 (끝에서 덧붙는 것만 빼고)
    for (const key of ['cards', 'coins', 'bossKills', 'chests', 'events', 'kill:r.leader']) {
      if (trace.counters[key] !== undefined) expect(c[key], key).toBe(trace.counters[key]);
    }
    expect(JSON.parse(JSON.stringify(r))).toEqual(r);
  });

  it('우두머리를 넘기면 체력이 차고, 그 경의 길은 거기서 끝난다', () => {
    const { hooks, trace } = tracedHooks((id) => id !== 'r.b1' && id !== 'r.act2');
    const run = Run.create(config({ seed: 'boss' }), hooks);
    while (run.phase !== 'ended' && !(run.phase === 'map' && firstOf(run, 'boss'))) {
      if (run.phase === 'combat') winFight(run);
      else pilotStep(run);
    }
    const boss = firstOf(run, 'boss')!;
    expect(boss.col).toBe(MAP_COLS);
    const p = me(run);
    p.hp = 10;
    run.pickNode(boss.id);
    expect(trace.bosses).toEqual([boss.bossId]);
    expect(run.world.combat.objective).toBe('boss');
    winFight(run);
    const offer = run.offer!;
    expect(offer.kind).toBe('reward');
    if (offer.kind !== 'reward') return;
    expect(offer.from).toBe('boss');
    expect(offer.heal).toBeGreaterThan(0);
    expect(p.hp).toBeCloseTo(10 + offer.heal!, 5);
    expect(offer.eggs).toBeUndefined();
    expect(run.bossKills).toEqual([boss.bossId]);
    run.choose(0);
    // 그 우두머리의 이야기가 있으면 그것부터, 그다음 이경의 이야기
    if (boss.bossId === 'r.boss1') {
      expect(run.storyId).toBe('r.b1');
      run.ackStory();
    }
    expect(run.storyId).toBe('r.act2');
    expect(run.act).toBe(2);
    run.ackStory();
    expect(run.phase).toBe('map');
    expect(run.map.at).toBe(-1);
    expect(run.depth).toBe(MAP_COLS + 1);
  });

  it('깊이 1 부터는 경의 우두머리가 황금알을 남긴다', () => {
    const run = Run.create(config({ seed: 'eggs', depth: 1 }), quiet);
    while (run.phase !== 'ended' && run.act === 1) {
      if (run.phase === 'combat') winFight(run);
      else {
        const offer = run.offer;
        if (offer && offer.kind === 'reward' && offer.from === 'boss') expect(offer.eggs).toBe(1);
        pilotStep(run);
      }
    }
    run.abandon();
    expect(run.result!.eggs).toBe(1);
    expect(run.result!.depth).toBe(1);
    expect(run.result!.counters['max:depthWon']).toBeUndefined();
  });

  it('끝없는 밤은 오경 뒤로도 이어지고, 초경의 무대부터 다시 돈다', () => {
    const run = Run.create(config({ seed: 'endless', mode: 'endless' }), quiet);
    while (run.phase !== 'ended' && run.act < 7) {
      if (run.phase === 'combat') winFight(run);
      else if (!pilotStep(run)) throw new Error('멈췄다');
      if (run.act === 5) expect(run.map.nodes.some((n) => n.bossId === 'cheotdak')).toBe(false);
    }
    expect(run.phase).toBe('map');
    expect(run.act).toBe(7);
    expect(run.biomeId).toBe('r.act2');
    expect(run.result).toBeNull();
    expect(run.counter('max:endless')).toBe(run.depth);
    expect(run.depth).toBe(6 * (MAP_COLS + 1));
    run.abandon();
    const r = run.result!;
    expect(r.won).toBe(false);
    expect(r.act).toBe(7);
    expect(r.counters['max:endless']).toBe(run.depth);
    expect(r.counters['max:act']).toBe(7);
  });

  it('같은 씨앗이면 같은 판이 나온다 (오늘의 밤)', () => {
    const play = (): string => {
      const run = Run.create(config({ seed: 'daily-2026-12-10', mode: 'daily' }), quiet);
      playOut(run, 6);
      return JSON.stringify([run.serialize(), run.view()]);
    };
    const a = play();
    expect(play()).toBe(a);
    const other = Run.create(config({ seed: 'daily-2026-12-11', mode: 'daily' }), quiet);
    playOut(other, 6);
    expect(JSON.stringify([other.serialize(), other.view()])).not.toBe(a);
  });

  it('어느 경에도 속하지 않는 우두머리(act 0)는 풀려 있어도 지도에 미리 서지 않는다', () => {
    const run = Run.create(config({ seed: 'hidden', unlocked: ['r.hidden'] }), quiet);
    while (run.phase !== 'ended' && run.act < 5) {
      if (run.phase === 'combat') winFight(run);
      else pilotStep(run);
    }
    const bosses = run.map.nodes.filter((n) => n.kind === 'boss').map((n) => n.bossId);
    expect(bosses).toEqual(['r.boss5', 'cheotdak']);
    playOut(run);
    expect(run.result!.won).toBe(true);
    expect(run.result!.bossKills.slice(-2)).toEqual(['r.boss5', 'cheotdak']);
  });
});

describe('깊이와 변덕', () => {
  it('깊이는 그 단계까지의 규칙이 쌓이고, 변덕은 켠 것만 걸린다', () => {
    expect(buildRunMods(0, []).mods.enemyHp).toBe(1);
    const d1 = buildRunMods(1, []).mods;
    expect(d1.enemyHp).toBeCloseTo(1.2);
    expect(d1.bossHp).toBe(1);
    const d5 = buildRunMods(5, ['r.glass', 'r.stingy', 'r.glass', '없는 변덕', 'r.d1']);
    expect(d5.mods.enemyHp).toBeCloseTo(1.2);
    expect(d5.mods.bossHp).toBeCloseTo(1.5);
    expect(d5.mods.playerMods).toEqual([{ stat: 'maxHp', mult: 0.5 }]);
    expect(d5.mods.flags.fewerChoices).toBe(true);
    expect(d5.bounty).toBeCloseTo(0.35);
  });

  it('판의 보정은 싸움 밖에서도 걸려 있다: 체력이 길목마다 출렁이지 않는다', () => {
    const run = Run.create(config({ seed: 'glass', whims: ['r.glass'] }), quiet);
    const p = me(run);
    expect(p.maxHp).toBe(50);
    expect(p.hp).toBe(50);
    p.hp = 20;
    run.pickNode(run.choices()[0].id);
    expect(p.maxHp).toBe(50);
    expect(p.hp).toBe(20);
    winFight(run);
    run.skipOffer();
    expect(run.phase).toBe('map');
    expect(p.maxHp).toBe(50);
    expect(p.hp).toBeLessThanOrEqual(50);
    run.abandon();
    expect(run.result!.feathers).toBe(Math.round((6 + 3) * 1.25));
  });

  it('깊이가 닭의 체력에 들어간다', () => {
    const deep = Run.create(config({ seed: 'deep', depth: 3 }), quiet);
    const flat = Run.create(config({ seed: 'deep' }), quiet);
    deep.pickNode(deep.choices()[0].id);
    flat.pickNode(flat.choices()[0].id);
    const hp = (run: Run): number => (run.world as unknown as { hpMul: number }).hpMul;
    expect(hp(deep)).toBeCloseTo(hp(flat) * 1.2);
  });
});

describe('여럿이서', () => {
  const two = (local1: boolean) => [
    { slot: 0, name: '하나', charId: 'r.char', local: true },
    { slot: 1, name: '둘', charId: 'r.char', local: local1 },
  ];

  it('한 기기의 두 밤손님은 자리 순서대로 고른다', () => {
    const run = Run.create(config({ players: two(true) }));
    run.pickNode(run.choices()[0].id);
    winFight(run);
    expect(run.phase).toBe('offer');
    expect(run.offerSlot).toBe(0);
    const held = run.world.players.map((p) => p.cards.reduce((a, c) => a + c.stacks, 0));
    const first = run.offer;
    run.choose(0);
    expect(run.phase).toBe('offer');
    expect(run.offerSlot).toBe(1);
    expect(run.offer).not.toBe(first);
    run.choose(0);
    expect(run.phase).toBe('map');
    expect(run.offerSlot).toBe(-1);
    expect(run.world.players.map((p) => p.cards.reduce((a, c) => a + c.stacks, 0))).toEqual(held.map((n) => n + 1));
  });

  it('남의 기기의 밤손님은 다 골랐다는 말이 올 때까지 기다린다', () => {
    const run = Run.create(config({ players: two(false) }));
    expect(run.xpNext).toBe(xpToNext(1, 2));
    run.pickNode(run.choices()[0].id);
    winFight(run);
    expect(run.waitingOn).toEqual([1]);
    run.choose(0);
    // 내 몫은 끝났지만 아직 넘어가지 않는다
    expect(run.phase).toBe('offer');
    expect(run.offer).toBeNull();
    expect(run.view().waitingOn).toEqual([1]);
    run.remoteDone(0);
    expect(run.phase).toBe('offer');
    run.remoteDone(1);
    expect(run.phase).toBe('map');
    expect(run.waitingOn).toEqual([]);
  });

  it('사건은 방장 쪽에서 고르면 끝난다: 남의 기기를 기다리지 않는다', () => {
    const { run, node } = seek('remote-event', 'event', { players: two(false) });
    run.pickNode(node.id);
    expect(run.offer!.kind).toBe('event');
    expect(run.waitingOn).toEqual([]);
    // 고를 수 있는 말을 고르거나, 없으면 지나친다
    let chose = false;
    for (let i = 0; i < 4 && !chose; i++) chose = run.eventChoose(i);
    if (chose) run.eventDone();
    else run.leaveOffer();
    expect(run.phase === 'map' || run.phase === 'combat').toBe(true);
  });

  it('겉모습(view)은 평범한 값이다', () => {
    const run = Run.create(config(), quiet);
    const v = run.view();
    expect(JSON.parse(JSON.stringify(v))).toEqual(v);
    expect(v.phase).toBe('map');
    expect(v.map).toEqual(run.map);
    expect(v.map).not.toBe(run.map);
    expect(v.xpNext).toBe(run.xpNext);
  });
});
