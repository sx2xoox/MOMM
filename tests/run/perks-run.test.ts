/**
 * 살림의 특전(PERKS) 가운데 판 진행 층이 읽는 것:
 * actHeal:n 약탕기 · scout:n 망루 · startSkill:n 글방 · startWeapon 대장간 · interest:n 곗돈 · startKkut 반닫이
 */
import './_defs';
import { describe, expect, it } from 'vitest';
import { Cards, defineCharacter, Events } from '@/sim/registry';
import { interestOn, pilotStep, PERKS } from '@/sim/run';
import { BOSS_HEAL } from '@/sim/run/scaling';
import type { Player } from '@/sim/types';
import { config, Run, seek, toMap, winFight } from './_defs';

const quiet = { seenStory: (): boolean => true };
const me = (run: Run): Player => run.world.players[0]!;
const perked = (...perks: string[]): Parameters<typeof config>[0] => ({ perks: [perks] });

defineCharacter({
  id: 'r.pk.char',
  name: { ko: '글방 손님' },
  epithet: { ko: '시험용' },
  blurb: [{ ko: '시험한다.' }],
  rig: 'test',
  base: { maxHp: 100, moveSpeed: 200 },
  weapon: 'r.gun',
  startSkill: 'r.s2',
  passive: { name: { ko: '없음' }, desc: { ko: '없다.' } },
  active: { name: { ko: '막' }, desc: { ko: '막는다.' }, cooldown: 6, icon: { motif: 'test' }, cast: (ctx) => ctx.addShield(15) },
  dash: { dist: 120, time: 0.2, iframes: 0.3, cooldown: 1, charges: 1 },
});

describe('특전 이름', () => {
  it('판 진행 층의 새 특전이 PERKS 에 있다', () => {
    for (const p of ['actHeal', 'scout', 'startSkill', 'startWeapon', 'interest', 'startKkut']) expect(PERKS).toContain(p);
  });
});

describe('약탕기 (actHeal:n)', () => {
  /** 초경 우두머리를 넘긴 뒤의 보상이 채워 주는 체력 */
  function bossHeal(perks: string[]): { heal: number; max: number } {
    const run = Run.create(config({ seed: 'acthealer', depth: 1, perks: [perks] }), quiet);
    for (let guard = 0; guard < 4000; guard++) {
      if (run.phase === 'combat' && run.node?.kind === 'boss') break;
      if (run.phase === 'combat') winFight(run);
      else if (!pilotStep(run)) throw new Error(run.phase);
    }
    me(run).hp = 1;
    winFight(run);
    while (run.phase === 'levelup') pilotStep(run);
    const offer = run.offer!;
    if (offer.kind !== 'reward' || offer.from !== 'boss') throw new Error('우두머리 보상이 아니다');
    return { heal: offer.heal ?? 0, max: me(run).maxHp };
  }

  it('우두머리를 넘긴 뒤 채우는 몫이 단계마다 0.15 씩 는다', () => {
    const plain = bossHeal([]);
    const two = bossHeal(['actHeal:2']);
    expect(plain.heal).toBe(Math.round(plain.max * BOSS_HEAL));
    expect(two.heal).toBe(Math.round(two.max * (BOSS_HEAL + 0.3)));
    expect(two.heal).toBeGreaterThan(plain.heal);
  });
});

describe('망루 (scout:n)', () => {
  it('판이 이 기기 밤손님의 망루 단계를 보이고, 없으면 0', () => {
    expect(Run.create(config(), quiet).scout).toBe(0);
    const one = Run.create(config(perked('scout:1')), quiet);
    expect(one.scout).toBe(1);
    expect(one.view().scout).toBe(1);
    expect(Run.create(config(perked('scout:2')), quiet).view().scout).toBe(2);
  });

  it('함께하기: 남의 기기 밤손님의 망루는 이 기기의 지도를 밝히지 않는다', () => {
    const run = Run.create(
      config({
        players: [
          { slot: 0, name: '나', charId: 'r.char', local: true },
          { slot: 1, name: '너', charId: 'r.char', local: false },
        ],
        perks: [[], ['scout:2']],
      }),
      quiet,
    );
    expect(run.scout).toBe(0);
  });

  it('지도에 보이는 사냥의 정예 · 사건이 실제로 나오는 것이다 (지도를 지을 때 씨앗으로 정한다)', () => {
    for (let i = 0; i < 10; i++) {
      const run = Run.create(config({ seed: `foresee/${i}` }), quiet);
      for (const n of run.map.nodes) {
        if (n.kind === 'hunt') expect(n.eliteId).toBe('r.elite');
        if (n.kind === 'event') expect(Events.has(n.eventId!)).toBe(true);
      }
    }
    const hunt = seek('foresee/hunt', 'hunt', perked('scout:2'));
    const planned = hunt.node.eliteId;
    expect(planned).toBeDefined();
    hunt.run.pickNode(hunt.node.id);
    expect(hunt.run.world.spec!.eliteId).toBe(planned);
    const event = seek('foresee/event', 'event', perked('scout:2'));
    const id = event.node.eventId;
    expect(id).toBeDefined();
    event.run.pickNode(event.node.id);
    const offer = event.run.offer!;
    expect(offer.kind === 'event' && offer.eventId).toBe(id);
  });

  it('한 경의 사건 길목들은 서로 다른 사건을 미리 받는다', () => {
    for (let i = 0; i < 10; i++) {
      const run = Run.create(config({ seed: `foresee/distinct/${i}` }), quiet);
      const ids = run.map.nodes.filter((n) => n.kind === 'event').map((n) => n.eventId);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe('글방 (startSkill:n) · 대장간 (startWeapon)', () => {
  it('시작 재주가 n 단계 오르고, 시작 연장이 2단계로 선다', () => {
    const plain = Run.create(config({ players: [{ slot: 0, name: '나', charId: 'r.pk.char', local: true }] }), quiet);
    expect(me(plain).skills.find((s) => s.defId === 'r.s2')!.level).toBe(1);
    expect(me(plain).weapon.level).toBe(1);
    const run = Run.create(
      config({ players: [{ slot: 0, name: '나', charId: 'r.pk.char', local: true }], perks: [['startSkill:2', 'startWeapon']] }),
      quiet,
    );
    expect(me(run).skills.find((s) => s.defId === 'r.s2')!.level).toBe(3);
    expect(me(run).weapon.level).toBe(2);
    expect(me(run).hp).toBe(me(run).maxHp);
  });

  it('시작 재주가 없는 밤손님에게 글방은 아무것도 하지 않는다', () => {
    const run = Run.create(config(perked('startSkill:3')), quiet);
    expect(me(run).skills.every((s) => s.level === 1)).toBe(true);
  });
});

describe('곗돈 (interest:n)', () => {
  it('가진 엽전의 10% × 단계, 단계마다 15닢까지', () => {
    expect(interestOn(100, 0)).toBe(0);
    expect(interestOn(100, 1)).toBe(10);
    expect(interestOn(100, 2)).toBe(20);
    expect(interestOn(1000, 1)).toBe(15);
    expect(interestOn(1000, 3)).toBe(45);
    expect(interestOn(9, 1)).toBe(0);
  });

  it('장에 들어서면 이자가 붙고, 장이 무엇을 얻었는지 알린다', () => {
    const { run, node } = seek('interest', 'shop', perked('interest:2'));
    me(run).coins = 100;
    const before = run.counter('coins');
    run.pickNode(node.id);
    const offer = run.offer!;
    expect(offer.kind).toBe('shop');
    if (offer.kind !== 'shop') return;
    expect(offer.gains).toEqual([{ type: 'coins', n: 20 }]);
    expect(me(run).coins).toBe(120);
    expect(run.counter('coins') - before).toBe(20);
  });

  it('특전이 없으면 장에 들어서도 엽전이 그대로다', () => {
    const { run, node } = seek('interest', 'shop');
    me(run).coins = 100;
    run.pickNode(node.id);
    const offer = run.offer!;
    expect(offer.kind === 'shop' && offer.gains).toBeUndefined();
    expect(me(run).coins).toBe(100);
  });
});

describe('반닫이 (startKkut)', () => {
  it('판을 열면 풀린 열끗 가운데 고르는 반닫이가 먼저 열리고, 넘길 수 있다', () => {
    const run = Run.create(config(perked('startKkut')), quiet);
    expect(run.phase).toBe('offer');
    const offer = run.offer!;
    expect(offer.kind).toBe('reward');
    if (offer.kind !== 'reward') return;
    expect(offer.opening).toBe(true);
    expect(offer.from).toBe('chest');
    expect(offer.coins).toBe(0);
    expect(offer.options.length).toBeGreaterThan(0);
    for (const o of offer.options) {
      expect(o.kind).toBe('card');
      expect(Cards.get(o.id).rank).toBe('kkut');
      expect(Cards.get(o.id).special).not.toBe(true);
    }
    const coins = me(run).coins;
    run.skipOffer();
    toMap(run);
    expect(run.phase).toBe('map');
    expect(me(run).coins).toBe(coins);
    expect(me(run).cards.length).toBe(0);
  });

  it('고르면 그 열끗을 쥐고 지도로 간다', () => {
    const run = Run.create(config(perked('startKkut')), quiet);
    const offer = run.offer!;
    if (offer.kind !== 'reward') throw new Error('반닫이가 아니다');
    const id = offer.options[0]!.id;
    expect(run.choose(0)).toBe(true);
    toMap(run);
    expect(me(run).cards.map((c) => c.defId)).toContain(id);
  });

  it('특전이 없으면 곧장 지도', () => {
    expect(Run.create(config(), quiet).phase).toBe('map');
  });
});
