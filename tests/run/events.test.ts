/**
 * 길목의 사건: 어떤 사건이 나오는가(경, 한 판에 한 번), 고른 말의 결과가 밤손님에게 제대로 들어가는가,
 * 그리고 이야기 토막을 때에 맞춰 찾는가.
 */
import './_defs';
import { describe, expect, it } from 'vitest';
import { Rng } from '@/core/rng';
import { giveSkill, removeSkill } from '@/sim/build';
import type { SimPlayer } from '@/sim/internal';
import { baseAct, eventPool, feathersFor, nodeFeathers, pickEvent, rollOutcomes, storyDue } from '@/sim/run';
import { Events } from '@/sim/registry';
import type { EventOutcome, MapNode } from '@/sim/types';
import { config, openEvent, Run, toMap, winFight } from './_defs';

const me = (run: Run): SimPlayer => run.world.players[0] as SimPlayer;
const leadsToEvent = (run: Run, n: MapNode): boolean => n.kind === 'event' || n.next.some((id) => leadsToEvent(run, run.map.nodes[id]));
const stacks = (p: SimPlayer): number => p.cards.reduce((a, c) => a + c.stacks, 0);
function offerOf(run: Run): Extract<NonNullable<Run['offer']>, { kind: 'event' }> {
  const o = run.offer;
  if (o === null || o.kind !== 'event') throw new Error('사건이 열려 있지 않다');
  return o;
}

describe('어떤 사건이 나오는가', () => {
  it('그 경의 사건 가운데, 이번 판에 아직 나오지 않은 것만', () => {
    const all = eventPool(1, new Set()).map((e) => e.id);
    expect(all).toContain('r.well');
    expect(all).not.toContain('r.late');
    expect(eventPool(3, new Set()).map((e) => e.id)).toContain('r.late');
    // 끝없는 밤의 여덟째 경은 삼경의 무대다
    expect(baseAct(8)).toBe(3);
    expect(eventPool(8, new Set()).map((e) => e.id)).toContain('r.late');
    expect(eventPool(1, new Set(['r.well'])).map((e) => e.id)).not.toContain('r.well');
    expect(eventPool(1, new Set(Events.ids()))).toEqual([]);
    expect(pickEvent(new Rng(1), 1, new Set(Events.ids()))).toBeNull();
    for (let s = 0; s < 50; s++) expect(all).toContain(pickEvent(new Rng(s), 1, new Set())!.id);
  });

  it('한 판에 같은 사건은 두 번 나오지 않는다', () => {
    for (const seed of ['once/a', 'once/b', 'once/c']) {
      const run = Run.create(config({ seed }), { seenStory: () => true });
      const seen: string[] = [];
      for (let guard = 0; guard < 4000 && run.phase !== 'ended'; guard++) {
        if (run.phase === 'map') {
          // 사건 길목에 닿을 수 있는 길로 간다
          const next = run.choices().find((n) => leadsToEvent(run, n)) ?? run.choices()[0];
          run.pickNode(next.id);
          const o = run.offer;
          if (o !== null && o.kind === 'event') {
            seen.push(o.eventId);
            if (o.eventId === 'r.late') expect(run.act).toBe(3);
          }
        }
        toMap(run);
      }
      expect(seen.length).toBeGreaterThanOrEqual(5);
      expect(new Set(seen).size).toBe(seen.length);
      expect(run.result!.counters.events).toBe(seen.filter((id) => id !== 'r.toll').length);
    }
  });

  it('확률이 걸린 결과를 굴려 실제로 일어날 일만 편다', () => {
    const win: EventOutcome[] = [{ type: 'coins', add: 5 }];
    const lose: EventOutcome[] = [{ type: 'hurt', pct: 0.1 }, { type: 'chance', p: 1, win: [{ type: 'heal', pct: 0.2 }], lose: [] }];
    expect(rollOutcomes([{ type: 'maxHp', add: 1 }, { type: 'chance', p: 1, win, lose }], new Rng(1))).toEqual([{ type: 'maxHp', add: 1 }, { type: 'coins', add: 5 }]);
    expect(rollOutcomes([{ type: 'chance', p: 0, win, lose }], new Rng(1))).toEqual([{ type: 'hurt', pct: 0.1 }, { type: 'heal', pct: 0.2 }]);
    let wins = 0;
    for (let s = 0; s < 400; s++) if (rollOutcomes([{ type: 'chance', p: 0.25, win, lose: [] }], new Rng(s)).length === 1) wins++;
    expect(wins).toBeGreaterThan(70);
    expect(wins).toBeLessThan(130);
  });
});

describe('사건을 고른다', () => {
  it('고르기 전에는 떠날 수 없고, 고르면 결과가 남는다', () => {
    const run = openEvent('r.well');
    const p = me(run);
    expect(run.phase).toBe('offer');
    expect(offerOf(run).resolved).toBeNull();
    expect(offerOf(run).after).toBeNull();
    expect(run.eventDone()).toBe(false);
    expect(run.leaveOffer()).toBe(false);
    expect(run.skipOffer()).toBe(false);
    expect(run.eventChoose(5)).toBe(false);
    p.hp = 20;
    expect(run.eventChoose(0)).toBe(true);
    expect(p.hp).toBeCloseTo(20 + p.maxHp * 0.3, 5);
    const o = offerOf(run);
    expect(o.resolved).toBe(0);
    expect(o.after).toEqual({ ko: '물이 차다.' });
    expect(o.gains).toEqual([{ type: 'heal', n: Math.round(p.maxHp * 0.3) }]);
    // 두 번 고를 수 없다
    expect(run.eventChoose(1)).toBe(false);
    const depth = run.depth;
    expect(run.eventDone()).toBe(true);
    expect(run.phase).toBe('map');
    expect(run.depth).toBe(depth + 1);
    expect(run.counter('events')).toBe(1);
  });

  it('엽전을 얻고 체력을 잃는다. 실제로 바뀐 만큼 적힌다', () => {
    const run = openEvent('r.well');
    const p = me(run);
    const coins = p.coins;
    p.hp = p.maxHp;
    run.eventChoose(1);
    expect(p.coins).toBe(coins + 30);
    expect(p.hp).toBe(p.maxHp - Math.round(p.maxHp * 0.1));
    expect(offerOf(run).gains).toEqual([
      { type: 'coins', n: 30 },
      { type: 'hurt', n: Math.round(p.maxHp * 0.1) },
    ]);
    expect(offerOf(run).after).toBeNull();
  });

  it('값이 드는 말은 엽전이 있어야 고른다', () => {
    const run = openEvent('r.peddler');
    const p = me(run);
    p.coins = 19;
    expect(run.eventChoose(0)).toBe(false);
    expect(offerOf(run).resolved).toBeNull();
    p.coins = 50;
    const before = stacks(p);
    expect(run.eventChoose(0)).toBe(true);
    expect(p.coins).toBe(30);
    expect(stacks(p)).toBe(before + 1);
    const gain = offerOf(run).gains![0];
    expect(gain.type).toBe('card');
    if (gain.type === 'card') expect(['r.tti1', 'r.tti2', 'r.tti3']).toContain(gain.id);
  });

  it('고를 수 있는 말이 하나도 없으면 그냥 지나칠 수 있다', () => {
    const run = openEvent('r.toll');
    expect(run.eventChoose(0)).toBe(false);
    expect(run.leaveOffer()).toBe(true);
    expect(run.phase).toBe('map');
    expect(run.counter('events')).toBe(0);
  });

  it('싸움을 부르는 사건: 결과를 읽고 나면 사냥이 시작되고, 이기면 보상이 온다', () => {
    const run = openEvent('r.ambush');
    run.eventChoose(0);
    expect(offerOf(run).gains).toEqual([
      { type: 'fight', elite: true },
      { type: 'feathers', n: 5 },
    ]);
    expect(run.phase).toBe('offer');
    const depth = run.depth;
    run.eventDone();
    expect(run.phase).toBe('combat');
    expect(run.world.combat.objective).toBe('hunt');
    winFight(run);
    const o = run.offer!;
    expect(o.kind === 'reward' && o.from).toBe('hunt');
    run.skipOffer();
    expect(run.phase).toBe('map');
    expect(run.depth).toBe(depth + 1);
    const passed = run.depth;
    const bosses = run.bossKills.length;
    run.abandon();
    // 사건의 깃털은 그대로 붙는다
    let nodes = 0;
    for (let i = 0; i < passed; i++) nodes += nodeFeathers(1 + Math.floor(i / 8));
    expect(run.result!.feathers).toBe(feathersFor({ nodeFeathers: nodes, bonusFeathers: 5, bossKills: bosses, won: false, depth: 0, bounty: 0 }));
    expect(run.result!.feathers).toBe(feathersFor({ nodeFeathers: nodes, bonusFeathers: 0, bossKills: bosses, won: false, depth: 0, bounty: 0 }) + 5);
  });

  it('한 번에 여러 가지: 체력, 보정, 올리기, 정해진 패, 도감', () => {
    const run = openEvent('r.shrine');
    const p = me(run);
    // 올릴 것이 있는 상태로 맞춰 둔다
    p.weapon.level = 1;
    if (p.skills.length === 0) giveSkill(p, 'r.s3');
    for (const k of p.skills) k.level = 1;
    const maxHp = p.maxHp;
    const damage = p.stats.get('damage');
    run.eventChoose(0);
    const gains = offerOf(run).gains!;
    expect(gains.map((g) => g.type)).toEqual(['maxHp', 'mods', 'weaponUp', 'skillUp', 'card', 'lore']);
    expect(gains[0]).toEqual({ type: 'maxHp', n: 12 });
    expect(gains[4]).toEqual({ type: 'card', id: 'r.rare' });
    expect(p.maxHp).toBe(maxHp + 12);
    expect(p.stats.get('damage')).toBeGreaterThan(damage);
    expect(run.notesOf(0)).toEqual([{ ko: '서낭의 기운' }]);
    expect(p.weapon.level).toBe(2);
    expect(p.skills.reduce((a, k) => a + k.level, 0)).toBe(p.skills.length + 1);
    // 고르기에 나오지 않는 패도 사건은 줄 수 있다
    expect(p.cards.some((c) => c.defId === 'r.rare')).toBe(true);
    expect(run.counter('lore:r.lore')).toBe(1);
    run.eventDone();
    // 사건의 보정은 길목을 넘겨도 남는다
    expect(p.maxHp).toBe(maxHp + 12);
    run.pickNode(run.choices()[0].id);
    toMap(run);
    expect(p.stats.modsOf('boon').length).toBeGreaterThanOrEqual(2);
    expect(run.notesOf(0).length).toBe(1);
  });

  it('패를 잃는다. 든 패가 없으면 아무 일도 없다', () => {
    const run = openEvent('r.shrine');
    const p = me(run);
    const before = stacks(p);
    run.eventChoose(1);
    const gains = offerOf(run).gains!;
    if (before === 0) {
      expect(gains).toEqual([]);
    } else {
      expect(gains.length).toBe(1);
      expect(gains[0].type).toBe('loseCard');
      expect(stacks(p)).toBe(before - 1);
    }
  });

  it('올릴 것이 없으면 다른 쪽을 올리고, 그것도 없으면 엽전으로 갈음한다', () => {
    const run = openEvent('r.shrine');
    const p = me(run);
    p.weapon.level = 5;
    while (p.skills.length > 0) removeSkill(p, p.skills[0].defId);
    const coins = p.coins;
    run.eventChoose(0);
    const gains = offerOf(run).gains!;
    expect(gains[2].type).toBe('coins');
    expect(gains[3].type).toBe('coins');
    expect(p.coins).toBe(coins + 30);
  });

  it('사건은 밤손님을 쓰러뜨리지 않는다: 체력 1 은 남는다', () => {
    let lost = 0;
    let won = 0;
    for (let nth = 0; nth < 12 && (lost === 0 || won === 0); nth++) {
      const run = openEvent('r.dice', {}, nth);
      const p = me(run);
      const coins = p.coins;
      p.hp = p.maxHp;
      run.eventChoose(0);
      const gains = offerOf(run).gains!;
      if (p.coins === coins + 50) {
        won++;
        expect(gains).toEqual([{ type: 'coins', n: 50 }]);
        continue;
      }
      lost++;
      expect(p.hp).toBe(1);
      expect(p.alive).toBe(true);
      const first = Math.round(p.maxHp * 0.9);
      expect(gains).toEqual([
        { type: 'hurt', n: first },
        { type: 'hurt', n: p.maxHp - 1 - first },
      ]);
      run.eventDone();
      expect(run.phase).toBe('map');
    }
    expect(lost).toBeGreaterThan(0);
    expect(won).toBeGreaterThan(0);
  });
});

describe('이야기 토막', () => {
  it('때에 맞는, 아직 보지 않은 첫 토막을 찾는다', () => {
    expect(storyDue('intro', () => false)).toBe('r.intro');
    expect(storyDue('intro', (id) => id === 'r.intro')).toBeNull();
    expect(storyDue('act:2', () => false)).toBe('r.act2');
    expect(storyDue('act:4', () => false)).toBeNull();
    expect(storyDue('boss:r.boss1', () => false)).toBe('r.b1');
    // 몇 번째로 날이 밝았는지는 굴의 기록을 든 쪽이 안다 — 그쪽이 이 함수로 찾는다
    expect(storyDue('dawn:1', () => false)).toBe('r.dawn1');
    expect(storyDue('dawn:2', () => false)).toBeNull();
  });
});
