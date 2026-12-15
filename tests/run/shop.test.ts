/**
 * 싸움 없는 길목: 장터(사고, 다시 깔고, 패를 버린다), 쉼터(쉬거나 단련한다), 보따리(패 셋 가운데 하나).
 */
import './_defs';
import { describe, expect, it } from 'vitest';
import type { SimPlayer } from '@/sim/internal';
import { Cards } from '@/sim/registry';
import { CARD_PRICE, HEAL_PRICE, price, REMOVE_PRICE, REROLL_PRICE, trainOption, UPGRADE_PRICE } from '@/sim/run';
import type { Offer, RunConfig, ShopItem } from '@/sim/types';
import { Run, seek, winFight } from './_defs';

const me = (run: Run): SimPlayer => run.world.players[0] as SimPlayer;
const stacks = (p: SimPlayer, id?: string): number => p.cards.reduce((a, c) => a + (id === undefined || c.defId === id ? c.stacks : 0), 0);

function enter(kind: 'shop' | 'rest' | 'chest', over: Partial<RunConfig> = {}): Run {
  const { run, node } = seek(`quiet/${kind}`, kind, over);
  expect(run.pickNode(node.id)).toBe(true);
  expect(run.phase).toBe('offer');
  return run;
}
function shopOf(run: Run): Extract<Offer, { kind: 'shop' }> {
  const o = run.offer;
  if (o === null || o.kind !== 'shop') throw new Error('장터가 아니다');
  return o;
}
function restOf(run: Run): Extract<Offer, { kind: 'rest' }> {
  const o = run.offer;
  if (o === null || o.kind !== 'rest') throw new Error('쉼터가 아니다');
  return o;
}
const indexOf = (items: ShopItem[], kind: string): number => items.findIndex((it) => it.option.kind === kind);

describe('장터', () => {
  it('패 셋(급이 낮은 것부터), 올리기 하나, 홍시, 패 버리기가 깔린다', () => {
    for (let i = 0; i < 12; i++) {
      const { run, node } = seek('shop/stock', 'shop', {}, i * 5);
      run.pickNode(node.id);
      const shop = shopOf(run);
      const kinds = shop.items.map((it) => it.option.kind);
      const cards = shop.items.filter((it) => it.option.kind === 'card');
      expect(cards.length).toBe(3);
      expect(kinds.slice(0, 3)).toEqual(['card', 'card', 'card']);
      expect(new Set(cards.map((it) => it.option.id)).size).toBe(3);
      const ranks = cards.map((it) => Cards.get(it.option.id).rank);
      expect(['pi', 'tti']).toContain(ranks[0]);
      expect(['tti', 'kkut']).toContain(ranks[1]);
      expect(['kkut', 'gwang']).toContain(ranks[2]);
      expect(kinds.filter((k) => k === 'weaponUp' || k === 'skillUp').length).toBeLessThanOrEqual(1);
      expect(kinds.slice(-2)).toEqual(['heal', 'removeCard']);
      expect(shop.items.every((it) => !it.sold)).toBe(true);
      // 값은 급과 경을 따른다
      for (const it of cards) expect(it.price).toBe(price(CARD_PRICE[Cards.get(it.option.id).rank], run.act, 0, false));
      const up = shop.items.find((it) => it.option.kind === 'weaponUp' || it.option.kind === 'skillUp');
      if (up) expect(up.price).toBe(price(UPGRADE_PRICE, run.act, 0, false));
      expect(shop.items[indexOf(shop.items, 'heal')].price).toBe(price(HEAL_PRICE, run.act, 0, false));
      expect(shop.items[indexOf(shop.items, 'removeCard')].price).toBe(price(REMOVE_PRICE, run.act, 0, false));
      expect(shop.rerollPrice).toBe(price(REROLL_PRICE, run.act, 0, false));
    }
  });

  it('엽전이 있어야 산다. 산 것은 다시 살 수 없다', () => {
    const run = enter('shop');
    const p = me(run);
    const shop = shopOf(run);
    const item = shop.items[0];
    p.coins = item.price - 1;
    expect(run.buy(0)).toBe(false);
    expect(item.sold).toBe(false);
    p.coins = item.price + 7;
    const before = stacks(p, item.option.id);
    expect(run.buy(0)).toBe(true);
    expect(p.coins).toBe(7);
    expect(item.sold).toBe(true);
    expect(stacks(p, item.option.id)).toBe(before + 1);
    p.coins = 10000;
    expect(run.buy(0)).toBe(false);
    expect(run.buy(99)).toBe(false);
    expect(p.coins).toBe(10000);
    expect(run.phase).toBe('offer');
  });

  it('올리기를 사면 연장이나 재주가 한 단계 오른다', () => {
    for (let i = 0; i < 20; i++) {
      const { run, node } = seek('shop/up', 'shop', {}, i * 3);
      run.pickNode(node.id);
      const p = me(run);
      const shop = shopOf(run);
      const at = shop.items.findIndex((it) => it.option.kind === 'weaponUp' || it.option.kind === 'skillUp');
      if (at < 0) continue;
      p.coins = 10000;
      const opt = shop.items[at].option;
      const level = (): number => (opt.kind === 'weaponUp' ? p.weapon.level : p.skills.find((s) => s.defId === opt.id)!.level);
      const was = level();
      expect(opt.level).toBe(was + 1);
      expect(run.buy(at)).toBe(true);
      expect(level()).toBe(was + 1);
      expect(p.coins).toBe(10000 - shop.items[at].price);
      return;
    }
    throw new Error('올리기가 깔린 장터가 없었다');
  });

  it('홍시: 다쳤을 때만 팔리고, 최대 체력의 40% 를 채운다', () => {
    const run = enter('shop');
    const p = me(run);
    const shop = shopOf(run);
    const at = indexOf(shop.items, 'heal');
    p.coins = 1000;
    p.hp = p.maxHp;
    expect(run.buy(at)).toBe(false);
    expect(p.coins).toBe(1000);
    p.hp = 10;
    expect(run.buy(at)).toBe(true);
    expect(p.hp).toBeCloseTo(10 + p.maxHp * 0.4, 5);
    expect(p.coins).toBe(1000 - shop.items[at].price);
    expect(shop.items[at].sold).toBe(true);
  });

  it('패 버리기: 버릴 패를 골라야 하고, 한 장만 나간다', () => {
    const run = enter('shop');
    const p = me(run);
    const shop = shopOf(run);
    const at = indexOf(shop.items, 'removeCard');
    p.coins = 1000;
    run.buy(0);
    run.buy(0);
    const id = p.cards[0].defId;
    const had = stacks(p, id);
    const coins = p.coins;
    expect(run.buy(at)).toBe(false);
    expect(run.buy(at, '없는 패')).toBe(false);
    expect(p.coins).toBe(coins);
    expect(run.buy(at, id)).toBe(true);
    expect(stacks(p, id)).toBe(had - 1);
    expect(p.coins).toBe(coins - shop.items[at].price);
    expect(run.buy(at, id)).toBe(false);
  });

  it('다시 깔기: 엽전이 들고, 물건이 바뀌고, 값이 오른다. 홍시와 패 버리기는 그대로 남는다', () => {
    const run = enter('shop');
    const p = me(run);
    const shop = shopOf(run);
    const first = shop.rerollPrice;
    p.coins = first - 1;
    expect(run.reroll()).toBe(false);
    p.coins = 1000;
    p.hp = 5;
    const heal = indexOf(shop.items, 'heal');
    run.buy(heal);
    run.buy(0);
    const coins = p.coins;
    const goods = shop.items.filter((it) => it.option.kind === 'card');
    expect(run.reroll()).toBe(true);
    expect(p.coins).toBe(coins - first);
    const now = shopOf(run);
    expect(now.rerollPrice).toBe(Math.max(first + 1, Math.round(first * 1.5)));
    const fresh = now.items.filter((it) => it.option.kind === 'card');
    expect(fresh.length).toBe(3);
    expect(fresh.every((it) => !it.sold)).toBe(true);
    for (const it of fresh) expect(goods).not.toContain(it);
    expect(now.items.slice(-2).map((it) => it.option.kind)).toEqual(['heal', 'removeCard']);
    // 판 것은 판 채로
    expect(now.items[indexOf(now.items, 'heal')].sold).toBe(true);
    expect(run.reroll()).toBe(true);
    expect(shopOf(run).rerollPrice).toBeGreaterThan(now.rerollPrice - 1);
  });

  it('떠나면 지도로 돌아간다', () => {
    const run = enter('shop');
    const depth = run.depth;
    expect(run.choose(0)).toBe(false);
    expect(run.leaveOffer()).toBe(true);
    expect(run.phase).toBe('map');
    expect(run.depth).toBe(depth + 1);
    const again = enter('shop');
    expect(again.skipOffer()).toBe(true);
    expect(again.phase).toBe('map');
  });

  it('특전은 값을 깎고(40% 까지), 변덕은 값을 올린다', () => {
    const plain = shopOf(enter('shop'));
    const cheap = shopOf(enter('shop', { perks: [['shopDiscount:2']] }));
    const cheapest = shopOf(enter('shop', { perks: [['shopDiscount:9']] }));
    const dear = shopOf(enter('shop', { whims: ['r.stingy'] }));
    const heal = (o: Extract<Offer, { kind: 'shop' }>): number => o.items[indexOf(o.items, 'heal')].price;
    // 같은 씨앗 줄기에서 찾으므로 같은 경의 같은 장터다
    expect(heal(cheap)).toBe(Math.round(heal(plain) * 0.84));
    expect(heal(cheapest)).toBe(Math.round(heal(plain) * 0.6));
    expect(heal(dear)).toBe(Math.round(heal(plain) * 1.5));
    expect(cheap.rerollPrice).toBeLessThan(plain.rerollPrice);
  });
});

describe('쉼터', () => {
  it('쉬면 최대 체력의 35% 가 찬다', () => {
    const run = enter('rest');
    const p = me(run);
    // 다치지 않았으면 쉴 것이 없다
    if (p.hp >= p.maxHp) {
      expect(restOf(run).canHeal).toBe(false);
      expect(run.restChoose('heal')).toBe(false);
    }
    const hurt = enterHurt('rest');
    const q = me(hurt);
    expect(restOf(hurt).canHeal).toBe(true);
    const depth = hurt.depth;
    expect(hurt.restChoose('heal')).toBe(true);
    expect(q.hp).toBeCloseTo(10 + q.maxHp * 0.35, 5);
    expect(hurt.phase).toBe('map');
    expect(hurt.depth).toBe(depth + 1);
  });

  it('특전이 있으면 50% 가 찬다', () => {
    const run = enterHurt('rest', { perks: [['restBoost']] });
    const p = me(run);
    run.restChoose('heal');
    expect(p.hp).toBeCloseTo(10 + p.maxHp * 0.5, 5);
  });

  it('단련하면 연장이 오른다. 연장이 다 올랐으면 가장 낮은 재주가 오른다', () => {
    const run = enter('rest');
    const p = me(run);
    const offer = restOf(run);
    expect(offer.train).toEqual(trainOption(p));
    if (offer.train === null || offer.train === undefined) {
      expect(offer.canTrain).toBe(false);
      expect(run.restChoose('train')).toBe(false);
      return;
    }
    expect(offer.canTrain).toBe(true);
    const opt = offer.train;
    const level = (): number => (opt.kind === 'weaponUp' ? p.weapon.level : p.skills.find((s) => s.defId === opt.id)!.level);
    const was = level();
    expect(run.restChoose('train')).toBe(true);
    expect(level()).toBe(was + 1);
    expect(run.phase).toBe('map');
  });

  it('변덕이 쉬지 못하게 막으면 단련만 남는다', () => {
    const run = enterHurt('rest', { whims: ['r.stingy'] });
    const offer = restOf(run);
    expect(offer.canHeal).toBe(false);
    expect(run.restChoose('heal')).toBe(false);
    expect(run.phase).toBe('offer');
    expect(run.leaveOffer()).toBe(true);
    expect(run.phase).toBe('map');
  });
});

/** 다친 채로 그 길목에 들어선다 */
function enterHurt(kind: 'rest' | 'shop', over: Partial<RunConfig> = {}): Run {
  const { run, node } = seek(`quiet/${kind}`, kind, over);
  me(run).hp = 10;
  run.pickNode(node.id);
  return run;
}

describe('보따리', () => {
  it('패 셋 가운데 하나. 엽전은 없다', () => {
    const run = enter('chest');
    const p = me(run);
    const offer = run.offer!;
    if (offer.kind !== 'reward') throw new Error('보상이 아니다');
    expect(offer.from).toBe('chest');
    expect(offer.coins).toBe(0);
    expect(offer.options.length).toBe(3);
    expect(offer.options.every((o) => o.kind === 'card')).toBe(true);
    expect(run.counter('chests')).toBe(1);
    const before = stacks(p);
    run.choose(1);
    expect(stacks(p)).toBe(before + 1);
    expect(run.phase).toBe('map');
  });

  it('싸움터에서 주운 보따리는 싸움이 끝난 뒤에 연다', () => {
    const { run, node } = seek('quiet/pickup', 'fight');
    run.pickNode(node.id);
    const p = me(run);
    run.world.dropPickup('chest', p.x, p.y);
    run.world.dropPickup('feather', p.x, p.y, 3);
    run.world.dropPickup('egg', p.x, p.y, 1);
    winFight(run);
    const first = run.offer!;
    expect(first.kind === 'reward' && first.from).toBe('fight');
    run.skipOffer();
    expect(run.phase).toBe('offer');
    const second = run.offer!;
    expect(second.kind === 'reward' && second.from).toBe('chest');
    run.skipOffer();
    expect(run.phase).toBe('map');
    expect(run.counter('chests')).toBe(1);
    run.abandon();
    // 주운 깃털과 황금알은 판의 결과에 붙는다
    expect(run.result!.feathers).toBe(6 + 3 + 3);
    expect(run.result!.eggs).toBe(1);
  });
});
