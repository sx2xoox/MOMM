/**
 * 쥘 수 있는 패가 다 떨어진 장터: 패 칸이 비면 올리기(연장 · 재주)를 둘 다 깐다. 패가 있으면 올리기는 하나뿐이다.
 */
import './_defs';
import { describe, expect, it } from 'vitest';
import { Rng } from '@/core/rng';
import { Cards } from '@/sim/registry';
import { buildRunMods, shopGoods } from '@/sim/run';
import type { OfferCtx } from '@/sim/run';
import type { SimPlayer } from '@/sim/internal';
import { config, Run } from './_defs';

const quiet = { seenStory: (): boolean => true };

function ctxOf(banished: ReadonlySet<string>): OfferCtx {
  return { rng: new Rng('shop-bare'), unlocked: new Set(Cards.all().map((c) => c.id)), banished, act: 1, mods: buildRunMods(0, []).mods, blind: false };
}

describe('장터의 물건', () => {
  it('패가 있으면 패와 올리기 하나', () => {
    const run = Run.create(config(), quiet);
    const p = run.world.players[0] as SimPlayer;
    const goods = shopGoods(p, ctxOf(new Set()), { discount: 0, costly: false });
    const ups = goods.filter((g) => g.option.kind === 'weaponUp' || g.option.kind === 'skillUp');
    expect(goods.some((g) => g.option.kind === 'card')).toBe(true);
    expect(ups.length).toBe(1);
  });

  it('패가 다 떨어지면 올리기를 둘 다 깐다', () => {
    const run = Run.create(config(), quiet);
    const p = run.world.players[0] as SimPlayer;
    const all = new Set(Cards.all().map((c) => `card:${c.id}`));
    const goods = shopGoods(p, ctxOf(all), { discount: 0, costly: false });
    expect(goods.some((g) => g.option.kind === 'card')).toBe(false);
    const kinds = goods.map((g) => g.option.kind).sort();
    expect(kinds).toEqual(p.skills.length > 0 ? ['skillUp', 'weaponUp'] : ['weaponUp']);
  });
});
