/**
 * 사건의 새 필드: chance.winAfter / loseAfter · EventChoice.needs 'card' · fight { elite?, enemy? }
 */
import './_defs';
import { describe, expect, it } from 'vitest';
import { defineEnemy, defineEvent } from '@/sim/registry';
import { choiceOpen } from '@/sim/run';
import { openEvent } from '@/sim/testkit';
import type { EventChoice } from '@/sim/types';
import { config, Run } from './_defs';

const T = (ko: string): { ko: string } => ({ ko });
const ev = { icon: { motif: 'test' }, body: [T('길목에 무엇인가 있다.')] };
const quiet = { seenStory: (): boolean => true };

defineEvent({
  ...ev,
  id: 'r.ef.coin',
  title: T('동전 던지기'),
  choices: [
    { label: T('꼭 이긴다'), after: T('던졌다.'), outcome: [{ type: 'chance', p: 1, win: [{ type: 'coins', add: 7 }], lose: [], winAfter: T('앞면이다.'), loseAfter: T('뒷면이다.') }] },
    { label: T('꼭 진다'), after: T('던졌다.'), outcome: [{ type: 'chance', p: 0, win: [], lose: [{ type: 'coins', add: 1 }], winAfter: T('앞면이다.'), loseAfter: T('뒷면이다.') }] },
    { label: T('말없이'), after: T('던졌다.'), outcome: [{ type: 'chance', p: 1, win: [{ type: 'coins', add: 2 }], lose: [] }] },
  ],
});
defineEvent({
  ...ev,
  id: 'r.ef.trade',
  title: T('패 바꾸기'),
  choices: [
    { label: T('패를 내민다'), needs: 'card', outcome: [{ type: 'loseCard' }, { type: 'coins', add: 40 }] },
    { label: T('지나간다'), outcome: [{ type: 'coins', add: 1 }] },
  ],
});
defineEvent({
  ...ev,
  id: 'r.ef.only',
  title: T('패만 받는 집'),
  choices: [{ label: T('패를 내민다'), needs: 'card', outcome: [{ type: 'loseCard' }] }],
});
defineEnemy({
  id: 'r.ef.rooster',
  name: T('골목 장닭'),
  blurb: T('골목을 지키는 장닭이다.'),
  look: { body: 'hen', size: 30, palette: { body: '#c8b79a' } },
  radius: 14,
  tier: 'elite',
  hp: 200,
  speed: 40,
  touch: 8,
  xp: 10,
  move: { kind: 'chase' },
});
defineEvent({
  ...ev,
  id: 'r.ef.rooster',
  title: T('골목 장닭'),
  choices: [{ label: T('맞선다'), outcome: [{ type: 'fight', enemy: 'r.ef.rooster' }] }],
});

function opened(id: string, seed = `ef/${id}`): Run {
  const run = Run.create(config({ seed }), quiet);
  openEvent(run, id);
  return run;
}

describe('chance 의 한 줄', () => {
  it('걸린 쪽의 winAfter 가 그 말의 after 를 대신한다', () => {
    const run = opened('r.ef.coin');
    expect(run.eventChoose(0)).toBe(true);
    const offer = run.offer!;
    expect(offer.kind === 'event' && offer.after).toEqual(T('앞면이다.'));
  });

  it('진 쪽이면 loseAfter', () => {
    const run = opened('r.ef.coin');
    run.eventChoose(1);
    const offer = run.offer!;
    expect(offer.kind === 'event' && offer.after).toEqual(T('뒷면이다.'));
  });

  it('한 줄이 없으면 그 말의 after 그대로', () => {
    const run = opened('r.ef.coin');
    run.eventChoose(2);
    const offer = run.offer!;
    expect(offer.kind === 'event' && offer.after).toEqual(T('던졌다.'));
  });
});

describe("needs: 'card'", () => {
  it('choiceOpen: 엽전과 쥔 패를 함께 본다', () => {
    const c: EventChoice = { label: T('내민다'), needs: 'card', cost: 10, outcome: [] };
    expect(choiceOpen(c, 10, 1)).toBe(true);
    expect(choiceOpen(c, 10, 0)).toBe(false);
    expect(choiceOpen(c, 9, 1)).toBe(false);
    expect(choiceOpen({ label: T('그냥'), outcome: [] }, 0, 0)).toBe(true);
  });

  it('패가 없으면 그 말은 닫혀 있고(open), 골라도 듣지 않는다', () => {
    const run = opened('r.ef.trade');
    expect(run.world.players[0]!.cards.length).toBe(0);
    const offer = run.offer!;
    expect(offer.kind === 'event' && offer.open).toEqual([false, true]);
    expect(run.eventChoose(0)).toBe(false);
    expect(run.eventChoose(1)).toBe(true);
  });

  it('패를 쥐었으면 열린다', () => {
    const run = Run.create(config({ seed: 'ef/trade/held' }), quiet);
    const p = run.world.players[0]!;
    p.cards.push({ defId: 'r.pi1', stacks: 1 } as (typeof p.cards)[number]);
    openEvent(run, 'r.ef.trade');
    const offer = run.offer!;
    expect(offer.kind === 'event' && offer.open).toEqual([true, true]);
    expect(run.eventChoose(0)).toBe(true);
    expect(p.cards.length).toBe(0);
  });

  it('고를 수 있는 말이 하나도 없으면 그냥 지나갈 수 있다', () => {
    const run = opened('r.ef.only');
    const offer = run.offer!;
    expect(offer.kind === 'event' && offer.open).toEqual([false]);
    expect(run.skipOffer()).toBe(true);
    expect(run.phase).toBe('map');
  });
});

describe('fight { enemy }', () => {
  it('사건이 집어 부른 닭을 사냥한다', () => {
    const run = opened('r.ef.rooster');
    run.eventChoose(0);
    const offer = run.offer!;
    expect(offer.kind === 'event' && offer.gains).toEqual([{ type: 'fight', elite: true }]);
    run.skipOffer();
    expect(run.phase).toBe('combat');
    expect(run.world.spec!.kind).toBe('hunt');
    expect(run.world.spec!.eliteId).toBe('r.ef.rooster');
  });
});
