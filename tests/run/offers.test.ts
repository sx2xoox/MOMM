/**
 * 고를 것을 짓는 규칙: 풀린 것만, 겹치지 않게, 더 겹칠 수 없는 패는 빼고, 치운 것은 다시 내지 않고,
 * 할 수 있는 각성은 반드시 끼우고, 줄 것이 떨어지면 덤으로 채운다. 급은 운을 따라 위로 쏠린다.
 */
import './_defs';
import { describe, expect, it } from 'vitest';
import { Rng } from '@/core/rng';
import { giveCard, giveSkill, MAX_LEVEL, upgradeSkill, upgradeWeapon } from '@/sim/build';
import type { SimPlayer } from '@/sim/internal';
import { baseRunMods } from '@/sim/mods';
import { syncStats } from '@/sim/players';
import { Cards, Skills } from '@/sim/registry';
import {
  applyOption,
  awakenings,
  cardPool,
  isOpen,
  levelUpOptions,
  ODDS_BASE,
  ODDS_CHEST,
  rankWeights,
  replacementOption,
  rewardOptions,
  rollCard,
  trainOption,
} from '@/sim/run';
import type { OfferCtx } from '@/sim/run';
import type { CardRank, StatMod, UpgradeOption } from '@/sim/types';
import { config, Run } from './_defs';

function player(meta: StatMod[] = []): SimPlayer {
  const run = Run.create(config({ metaMods: [meta] }), { seenStory: () => true });
  return run.world.players[0] as SimPlayer;
}
function ctx(seed: number | string, over: Partial<OfferCtx> = {}): OfferCtx {
  return { rng: new Rng(`offers/${seed}`), unlocked: new Set(), banished: new Set(), act: 1, mods: baseRunMods(), ...over };
}
const key = (o: UpgradeOption): string => `${o.kind}:${o.id}`;
const rankOf = (o: UpgradeOption): CardRank => Cards.get(o.id).rank;
const SEEDS = 300;

describe('단계 올림의 고를 것', () => {
  it('셋(또는 달라는 만큼)을 주고, 한 번에 같은 것이 두 번 나오지 않는다', () => {
    const p = player();
    for (let s = 0; s < SEEDS; s++) {
      for (const n of [2, 3, 4]) {
        const opts = levelUpOptions(p, ctx(s), n);
        expect(opts.length).toBe(n);
        expect(new Set(opts.map(key)).size).toBe(n);
      }
    }
  });

  it('풀리지 않은 것과 사건 전용 패는 나오지 않는다', () => {
    const p = player();
    const seen = new Set<string>();
    for (let s = 0; s < SEEDS; s++) for (const o of levelUpOptions(p, ctx(s), 4)) seen.add(o.id);
    expect(seen.has('r.sealed')).toBe(false);
    expect(seen.has('r.sSealed')).toBe(false);
    expect(seen.has('r.rare')).toBe(false);
    // 풀리면 나온다
    const open = new Set<string>();
    const unlocked = new Set(['r.sealed', 'r.sSealed']);
    for (let s = 0; s < SEEDS; s++) for (const o of levelUpOptions(p, ctx(s, { unlocked }), 4)) open.add(o.id);
    expect(open.has('r.sealed')).toBe(true);
    expect(open.has('r.sSealed')).toBe(true);
    expect(open.has('r.rare')).toBe(false);
    expect(isOpen({ id: 'a' }, new Set())).toBe(true);
    expect(isOpen({ id: 'a', unlock: '조건' }, new Set())).toBe(false);
    expect(isOpen({ id: 'a', unlock: '조건' }, new Set(['a']))).toBe(true);
  });

  it('고르면 될 단계·장수가 적혀 있다', () => {
    const p = player();
    giveCard(p, 'r.pi1');
    giveCard(p, 'r.pi1');
    giveSkill(p, 'r.s2');
    upgradeSkill(p, 'r.s2');
    upgradeWeapon(p);
    for (let s = 0; s < SEEDS; s++) {
      for (const o of levelUpOptions(p, ctx(s), 3)) {
        if (o.kind === 'card') expect(o.level).toBe(o.id === 'r.pi1' ? 3 : 1);
        if (o.kind === 'skill') expect(o.level).toBe(1);
        if (o.kind === 'skillUp') expect([o.id, o.level]).toEqual(['r.s2', 3]);
        if (o.kind === 'weaponUp') expect([o.id, o.level]).toEqual(['r.gun', 3]);
      }
    }
  });

  it('더 겹칠 수 없는 패, 이미 가진 재주, 다 오른 연장은 나오지 않는다', () => {
    const p = player();
    giveCard(p, 'r.gwang1');
    for (let i = 0; i < 5; i++) giveCard(p, 'r.pi2');
    giveSkill(p, 'r.s1');
    while (upgradeWeapon(p));
    while (upgradeSkill(p, 'r.s1'));
    expect(p.weapon.level).toBe(MAX_LEVEL);
    for (let s = 0; s < SEEDS; s++) {
      for (const o of levelUpOptions(p, ctx(s), 4)) {
        expect(key(o)).not.toBe('card:r.gwang1');
        expect(key(o)).not.toBe('card:r.pi2');
        expect(key(o)).not.toBe('skill:r.s1');
        expect(o.kind).not.toBe('weaponUp');
        expect(key(o)).not.toBe('skillUp:r.s1');
      }
    }
  });

  it('재주 칸이 차면 새 재주가 나오지 않는다. 칸이 늘면 다시 나온다', () => {
    const p = player();
    for (const id of ['r.s1', 'r.s2', 'r.s3', 'r.s4']) expect(giveSkill(p, id)).toBe(true);
    for (let s = 0; s < SEEDS; s++) expect(levelUpOptions(p, ctx(s), 4).some((o) => o.kind === 'skill')).toBe(false);
    const wide = player([{ stat: 'skillSlots', add: 1 }]);
    for (const id of ['r.s1', 'r.s2', 'r.s3', 'r.s4']) giveSkill(wide, id);
    let offered = 0;
    for (let s = 0; s < SEEDS; s++) {
      for (const o of levelUpOptions(wide, ctx(s), 4)) {
        if (o.kind !== 'skill') continue;
        expect(o.id).toBe('r.s5');
        offered++;
      }
    }
    expect(offered).toBeGreaterThan(0);
  });

  it('재주 칸이 다 차면 재주 바꿔 들기가 나온다: 쥔 재주 하나 대신 새 재주를 그 단계 그대로', () => {
    const p = player();
    for (const id of ['r.s1', 'r.s2', 'r.s3', 'r.s4']) expect(giveSkill(p, id)).toBe(true);
    upgradeSkill(p, 'r.s3');
    upgradeSkill(p, 'r.s3');
    const held = new Set(p.skills.map((s) => s.defId));
    const froms = new Set<string>();
    let swaps = 0;
    for (let s = 0; s < SEEDS; s++) {
      for (const o of levelUpOptions(p, ctx(s), 4)) {
        if (o.kind !== 'skillSwap') continue;
        swaps++;
        // 쥐지 않은, 풀린 재주만 들어온다 (r.s5 하나뿐)
        expect(o.id).toBe('r.s5');
        expect(o.from !== undefined && held.has(o.from)).toBe(true);
        froms.add(o.from!);
        expect(o.level).toBe(p.skills.find((k) => k.defId === o.from)!.level);
      }
    }
    expect(swaps).toBeGreaterThan(SEEDS / 10);
    expect(froms.size).toBe(4);
    // 칸이 남아 있으면 바꿔 들기는 없다 (새 재주가 나온다)
    const roomy = player();
    giveSkill(roomy, 'r.s1');
    for (let s = 0; s < SEEDS; s++) expect(levelUpOptions(roomy, ctx(s), 4).some((o) => o.kind === 'skillSwap')).toBe(false);
    // 치운 재주는 바꿔 들기로도 나오지 않는다
    const banished = new Set(['skill:r.s5']);
    for (let s = 0; s < SEEDS; s++) expect(levelUpOptions(p, ctx(s, { banished }), 4).some((o) => o.kind === 'skillSwap')).toBe(false);
  });

  it('한 우물(재주 칸 하나): 재주를 쥔 뒤에도 갈아탈 재주가 나온다', () => {
    const p = player([{ stat: 'skillSlots', add: -3 }]);
    expect(giveSkill(p, 'r.s2')).toBe(true);
    expect(giveSkill(p, 'r.s3')).toBe(false);
    let swaps = 0;
    for (let s = 0; s < SEEDS; s++) {
      const opts = levelUpOptions(p, ctx(s), 3);
      expect(opts.some((o) => o.kind === 'skill')).toBe(false);
      for (const o of opts) {
        if (o.kind !== 'skillSwap') continue;
        swaps++;
        expect(o.from).toBe('r.s2');
        expect(o.id).not.toBe('r.s2');
      }
    }
    expect(swaps).toBeGreaterThan(SEEDS / 10);
  });

  it('치운 것은 이번 판에 다시 나오지 않는다', () => {
    const p = player();
    const banished = new Set(['card:r.pi1', 'card:r.tti1', 'skill:r.s1', 'skill:r.s2']);
    for (let s = 0; s < SEEDS; s++) {
      for (const o of levelUpOptions(p, ctx(s, { banished }), 4)) expect(banished.has(key(o))).toBe(false);
      expect(banished.has(key(replacementOption(p, ctx(s, { banished }), [])))).toBe(false);
    }
  });

  it('치운 자리를 채울 때 남아 있는 것과 겹치지 않는다', () => {
    const p = player();
    for (let s = 0; s < SEEDS; s++) {
      const c = ctx(s);
      const opts = levelUpOptions(p, c, 3);
      const fresh = replacementOption(p, c, opts.slice(1));
      expect(opts.slice(1).map(key)).not.toContain(key(fresh));
    }
  });

  it('할 수 있는 각성은 반드시 낀다. 한 칸은 다른 것을 위해 남긴다', () => {
    const p = player();
    while (upgradeWeapon(p));
    expect(awakenings(p)).toEqual([]);
    giveCard(p, 'r.pi1');
    expect(awakenings(p)).toEqual([{ kind: 'awakenWeapon', id: 'r.gun', level: 5 }]);
    giveSkill(p, 'r.s1');
    while (upgradeSkill(p, 'r.s1'));
    giveCard(p, 'r.kkut1');
    giveSkill(p, 'r.s2');
    expect(awakenings(p).map(key)).toEqual(['awakenWeapon:r.gun', 'awakenSkill:r.s1']);
    for (let s = 0; s < SEEDS; s++) {
      const three = levelUpOptions(p, ctx(s), 3).map(key);
      expect(three.slice(0, 2)).toEqual(['awakenWeapon:r.gun', 'awakenSkill:r.s1']);
      expect(three[2].startsWith('awaken')).toBe(false);
      const two = levelUpOptions(p, ctx(s), 2).map(key);
      expect(two[0]).toBe('awakenWeapon:r.gun');
      expect(two[1].startsWith('awaken')).toBe(false);
    }
    // 각성하고 나면 더는 나오지 않는다
    expect(applyOption(p, { kind: 'awakenWeapon', id: 'r.gun', level: 5 }, baseRunMods())).toBe(true);
    expect(p.weapon.awakened).toBe(true);
    expect(awakenings(p).map(key)).toEqual(['awakenSkill:r.s1']);
  });

  it('줄 것이 떨어지면 덤으로 채운다: 다쳤으면 홍시, 엽전, 체력', () => {
    const p = player();
    while (upgradeWeapon(p));
    const banished = new Set([...Cards.ids().map((id) => `card:${id}`), ...Skills.ids().map((id) => `skill:${id}`)]);
    const full = levelUpOptions(p, ctx(1, { banished }), 3);
    expect(full.every((o) => o.kind === 'boon')).toBe(true);
    // 다치지 않았으면 홍시는 나오지 않는다
    expect(full.map((o) => o.id)).not.toContain('heal');
    expect(new Set(full.map(key)).size).toBeGreaterThanOrEqual(2);
    p.hp = p.maxHp / 2;
    const hurt = levelUpOptions(p, ctx(1, { banished }), 3);
    expect(hurt.map((o) => o.id)).toEqual(['heal', 'coins', 'maxHp']);
    for (const o of hurt) expect(o.level).toBeGreaterThan(0);
  });
});

describe('급과 운', () => {
  it('기본은 피 62 · 띠 27 · 열끗 9 · 광 2, 운이 위쪽을 끌어올린다', () => {
    expect(ODDS_BASE).toEqual([62, 27, 9, 2]);
    expect(rankWeights(ODDS_BASE, 0)).toEqual([62, 27, 9, 2]);
    const lucky = rankWeights(ODDS_BASE, 1);
    expect(lucky[0]).toBe(62);
    expect(lucky[1]).toBeCloseTo(40.5);
    expect(lucky[2]).toBeCloseTo(18);
    expect(lucky[3]).toBeCloseTo(5);
    const share = (w: number[], i: number): number => w[i] / w.reduce((a, b) => a + b, 0);
    for (let luck = 0; luck < 3; luck += 0.5) {
      const a = rankWeights(ODDS_BASE, luck);
      const b = rankWeights(ODDS_BASE, luck + 0.5);
      expect(share(b, 0)).toBeLessThan(share(a, 0));
      expect(share(b, 2)).toBeGreaterThan(share(a, 2));
      expect(share(b, 3)).toBeGreaterThan(share(a, 3));
    }
    // 운이 나빠도 가중치가 0 아래로 가지 않는다
    for (const w of rankWeights(ODDS_BASE, -5)) expect(w).toBeGreaterThan(0);
  });

  it('뽑아 보면 그 비율대로 나온다', () => {
    const tally = (p: SimPlayer, n: number): Record<CardRank, number> => {
      const out: Record<CardRank, number> = { pi: 0, tti: 0, kkut: 0, gwang: 0 };
      const c = ctx('odds');
      for (let i = 0; i < n; i++) out[rollCard(p, c, ODDS_BASE, new Set())!.rank]++;
      return out;
    };
    const N = 6000;
    const plain = tally(player(), N);
    expect(plain.pi / N).toBeGreaterThan(0.58);
    expect(plain.pi / N).toBeLessThan(0.66);
    expect(plain.tti / N).toBeGreaterThan(0.24);
    expect(plain.tti / N).toBeLessThan(0.3);
    expect(plain.kkut / N).toBeGreaterThan(0.07);
    expect(plain.kkut / N).toBeLessThan(0.11);
    expect(plain.gwang / N).toBeGreaterThan(0.01);
    expect(plain.gwang / N).toBeLessThan(0.032);
    const lucky = tally(player([{ stat: 'luck', add: 2 }]), N);
    expect(lucky.pi).toBeLessThan(plain.pi * 0.75);
    expect(lucky.kkut).toBeGreaterThan(plain.kkut * 1.5);
    expect(lucky.gwang).toBeGreaterThan(plain.gwang * 1.5);
  });

  it('그 급에 줄 패가 없으면 아래 급에서, 그것도 없으면 위 급에서 찾는다', () => {
    const p = player();
    const only = (keep: string[]): Set<string> => new Set(Cards.ids().filter((id) => !keep.includes(id)).map((id) => `card:${id}`));
    // 광만 뽑으라는데 광이 없다 → 열끗
    expect(rollCard(p, ctx(1, { banished: only(['r.kkut1', 'r.pi1']) }), [0, 0, 0, 1], new Set())!.id).toBe('r.kkut1');
    // 피만 뽑으라는데 피가 없다 → 위에서
    expect(rollCard(p, ctx(1, { banished: only(['r.tti2']) }), [1, 0, 0, 0], new Set())!.id).toBe('r.tti2');
    expect(rollCard(p, ctx(1, { banished: only([]) }), ODDS_BASE, new Set())).toBeNull();
    expect(cardPool(p, ctx(1), new Set(['card:r.pi1'])).some((c) => c.id === 'r.pi1')).toBe(false);
  });
});

describe('길목 보상', () => {
  it('싸움: 패 셋', () => {
    const p = player();
    for (let s = 0; s < SEEDS; s++) {
      const opts = rewardOptions(p, ctx(s), 'fight');
      expect(opts.length).toBe(3);
      expect(opts.every((o) => o.kind === 'card')).toBe(true);
      expect(new Set(opts.map(key)).size).toBe(3);
    }
  });

  it('사냥: 열끗 이상이 꼭 하나 끼고, 가끔 다른 연장이 나온다', () => {
    const p = player();
    upgradeWeapon(p);
    let swaps = 0;
    for (let s = 0; s < SEEDS; s++) {
      const opts = rewardOptions(p, ctx(s), 'hunt');
      expect(opts.length).toBe(3);
      expect(['kkut', 'gwang']).toContain(rankOf(opts[0]));
      const swap = opts.find((o) => o.kind === 'weaponSwap');
      if (swap) {
        swaps++;
        // 풀린 연장 가운데 지금 든 것 말고, 지금 단계 그대로
        expect(swap.id).toBe('r.bow');
        expect(swap.level).toBe(2);
      }
    }
    expect(swaps).toBeGreaterThan(SEEDS * 0.2);
    expect(swaps).toBeLessThan(SEEDS * 0.5);
  });

  it('우두머리: 열끗과 광만', () => {
    const p = player();
    for (let s = 0; s < SEEDS; s++) {
      const opts = rewardOptions(p, ctx(s), 'boss');
      expect(opts.length).toBe(3);
      for (const o of opts) expect(['kkut', 'gwang']).toContain(rankOf(o));
    }
  });

  it('보따리는 싸움 보상보다 급이 좋다', () => {
    const p = player();
    const high = (from: 'fight' | 'chest'): number => {
      let n = 0;
      for (let s = 0; s < SEEDS; s++) for (const o of rewardOptions(p, ctx(s), from)) if (rankOf(o) !== 'pi') n++;
      return n;
    };
    expect(ODDS_CHEST[0]).toBeLessThan(ODDS_BASE[0]);
    expect(high('chest')).toBeGreaterThan(high('fight') * 1.2);
  });

  it('줄 패가 모자라면 덤으로 채운다', () => {
    const p = player();
    const banished = new Set(Cards.ids().filter((id) => id !== 'r.pi1').map((id) => `card:${id}`));
    const opts = rewardOptions(p, ctx(3, { banished }), 'fight');
    expect(opts.map(key)).toEqual(['card:r.pi1', 'boon:coins', 'boon:maxHp']);
  });
});

describe('고른 것을 들인다', () => {
  const mods = baseRunMods();

  it('패 · 새 재주 · 올리기', () => {
    const p = player();
    expect(applyOption(p, { kind: 'card', id: 'r.pi2', level: 1 }, mods)).toBe(true);
    expect(p.cards).toEqual([{ defId: 'r.pi2', stacks: 1 }]);
    // 패의 보정이 곧바로 걸린다
    expect(p.maxHp).toBe(108);
    expect(applyOption(p, { kind: 'skill', id: 'r.s1', level: 1 }, mods)).toBe(true);
    expect(applyOption(p, { kind: 'skill', id: 'r.s1', level: 1 }, mods)).toBe(false);
    expect(applyOption(p, { kind: 'skillUp', id: 'r.s1', level: 2 }, mods)).toBe(true);
    expect(p.skills[0].level).toBe(2);
    expect(applyOption(p, { kind: 'skillUp', id: 'r.s4', level: 2 }, mods)).toBe(false);
    expect(applyOption(p, { kind: 'weaponUp', id: 'r.gun', level: 2 }, mods)).toBe(true);
    expect(p.weapon.level).toBe(2);
    expect(applyOption(p, { kind: 'card', id: '없는 패', level: 1 }, mods)).toBe(false);
    expect(applyOption(p, { kind: 'awakenWeapon', id: 'r.gun', level: 5 }, mods)).toBe(false);
  });

  it('다른 연장으로 바꿔 들면 단계는 그대로 간다', () => {
    const p = player();
    upgradeWeapon(p);
    upgradeWeapon(p);
    expect(applyOption(p, { kind: 'weaponSwap', id: 'r.bow', level: 3 }, mods)).toBe(true);
    expect(p.weapon.defId).toBe('r.bow');
    expect(p.weapon.level).toBe(3);
    expect(applyOption(p, { kind: 'weaponSwap', id: '없는 연장', level: 3 }, mods)).toBe(false);
  });

  it('재주를 바꿔 들면 그 칸에 단계 그대로 들어서고, 각성과 내려놓은 재주의 보정은 걷힌다', () => {
    const p = player();
    for (const id of ['r.s1', 'r.s2', 'r.s3']) giveSkill(p, id);
    const s2 = p.skills[1];
    s2.level = 4;
    s2.awakened = true;
    p.stats.setMods('skill:r.s2#k', [{ stat: 'damage', pct: 0.5 }]);
    p.gauges['skill:r.s2#g'] = { value: 1, max: 3, style: 'pips' };
    expect(applyOption(p, { kind: 'skillSwap', id: 'r.s5', level: 4, from: 'r.s2' }, mods)).toBe(true);
    expect(p.skills.map((s) => s.defId)).toEqual(['r.s1', 'r.s5', 'r.s3']);
    expect(p.skills[1].level).toBe(4);
    expect(p.skills[1].awakened).toBe(false);
    expect(p.stats.modsOf('skill:r.s2#k').length).toBe(0);
    expect(p.gauges['skill:r.s2#g']).toBeUndefined();
    // 쥐지 않은 재주를 내려놓거나, 이미 쥔 재주를 들거나, 없는 재주면 아무것도 바뀌지 않는다
    for (const bad of [
      { kind: 'skillSwap', id: 'r.s4', level: 1, from: 'r.s2' },
      { kind: 'skillSwap', id: 'r.s3', level: 1, from: 'r.s1' },
      { kind: 'skillSwap', id: '없는 재주', level: 1, from: 'r.s1' },
      { kind: 'skillSwap', id: 'r.s4', level: 1 },
    ] as UpgradeOption[]) {
      expect(applyOption(p, bad, mods)).toBe(false);
      expect(p.skills.map((s) => s.defId)).toEqual(['r.s1', 'r.s5', 'r.s3']);
    }
  });

  it('덤: 홍시는 체력을, 엽전은 엽전을 준다. 치유 배율을 탄다', () => {
    const p = player();
    p.hp = 10;
    expect(applyOption(p, { kind: 'boon', id: 'heal', level: 15 }, mods)).toBe(true);
    expect(p.hp).toBe(25);
    expect(applyOption(p, { kind: 'boon', id: 'heal', level: 20 }, { ...mods, healing: 0.5 })).toBe(true);
    expect(p.hp).toBe(35);
    p.hp = 95;
    applyOption(p, { kind: 'boon', id: 'heal', level: 50 }, mods);
    expect(p.hp).toBe(100);
    expect(applyOption(p, { kind: 'boon', id: 'coins', level: 16 }, mods)).toBe(true);
    expect(p.coins).toBe(16);
    // 최대 체력은 판 진행 층이 보정치로 건다 (Run 이 다룬다)
    expect(applyOption(p, { kind: 'boon', id: 'maxHp', level: 4 }, mods)).toBe(false);
  });

  it('단련: 연장부터, 연장이 다 올랐으면 가장 낮은 재주', () => {
    const p = player();
    expect(trainOption(p)).toEqual({ kind: 'weaponUp', id: 'r.gun', level: 2 });
    while (upgradeWeapon(p));
    expect(trainOption(p)).toBeNull();
    giveSkill(p, 'r.s1');
    giveSkill(p, 'r.s2');
    upgradeSkill(p, 'r.s1');
    expect(trainOption(p)).toEqual({ kind: 'skillUp', id: 'r.s2', level: 2 });
    while (upgradeSkill(p, 'r.s1'));
    while (upgradeSkill(p, 'r.s2'));
    expect(trainOption(p)).toBeNull();
    syncStats(p);
  });
});

describe('판 안에서', () => {
  it('특전: 고를 것 하나 더, 피 패를 들고 떠나기, 엽전을 들고 떠나기', () => {
    const run = Run.create(config({ perks: [['extraChoice', 'startCard:2', 'startCoins:3']] }), { seenStory: () => true });
    const p = run.world.players[0];
    expect(p.cards.reduce((a, c) => a + c.stacks, 0)).toBe(2);
    for (const c of p.cards) expect(Cards.get(c.defId).rank).toBe('pi');
    expect(p.coins).toBe(75);
    run.pickNode(run.choices()[0].id);
    run.world.hooks.xp(run.xpNext);
    run.step([null]);
    const offer = run.offer!;
    expect(offer.kind === 'levelup' && offer.options.length).toBe(4);
  });

  it('변덕: 고를 것이 하나 준다 (둘 아래로는 가지 않는다)', () => {
    const run = Run.create(config({ whims: ['r.stingy'] }), { seenStory: () => true });
    run.pickNode(run.choices()[0].id);
    run.world.hooks.xp(run.xpNext);
    run.step([null]);
    const offer = run.offer!;
    expect(offer.kind === 'levelup' && offer.options.length).toBe(2);
  });

  it('치우기: 그 자리가 다른 것으로 바뀌고, 치운 것은 다시 나오지 않는다', () => {
    const run = Run.create(config({ metaMods: [[{ stat: 'banishes', add: 2 }, { stat: 'rerolls', add: 30 }]] }), { seenStory: () => true });
    run.pickNode(run.choices()[0].id);
    run.world.hooks.xp(run.xpNext);
    run.step([null]);
    let offer = run.offer!;
    if (offer.kind !== 'levelup') throw new Error('단계 올림이 아니다');
    expect(offer.banishes).toBe(2);
    // 패나 새 재주가 보일 때까지 다시 뽑는다
    let at = offer.options.findIndex((o) => o.kind === 'card' || o.kind === 'skill');
    for (let i = 0; at < 0 && i < 20; i++) {
      run.reroll();
      at = offer.options.findIndex((o) => o.kind === 'card' || o.kind === 'skill');
    }
    const gone = offer.options[at].id;
    const others = offer.options.filter((_, i) => i !== at).map(key);
    expect(run.banish(at)).toBe(true);
    offer = run.offer!;
    if (offer.kind !== 'levelup') throw new Error('단계 올림이 아니다');
    expect(offer.banishes).toBe(1);
    expect(offer.options[at].id).not.toBe(gone);
    expect(offer.options.filter((_, i) => i !== at).map(key)).toEqual(others);
    expect(new Set(offer.options.map(key)).size).toBe(offer.options.length);
    // 연장 올리기는 치울 수 없다
    const up = offer.options.findIndex((o) => o.kind === 'weaponUp');
    if (up >= 0) expect(run.banish(up)).toBe(false);
    for (let i = 0; i < 25; i++) {
      run.reroll();
      const now = run.offer!;
      if (now.kind === 'levelup') expect(now.options.map((o) => o.id)).not.toContain(gone);
    }
  });

  it('덤으로 받은 최대 체력은 판이 끝날 때까지 간다', () => {
    const run = Run.create(config(), { seenStory: () => true });
    const p = run.world.players[0] as SimPlayer;
    while (upgradeWeapon(p));
    run.pickNode(run.choices()[0].id);
    run.world.hooks.xp(run.xpNext);
    run.step([null]);
    const offer = run.offer!;
    if (offer.kind !== 'levelup') throw new Error('단계 올림이 아니다');
    // 고를 것을 덤으로 바꿔 끼운다 (줄 것이 떨어진 판을 흉내)
    offer.options[0] = { kind: 'boon', id: 'maxHp', level: 4 };
    expect(run.choose(0)).toBe(true);
    expect(p.maxHp).toBe(104);
    expect(p.hp).toBe(104);
  });
});
