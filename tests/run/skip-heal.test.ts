/**
 * 보상을 통째로 넘기면 엽전을 받는다(offer.skipCoins). 쉼터는 쉬면 찰 체력을 미리 적는다(offer.heal).
 */
import './_defs';
import { describe, expect, it } from 'vitest';
import type { SimPlayer } from '@/sim/internal';
import { skipCoins } from '@/sim/run';
import type { Offer } from '@/sim/types';
import { config, Run, seek, winFight } from './_defs';

const me = (run: Run): SimPlayer => run.world.players[0] as SimPlayer;
const quiet = { seenStory: (): boolean => true };

function rewardOf(run: Run): Extract<Offer, { kind: 'reward' }> {
  const o = run.offer;
  if (o === null || o.kind !== 'reward') throw new Error('보상이 아니다');
  return o;
}

describe('보상 넘기기', () => {
  it('넘기면 적힌 만큼 엽전을 받는다', () => {
    const run = Run.create(config(), quiet);
    run.pickNode(run.choices()[0].id);
    winFight(run);
    const o = rewardOf(run);
    expect(o.skipCoins).toBe(skipCoins(run.act));
    const before = me(run).coins;
    const counted = run.counter('coins');
    expect(run.skipOffer()).toBe(true);
    expect(me(run).coins).toBe(before + o.skipCoins!);
    expect(run.counter('coins')).toBe(counted + o.skipCoins!);
    expect(run.phase).toBe('map');
  });

  it('고르면 넘김 엽전은 없다', () => {
    const run = Run.create(config(), quiet);
    run.pickNode(run.choices()[0].id);
    winFight(run);
    const before = me(run).coins;
    expect(run.choose(0)).toBe(true);
    expect(me(run).coins).toBe(before);
  });

  it('보따리도 넘길 수 있고 엽전을 받는다', () => {
    const { run, node } = seek('quiet/chest', 'chest');
    run.pickNode(node.id);
    const o = rewardOf(run);
    expect(o.from).toBe('chest');
    expect(o.coins).toBe(0);
    expect(o.skipCoins).toBeGreaterThan(0);
    const before = me(run).coins;
    run.skipOffer();
    expect(me(run).coins).toBe(before + o.skipCoins!);
  });

  it('경이 깊을수록 조금 는다', () => {
    expect(skipCoins(1)).toBe(12);
    expect(skipCoins(5)).toBeGreaterThan(skipCoins(1));
    expect(skipCoins(5)).toBeLessThan(30);
  });
});

describe('쉼터가 미리 적는 회복', () => {
  it('쉬면 찰 체력과 실제로 찬 체력이 같다', () => {
    const { run, node } = seek('quiet/rest', 'rest');
    const p = me(run);
    p.hp = 10;
    run.pickNode(node.id);
    const o = run.offer;
    if (o === null || o.kind !== 'rest') throw new Error('쉼터가 아니다');
    expect(o.canHeal).toBe(true);
    expect(o.heal).toBe(Math.round(p.maxHp * 0.35));
    const before = p.hp;
    run.restChoose('heal');
    expect(Math.round(p.hp - before)).toBe(o.heal);
  });

  it('거의 다 찼으면 모자란 만큼만 적는다', () => {
    const { run, node } = seek('quiet/rest', 'rest');
    const p = me(run);
    p.hp = p.maxHp - 3;
    run.pickNode(node.id);
    const o = run.offer;
    if (o === null || o.kind !== 'rest') throw new Error('쉼터가 아니다');
    expect(o.heal).toBe(3);
  });

  it('쉴 수 없으면 적지 않는다', () => {
    const { run, node } = seek('quiet/rest', 'rest');
    run.pickNode(node.id);
    const o = run.offer;
    if (o === null || o.kind !== 'rest') throw new Error('쉼터가 아니다');
    if (!o.canHeal) expect(o.heal).toBeUndefined();
  });
});
