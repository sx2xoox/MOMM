/**
 * 고를 것을 짓고, 고른 것을 밤손님에게 들인다.
 *
 * 단계가 오르면 셋(특전이 있으면 넷) 가운데 하나: 새 재주(칸이 다 찼으면 재주 바꿔 들기) · 재주 올리기 · 연장 올리기 · 패 · 각성.
 * 싸움을 넘기면 패 셋 가운데 하나. 장터는 패 셋, 올리기 하나, 홍시 하나, 패 버리기.
 * 여기 함수들은 월드를 굴리지 않는다 — 함께하기의 손님 기기도 제 밤손님 몫을 이 함수들로 지을 수 있다.
 */
import type { Rng } from '@/core/rng';
import { Cards, Skills, Weapons } from '../registry';
import type { CardDef, CardRank, NodeKind, Player, RunMods, ShopItem, UpgradeOption } from '../types';
import {
  awakenSkill,
  awakenWeapon,
  canAwaken,
  cardStacks,
  giveCard,
  giveSkill,
  MAX_LEVEL,
  maxStacksOf,
  skillSlots,
  swapSkill,
  swapWeapon,
  upgradeSkill,
  upgradeWeapon,
} from '../build';
import type { SimPlayer } from '../internal';
import { syncStats } from '../players';
import { CARD_PRICE, HEAL_PRICE, price, REMOVE_PRICE, SHOP_HEAL, UPGRADE_PRICE } from './scaling';

export const RANKS: readonly CardRank[] = ['pi', 'tti', 'kkut', 'gwang'];
export type RankOdds = readonly [number, number, number, number];

/** 급이 나올 가중치 (피 · 띠 · 열끗 · 광). 운(luck)이 위쪽을 끌어올린다 */
export const ODDS_BASE: RankOdds = [62, 27, 9, 2];
export const ODDS_HUNT: RankOdds = [50, 33, 14, 3];
export const ODDS_CHEST: RankOdds = [38, 38, 19, 5];
/** 열끗 이상만 */
export const ODDS_HIGH: RankOdds = [0, 0, 85, 15];
export const ODDS_BOSS: RankOdds = [0, 0, 80, 20];
const ODDS_SHOP: readonly RankOdds[] = [
  [70, 30, 0, 0],
  [0, 70, 30, 0],
  [0, 0, 88, 12],
];
/** 운 1 마다 띠 +50% · 열끗 +100% · 광 +150% */
const LUCK_PULL: RankOdds = [0, 0.5, 1, 1.5];

/** 사냥 보상에 다른 연장이 끼어들 확률 */
const SWAP_CHANCE = 0.35;
const BOON_HEAL = 15;
const BOON_MAX_HP = 4;

export interface OfferCtx {
  rng: Rng;
  /** 풀린 콘텐츠 id (RunConfig.unlocked) */
  unlocked: ReadonlySet<string>;
  /** 이 밤손님이 치운 것 ('card:<id>' · 'skill:<id>') — 이번 판에는 다시 나오지 않는다 */
  banished: ReadonlySet<string>;
  act: number;
  mods: RunMods;
  /** 엎어 둔 패(blindCards): 피 → 띠, 띠 → 열끗으로 한 급 올려 뽑는다 (올린 급에 줄 패가 없으면 그대로) */
  blind?: boolean;
}

/** 고르기에 나올 수 있는가: 잠금 조건이 없거나, 풀린 목록에 있다 */
export function isOpen(def: { id: string; unlock?: string }, unlocked: ReadonlySet<string>): boolean {
  return def.unlock === undefined || unlocked.has(def.id);
}

const keyOf = (o: { kind: string; id: string }): string => `${o.kind}:${o.id}`;

/** 운을 반영한 급별 가중치 */
export function rankWeights(odds: RankOdds, luck: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < 4; i++) out.push(odds[i] * Math.max(0.2, 1 + LUCK_PULL[i] * luck));
  return out;
}

/** 지금 이 밤손님에게 줄 수 있는 패: 풀렸고, 고르기용이고, 더 겹칠 수 있고, 치우지 않았다 */
export function cardPool(player: Player, ctx: OfferCtx, taken: ReadonlySet<string>): CardDef[] {
  const out: CardDef[] = [];
  for (const def of Cards.all()) {
    if (def.special === true || !isOpen(def, ctx.unlocked) || ctx.banished.has(`card:${def.id}`)) continue;
    if (taken.has(`card:${def.id}`)) continue;
    if (cardStacks(player, def.id) >= maxStacksOf(def)) continue;
    out.push(def);
  }
  return out;
}

/**
 * 급을 먼저 굴리고 그 급에서 패 하나를 뽑는다. 그 급에 줄 패가 없으면 가까운 급에서 찾는다 —
 * 가중치가 있는 급(이 보상이 원래 주려던 급)부터, 같은 거리면 낮은 급부터.
 * 엎어 둔 패(ctx.blind)면 찾은 급이 피 · 띠일 때 한 급 위(띠 · 열끗)에서 뽑는다. 그 급에 줄 패가 없으면 그대로.
 */
export function rollCard(player: Player, ctx: OfferCtx, odds: RankOdds, taken: ReadonlySet<string>): CardDef | null {
  const pool = cardPool(player, ctx, taken);
  if (pool.length === 0) return null;
  const weights = rankWeights(odds, player.stats.get('luck'));
  const want = RANKS.indexOf(ctx.rng.weighted(RANKS, weights));
  const near = [0, 1, 2, 3].filter((r) => r !== want).sort((x, y) => Math.abs(x - want) - Math.abs(y - want) || x - y);
  const tryOrder = [want, ...near.filter((r) => weights[r] > 0), ...near.filter((r) => !(weights[r] > 0))];
  for (const r of tryOrder) {
    const same = pool.filter((c) => c.rank === RANKS[r]);
    if (same.length === 0) continue;
    if (ctx.blind === true && r < BLIND_TOP) {
      const up = pool.filter((c) => c.rank === RANKS[r + 1]);
      if (up.length > 0) return ctx.rng.pick(up);
    }
    return ctx.rng.pick(same);
  }
  return null;
}

/** 엎어 둔 패가 올리는 급의 끝: 피(0) · 띠(1)만 오른다. 열끗 · 광은 그대로 */
const BLIND_TOP = 2;

/**
 * 판을 열 때 고르는 열끗 (특전 startKkut): 풀린 열끗 가운데 겹치지 않게 count 장.
 * 줄 열끗이 모자라면 있는 만큼만 (하나도 없으면 빈 목록).
 */
export function kkutOptions(player: Player, ctx: OfferCtx, count = 3): UpgradeOption[] {
  const pool = cardPool(player, ctx, new Set()).filter((c) => c.rank === 'kkut');
  const out: UpgradeOption[] = [];
  while (out.length < count && pool.length > 0) {
    const i = ctx.rng.int(0, pool.length - 1);
    out.push(cardOption(player, pool[i]));
    pool.splice(i, 1);
  }
  return out;
}

function cardOption(player: Player, def: CardDef): UpgradeOption {
  return { kind: 'card', id: def.id, level: cardStacks(player, def.id) + 1 };
}

function newSkillOption(player: Player, ctx: OfferCtx, taken: ReadonlySet<string>): UpgradeOption | null {
  if (player.skills.length >= skillSlots(player)) return null;
  const pool = Skills.all().filter(
    (s) => isOpen(s, ctx.unlocked) && !ctx.banished.has(`skill:${s.id}`) && !taken.has(`skill:${s.id}`) && !player.skills.some((o) => o.defId === s.id),
  );
  if (pool.length === 0) return null;
  return { kind: 'skill', id: ctx.rng.pick(pool).id, level: 1 };
}

/**
 * 재주 칸이 다 찼을 때 새 재주 고르기 대신 나오는 것: 쥔 재주 하나를 내려놓고 그 단계 그대로 새 재주를 든다
 * (연장 바꿔 들기와 같다). 한 우물(칸 하나)에서도 재주를 갈아탈 길이 남는다.
 */
function skillSwapOption(player: Player, ctx: OfferCtx, taken: ReadonlySet<string>): UpgradeOption | null {
  if (player.skills.length === 0 || player.skills.length < skillSlots(player)) return null;
  const pool = Skills.all().filter(
    (s) => isOpen(s, ctx.unlocked) && !ctx.banished.has(`skill:${s.id}`) && !taken.has(`skillSwap:${s.id}`) && !player.skills.some((o) => o.defId === s.id),
  );
  if (pool.length === 0) return null;
  const id = ctx.rng.pick(pool).id;
  const out = ctx.rng.pick(player.skills);
  return { kind: 'skillSwap', id, level: out.level, from: out.defId };
}

function skillUpOption(player: Player, ctx: OfferCtx, taken: ReadonlySet<string>): UpgradeOption | null {
  const pool = player.skills.filter((s) => s.level < MAX_LEVEL && !taken.has(`skillUp:${s.defId}`));
  if (pool.length === 0) return null;
  const s = ctx.rng.pick(pool);
  return { kind: 'skillUp', id: s.defId, level: s.level + 1 };
}

function weaponUpOption(player: Player, taken: ReadonlySet<string>): UpgradeOption | null {
  const w = player.weapon;
  if (w.level >= MAX_LEVEL || taken.has(`weaponUp:${w.defId}`)) return null;
  return { kind: 'weaponUp', id: w.defId, level: w.level + 1 };
}

function boonOption(player: Player, ctx: OfferCtx, taken: ReadonlySet<string>): UpgradeOption {
  if (player.hp < player.maxHp && !taken.has('boon:heal')) return { kind: 'boon', id: 'heal', level: BOON_HEAL };
  if (!taken.has('boon:coins')) return { kind: 'boon', id: 'coins', level: 12 + 4 * Math.min(10, ctx.act) };
  return { kind: 'boon', id: 'maxHp', level: BOON_MAX_HP };
}

type Category = 'skill' | 'skillUp' | 'weaponUp' | 'card';

/** 재주 칸이 다 찼을 때 '재주' 몫(바꿔 들기)의 가중치. 새 재주(26 · 42)보다 드물다 */
export const SKILL_SWAP_WEIGHT = 14;

/** 각성 말고 고를 것 하나. 줄 것이 떨어지면 덤(회복·엽전·체력)으로 채운다 */
function rollOption(player: Player, ctx: OfferCtx, taken: ReadonlySet<string>, odds: RankOdds): UpgradeOption {
  const cats: Category[] = ['skill', 'skillUp', 'weaponUp', 'card'];
  const upgradable = player.skills.filter((s) => s.level < MAX_LEVEL).length;
  const full = player.skills.length > 0 && player.skills.length >= skillSlots(player);
  const weights = [
    // 재주가 적을 때는 새 재주가 자주 보인다. 칸이 다 차면 바꿔 들기로 가끔 나온다
    full ? SKILL_SWAP_WEIGHT : player.skills.length < 2 ? 42 : 26,
    Math.min(30, 9 * upgradable),
    20,
    46,
  ];
  while (cats.length > 0) {
    const cat = ctx.rng.weighted(cats, weights);
    let opt: UpgradeOption | null = null;
    switch (cat) {
      case 'skill':
        opt = full ? skillSwapOption(player, ctx, taken) : newSkillOption(player, ctx, taken);
        break;
      case 'skillUp':
        opt = skillUpOption(player, ctx, taken);
        break;
      case 'weaponUp':
        opt = weaponUpOption(player, taken);
        break;
      case 'card': {
        const def = rollCard(player, ctx, odds, taken);
        opt = def === null ? null : cardOption(player, def);
        break;
      }
    }
    if (opt !== null) return opt;
    const i = cats.indexOf(cat);
    cats.splice(i, 1);
    weights.splice(i, 1);
  }
  return boonOption(player, ctx, taken);
}

/** 지금 할 수 있는 각성 전부 (연장 먼저, 그다음 재주 칸 순) */
export function awakenings(player: Player): UpgradeOption[] {
  const out: UpgradeOption[] = [];
  if (canAwaken(player, 'weapon')) out.push({ kind: 'awakenWeapon', id: player.weapon.defId, level: player.weapon.level });
  for (const s of player.skills) if (canAwaken(player, s.defId)) out.push({ kind: 'awakenSkill', id: s.defId, level: s.level });
  return out;
}

/**
 * 단계가 올랐을 때 고를 것 count 개. 할 수 있는 각성은 반드시 낀다(한 칸은 다른 것을 위해 남긴다).
 * 한 번에 같은 것이 두 번 나오지 않는다.
 */
export function levelUpOptions(player: Player, ctx: OfferCtx, count: number): UpgradeOption[] {
  const n = Math.max(1, count);
  const out = awakenings(player).slice(0, Math.max(1, n - 1));
  const taken = new Set(out.map(keyOf));
  while (out.length < n) {
    const opt = rollOption(player, ctx, taken, ODDS_BASE);
    out.push(opt);
    taken.add(keyOf(opt));
  }
  return out;
}

/** 치운 자리를 채울 것 하나. others = 그 자리 말고 지금 보이는 것들 */
export function replacementOption(player: Player, ctx: OfferCtx, others: readonly UpgradeOption[]): UpgradeOption {
  return rollOption(player, ctx, new Set(others.map(keyOf)), ODDS_BASE);
}

function fillCards(player: Player, ctx: OfferCtx, out: UpgradeOption[], taken: Set<string>, count: number, odds: RankOdds): void {
  while (out.length < count) {
    const def = rollCard(player, ctx, odds, taken);
    const opt = def === null ? boonOption(player, ctx, taken) : cardOption(player, def);
    out.push(opt);
    taken.add(keyOf(opt));
  }
}

/** 지금 든 것 말고, 풀려 있는 연장 하나 (지금 단계 그대로 바꿔 든다) */
function swapOption(player: Player, ctx: OfferCtx): UpgradeOption | null {
  const pool = Weapons.all().filter((w) => w.id !== player.weapon.defId && isOpen(w, ctx.unlocked));
  if (pool.length === 0) return null;
  return { kind: 'weaponSwap', id: ctx.rng.pick(pool).id, level: player.weapon.level };
}

/**
 * 길목을 넘기고 받는 것 (셋 가운데 하나).
 *  fight 패 셋 · hunt 열끗 이상 하나가 꼭 끼고, 가끔 다른 연장 · boss 열끗과 광만 · chest 급이 더 좋은 패 셋
 */
export function rewardOptions(player: Player, ctx: OfferCtx, from: NodeKind, count = 3): UpgradeOption[] {
  const out: UpgradeOption[] = [];
  const taken = new Set<string>();
  switch (from) {
    case 'hunt': {
      const high = rollCard(player, ctx, ODDS_HIGH, taken);
      if (high !== null) {
        out.push(cardOption(player, high));
        taken.add(`card:${high.id}`);
      }
      if (ctx.rng.chance(SWAP_CHANCE)) {
        const swap = swapOption(player, ctx);
        if (swap !== null) {
          out.push(swap);
          taken.add(keyOf(swap));
        }
      }
      fillCards(player, ctx, out, taken, count, ODDS_HUNT);
      break;
    }
    case 'boss':
      fillCards(player, ctx, out, taken, count, ODDS_BOSS);
      break;
    case 'chest':
      fillCards(player, ctx, out, taken, count, ODDS_CHEST);
      break;
    default:
      fillCards(player, ctx, out, taken, count, ODDS_BASE);
  }
  return out;
}

/** 단련하면 오르는 것: 연장, 연장이 다 올랐으면 가장 낮은 재주. 올릴 것이 없으면 null */
export function trainOption(player: Player): UpgradeOption | null {
  const w = player.weapon;
  if (w.level < MAX_LEVEL) return { kind: 'weaponUp', id: w.defId, level: w.level + 1 };
  let best: Player['skills'][number] | null = null;
  for (const s of player.skills) if (s.level < MAX_LEVEL && (best === null || s.level < best.level)) best = s;
  return best === null ? null : { kind: 'skillUp', id: best.defId, level: best.level + 1 };
}

export interface ShopTerms {
  /** 특전으로 깎이는 비율 0..0.4 */
  discount: number;
  /** 변덕: 값이 1.5배 */
  costly: boolean;
}

/** 장터에 깔리는 물건: 패 셋(급이 낮은 것부터), 올리기 하나 */
export function shopGoods(player: Player, shopCtx: OfferCtx, terms: ShopTerms): ShopItem[] {
  // 장의 패는 엎어 두지 않는다 (blindCards 는 고르기 · 보상만)
  const ctx: OfferCtx = shopCtx.blind === true ? { ...shopCtx, blind: false } : shopCtx;
  const items: ShopItem[] = [];
  const taken = new Set<string>();
  for (const odds of ODDS_SHOP) {
    const def = rollCard(player, ctx, odds, taken);
    if (def === null) continue;
    taken.add(`card:${def.id}`);
    items.push({ option: cardOption(player, def), price: price(CARD_PRICE[def.rank], ctx.act, terms.discount, terms.costly), sold: false });
  }
  // 올리기: 연장과 재주 가운데 하나
  const ups: UpgradeOption[] = [];
  const wu = weaponUpOption(player, taken);
  if (wu !== null) ups.push(wu);
  const su = skillUpOption(player, ctx, taken);
  if (su !== null) ups.push(su);
  if (ups.length > 0) {
    // 쥘 수 있는 패가 다 떨어진 장(패가 하나도 안 나왔다)에는 올리기를 둘 다 깐다: 모인 엽전을 쓸 곳이 남는다
    const all = items.length === 0;
    for (const up of all ? ups : [ctx.rng.pick(ups)]) {
      items.push({ option: up, price: price(UPGRADE_PRICE, ctx.act, terms.discount, terms.costly), sold: false });
    }
  }
  return items;
}

/** 장터에 늘 있는 것: 홍시(회복)와 패 버리기 */
export function shopServices(ctx: OfferCtx, terms: ShopTerms): ShopItem[] {
  return [
    { option: { kind: 'heal', id: 'heal', level: Math.round(SHOP_HEAL * 100) }, price: price(HEAL_PRICE, ctx.act, terms.discount, terms.costly), sold: false },
    { option: { kind: 'removeCard', id: 'removeCard', level: 1 }, price: price(REMOVE_PRICE, ctx.act, terms.discount, terms.costly), sold: false },
  ];
}

/** 판 밖(길목 사이)에서 체력을 채운다. 실제로 찬 양을 돌려준다 */
export function healOutside(player: Player, amount: number, mods: RunMods): number {
  const p = player as SimPlayer;
  syncStats(p);
  if (!(amount > 0)) return 0;
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + amount * mods.healing);
  return p.hp - before;
}

/**
 * 고른 것을 밤손님에게 들인다. 들였으면 true.
 * 덤(boon) 가운데 maxHp 는 판 진행 층이 보정치로 걸어야 하므로 여기서는 다루지 않는다(false).
 */
export function applyOption(player: Player, opt: UpgradeOption, mods: RunMods): boolean {
  const p = player as SimPlayer;
  let ok = false;
  switch (opt.kind) {
    case 'card':
      ok = Cards.has(opt.id) && giveCard(p, opt.id);
      break;
    case 'skill':
      ok = Skills.has(opt.id) && giveSkill(p, opt.id);
      break;
    case 'skillUp':
      ok = upgradeSkill(p, opt.id);
      break;
    case 'weaponUp':
      ok = upgradeWeapon(p);
      break;
    case 'awakenWeapon':
      ok = awakenWeapon(p);
      break;
    case 'awakenSkill':
      ok = awakenSkill(p, opt.id);
      break;
    case 'weaponSwap':
      if (Weapons.has(opt.id)) {
        swapWeapon(p, opt.id, true);
        ok = true;
      }
      break;
    case 'skillSwap':
      ok = opt.from !== undefined && swapSkill(p, opt.from, opt.id, true);
      break;
    case 'boon':
      if (opt.id === 'heal') {
        healOutside(p, (p.maxHp * opt.level) / 100, mods);
        ok = true;
      } else if (opt.id === 'coins') {
        p.coins += Math.max(0, Math.round(opt.level));
        ok = true;
      }
      break;
  }
  syncStats(p);
  return ok;
}
