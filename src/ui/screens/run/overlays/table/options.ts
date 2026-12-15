/**
 * 고르기 판의 셈 (DOM 을 모른다 — tests/ui/run-table.test.ts 가 바로 부른다).
 *
 * 고를 것(UpgradeOption · 장터 물건)을 화면에 놓을 꼴로 바꾸고, 살 수 있는지, 사건의 말을 고를 수 있는지,
 * 사건 뒤에 일어난 일을 한 줄씩 어떻게 적는지 정한다. 정의를 찾지 못해도 던지지 않는다(이름만 "알 수 없는 것").
 */
import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import type { UiKey } from '@/i18n/ko';
import { ELEMENT_COLOR } from '@/render/palette';
import type { IconSpec } from '@/render/look';
import { MAX_LEVEL } from '@/sim/build';
import { Cards, Enemies, Events, Lores, Skills, Weapons } from '@/sim/registry';
import type { CardDef, EventChoice, EventDef, EventOutcome, LText, NodeKind, Offer, RunGain, ShopItem, UpgradeOption, WeaponLevel } from '@/sim/types';
import { markOf } from '@/ui/components/SuitMark';
import type { MarkKind } from '@/ui/components/SuitMark';

/** 패 모서리에 찍는 표식. fill = 새것(붉은 바탕), line = 오른 것(붉은 테) */
export interface Mark {
  label: string;
  cut: 'fill' | 'line';
}

export interface OptionView {
  /** 같은 것을 가리키는 이름 (다시 뽑기·치우기 뒤 새로 깔린 자리를 알아본다) */
  key: string;
  kind: ShopItem['option']['kind'];
  /** 패면 화투로 그린다 */
  card: CardDef | null;
  icon: IconSpec;
  name: string;
  /** 한 줄 (≤ 34자) */
  line: string;
  /** "더 보기"에서만 보이는 줄 (최대 3) */
  detail: string[];
  mark: Mark | null;
  /** 연장·재주의 단계 칸 (고른 뒤의 단계) */
  pips: { value: number; max: number } | null;
  /** 기운 색 띠 */
  band: string | null;
  /** 기운 표 (띠 위의 꼴) */
  suitMark: MarkKind | null;
  /** 각성·비기 (치자빛 바탕) */
  bright: boolean;
  /** 치우기를 걸 수 있다 (패와 새 재주만) */
  banishable: boolean;
  /** 엎어 둔 패(blindCards): 뒷면(기운 색 · 급 테두리)만 보인다 */
  blind?: boolean;
  /** 재주 바꿔 들기: 내려놓는 재주 쪽지 (「도깨비불」 대신) */
  gives?: string;
  /** 무엇인지의 꼬리표 (패 · 재주 · 연장). 덤 · 장터 일에는 없다 */
  sort?: string;
}

const lines = (d: readonly LText[] | undefined): string[] => (d ?? []).slice(0, 3).map((l) => tx(l));

/** 단계 n(2..5)에서 달라지는 점 */
function levelLine(levels: readonly WeaponLevel[] | undefined, level: number): string | null {
  const l = levels?.[level - 2];
  return l ? tx(l.desc) : null;
}

/**
 * 올리기 패의 더 보기: 이 단계 뒤로 이어지는 단계들 ("4단 · 같은 닭을 거푸 맞히면 더 아프다.").
 * 1단의 수치를 그대로 적으면 올린 뒤의 값으로 읽혀서, 이 길이 어디로 가는지를 대신 보인다. 마지막 단계면 빈 목록.
 */
function nextLevels(levels: readonly WeaponLevel[] | undefined, level: number): string[] {
  const out: string[] = [];
  for (let n = level + 1; n <= MAX_LEVEL && out.length < 3; n++) {
    const l = levels?.[n - 2];
    if (l) out.push(t('table.upNext', { n, line: tx(l.desc) }));
  }
  return out;
}

const BOON_ICON: Record<string, string> = { heal: 'persimmon', coins: 'coin', maxHp: 'peach' };

function unknown(opt: { kind: OptionView['kind']; id: string; level: number }): OptionView {
  return {
    key: `${opt.kind}:${opt.id}:${opt.level}`,
    kind: opt.kind,
    card: null,
    icon: { motif: 'question' },
    name: t('table.unknown'),
    line: '',
    detail: [],
    mark: null,
    pips: null,
    band: null,
    suitMark: null,
    bright: false,
    banishable: opt.kind === 'card' || opt.kind === 'skill',
  };
}

/** 엎어 둔 패(blindCards): 패라면 이름 · 한 줄 · 더 보기를 가리고 뒷면으로 놓는다. 패가 아니면 그대로 */
export function blindView(v: OptionView): OptionView {
  if (v.card === null) return v;
  return { ...v, name: t('table.blind.name'), line: t('table.blind.line'), detail: [], mark: null, blind: true };
}

/** 고를 것 하나를 화면에 놓을 꼴로 */
export function viewOption(opt: UpgradeOption | ShopItem['option']): OptionView {
  const key = `${opt.kind}:${opt.id}:${opt.level}`;
  const v = viewBase(opt, key);
  const sort = sortOf(opt.kind);
  return sort ? { ...v, sort } : v;
}

/** 꼬리표: 고를 것의 갈래 이름 (단계 올림의 석 장이 다 패로 읽히지 않게) */
function sortOf(kind: OptionView['kind']): string | null {
  switch (kind) {
    case 'card':
      return t('table.sort.card');
    case 'skill':
    case 'skillUp':
    case 'awakenSkill':
    case 'skillSwap':
      return t('table.sort.skill');
    case 'weaponUp':
    case 'awakenWeapon':
    case 'weaponSwap':
      return t('table.sort.weapon');
    default:
      return null;
  }
}

function viewBase(opt: UpgradeOption | ShopItem['option'], key: string): OptionView {
  const base = { key, kind: opt.kind, card: null, mark: null, pips: null, band: null, suitMark: null, bright: false, banishable: false, detail: [] as string[] };
  switch (opt.kind) {
    case 'card': {
      const def = Cards.find(opt.id);
      if (!def) return unknown(opt);
      return {
        ...base,
        card: def,
        icon: def.icon,
        name: tx(def.name),
        line: tx(def.desc),
        detail: lines(def.detail),
        mark: opt.level > 1 ? { label: t('table.mark.stacks', { n: opt.level }), cut: 'line' } : { label: t('seal.fresh'), cut: 'fill' },
        banishable: true,
      };
    }
    case 'skill':
    case 'skillUp':
    case 'awakenSkill': {
      const def = Skills.find(opt.id);
      if (!def) return unknown(opt);
      const band = ELEMENT_COLOR[def.element];
      if (opt.kind === 'awakenSkill') {
        return {
          ...base,
          icon: def.icon,
          name: tx(def.awaken?.name ?? def.name),
          line: tx(def.awaken?.desc ?? def.desc),
          mark: { label: t('codex.secret'), cut: 'fill' },
          pips: { value: MAX_LEVEL, max: MAX_LEVEL },
          band,
        suitMark: markOf(def.element),
          bright: true,
        };
      }
      const up = opt.kind === 'skillUp';
      return {
        ...base,
        icon: def.icon,
        name: tx(def.name),
        line: (up ? levelLine(def.levels, opt.level) : null) ?? tx(def.desc),
        detail: up ? nextLevels(def.levels, opt.level) : lines(def.detail),
        mark: up ? { label: t('codex.level', { n: opt.level }), cut: 'line' } : { label: t('seal.fresh'), cut: 'fill' },
        pips: { value: Math.min(opt.level, MAX_LEVEL), max: MAX_LEVEL },
        band,
        suitMark: markOf(def.element),
        banishable: !up,
      };
    }
    case 'skillSwap': {
      const def = Skills.find(opt.id);
      if (!def) return unknown(opt);
      const out = opt.from !== undefined ? Skills.find(opt.from) : undefined;
      return {
        ...base,
        icon: def.icon,
        name: tx(def.name),
        line: tx(def.desc),
        detail: [t('table.swapLine'), ...lines(def.detail)].slice(0, 3),
        mark: { label: t('table.mark.swap'), cut: 'fill' },
        pips: { value: Math.min(opt.level, MAX_LEVEL), max: MAX_LEVEL },
        band: ELEMENT_COLOR[def.element],
        suitMark: markOf(def.element),
        gives: t('table.gives', { name: out ? tx(out.name) : t('table.unknown') }),
      };
    }
    case 'weaponUp':
    case 'awakenWeapon':
    case 'weaponSwap': {
      const def = Weapons.find(opt.id);
      if (!def) return unknown(opt);
      const band = ELEMENT_COLOR[def.element];
      if (opt.kind === 'awakenWeapon') {
        return {
          ...base,
          icon: def.icon,
          name: tx(def.awaken?.name ?? def.name),
          line: tx(def.awaken?.desc ?? def.desc),
          mark: { label: t('codex.awaken'), cut: 'fill' },
          pips: { value: MAX_LEVEL, max: MAX_LEVEL },
          band,
        suitMark: markOf(def.element),
          bright: true,
        };
      }
      if (opt.kind === 'weaponSwap') {
        return {
          ...base,
          icon: def.icon,
          name: tx(def.name),
          line: tx(def.desc),
          detail: [t('table.swapLine'), ...lines(def.detail)].slice(0, 3),
          mark: { label: t('table.mark.swap'), cut: 'fill' },
          pips: { value: Math.min(opt.level, MAX_LEVEL), max: MAX_LEVEL },
          band,
        suitMark: markOf(def.element),
        };
      }
      return {
        ...base,
        icon: def.icon,
        name: tx(def.name),
        line: levelLine(def.levels, opt.level) ?? tx(def.desc),
        detail: nextLevels(def.levels, opt.level),
        mark: { label: t('codex.level', { n: opt.level }), cut: 'line' },
        pips: { value: Math.min(opt.level, MAX_LEVEL), max: MAX_LEVEL },
        band,
        suitMark: markOf(def.element),
      };
    }
    case 'boon': {
      const id = opt.id === 'coins' || opt.id === 'maxHp' ? opt.id : 'heal';
      return {
        ...base,
        icon: { motif: BOON_ICON[id]! },
        name: t(`table.boon.${id}.name`),
        line: t(`table.boon.${id}.line`, { n: opt.level }),
      };
    }
    case 'heal':
      return { ...base, icon: { motif: 'persimmon' }, name: t('table.boon.heal.name'), line: t('table.boon.heal.line', { n: opt.level }) };
    case 'removeCard':
      return { ...base, icon: { motif: 'banish' }, name: t('table.shop.remove.name'), line: t('table.shop.remove.line') };
    case 'reroll':
      return { ...base, icon: { motif: 'reroll' }, name: t('table.shop.reroll.name'), line: t('table.shop.reroll.line') };
  }
  return unknown(opt);
}

// ── 장터 ────────────────────────────────────────────────────────────────────

/** 장터에 깔리는 물건(패·올리기)인가, 늘 있는 일(홍시·패 버리기)인가 */
export function isService(item: ShopItem): boolean {
  const k = item.option.kind;
  return k === 'heal' || k === 'removeCard' || k === 'reroll';
}

export type BuyBlock = 'sold' | 'poor' | 'full' | 'noCards' | null;

export interface Wallet {
  coins: number;
  hp: number;
  maxHp: number;
  /** 쥔 패 수 */
  cards: number;
}

/** 지금 살 수 있는가. 못 사면 그 까닭 (팔렸다 → 엽전 → 체력 가득 → 버릴 패 없음 순) */
export function buyBlock(item: ShopItem, w: Wallet): BuyBlock {
  if (item.sold) return 'sold';
  if (item.option.kind === 'heal' && w.hp >= w.maxHp) return 'full';
  if (item.option.kind === 'removeCard' && w.cards <= 0) return 'noCards';
  if (w.coins < item.price) return 'poor';
  return null;
}

/** 못 사는 까닭 한 줄 */
export function blockLine(b: BuyBlock): string {
  switch (b) {
    case 'poor':
      return t('table.shop.poor');
    case 'full':
      return t('table.shop.full');
    case 'noCards':
      return t('table.shop.noCards');
    default:
      return '';
  }
}

// ── 사건 ────────────────────────────────────────────────────────────────────

export interface EventChoiceView {
  label: string;
  hint: string;
  cost: number;
  ok: boolean;
  /** 엽전은 넉넉하지만 쥔 패가 없어 고를 수 없다 (EventChoice.needs 'card') */
  noCards: boolean;
}

/** open: 판 진행 층이 적어 준 "말마다 지금 고를 수 있는가" (Offer.open). 없으면 엽전만 본다 */
export function eventChoices(def: EventDef, coins: number, open?: readonly boolean[]): EventChoiceView[] {
  return def.choices.map((c, i) => {
    const cost = c.cost ?? 0;
    const ok = open?.[i] ?? cost <= coins;
    return { label: tx(c.label), hint: c.hint ? tx(c.hint) : '', cost, ok, noCards: !ok && cost <= coins && c.needs === 'card' };
  });
}

export function findEvent(id: string): EventDef | undefined {
  return Events.find(id);
}

/** 사건의 더 보기 줄 수 (DESIGN 5장: 수치·조건은 세 줄까지) */
export const EVENT_DETAIL_LINES = 3;

const pct = (v: number): number => Math.round(Math.abs(v) * 100);

/** 끝 글자가 받침 있는 한글인가 (한글이 아닌 끝 글자는 받침이 있는 것으로 친다: 「X과」) */
export function endsInBatchim(word: string): boolean {
  const last = word.codePointAt(word.length - 1) ?? 0;
  if (last < 0xac00 || last > 0xd7a3) return true;
  return (last - 0xac00) % 28 !== 0;
}

/** note 는 "까닭. 수치" 꼴이다: 더 보기에는 수치 쪽만 */
function noteFigure(note: string): string {
  const at = note.indexOf('. ');
  return at >= 0 ? note.slice(at + 2).trim() : note.trim();
}

type PlainOutcome = Exclude<EventOutcome, { type: 'chance' }>;

/** 패 n 장 (같은 패를 여러 번 주면 한 마디로 모은다: 「불 기운 피 패 2장」) */
function cardPhrase(o: Extract<PlainOutcome, { type: 'card' }>, n: number): string {
  const def = o.id !== undefined ? Cards.find(o.id) : undefined;
  if (def) return t('table.event.more.cardNamed', { name: tx(def.name), n });
  const rank = o.rank ? t(`rank.${o.rank}` as UiKey) : '';
  const suit = o.suit ? t(`suit.${o.suit}` as UiKey) : '';
  if (suit && rank) return t('table.event.more.cardSuitRank', { suit, rank, n });
  if (suit) return t('table.event.more.cardSuit', { suit, n });
  if (rank) return t('table.event.more.cardRank', { rank, n });
  return t('table.event.more.card', { n });
}

/** 결과 하나를 더 보기의 말로 (story.md §0 의 표). 확률(chance)은 eventChoiceDetail 이 따로 편다 */
function outcomePhrase(o: PlainOutcome): string {
  switch (o.type) {
    case 'heal':
      return t('table.event.more.heal', { n: pct(o.pct) });
    case 'hurt':
      return t('table.event.more.hurt', { n: pct(o.pct) });
    case 'maxHp':
      return t('table.event.more.maxHp', { n: signed(o.add) });
    case 'coins':
      return t('table.event.more.coins', { n: signed(o.add) });
    case 'feathers':
      return t('table.event.more.feathers', { n: signed(o.add) });
    case 'card':
      return cardPhrase(o, 1);
    case 'loseCard':
      return t('table.event.more.loseCard');
    case 'skillUp':
      return t('table.event.more.skillUp', { n: 1 });
    case 'weaponUp':
      return t('table.event.more.weaponUp', { n: 1 });
    case 'mods':
      return noteFigure(tx(o.note));
    case 'lore':
      return t('table.event.more.lore');
    case 'fight': {
      const named = o.enemy !== undefined ? Enemies.find(o.enemy) : undefined;
      if (named) {
        const name = tx(named.name);
        return t(endsInBatchim(name) ? 'table.event.more.fightNamedC' : 'table.event.more.fightNamed', { name });
      }
      return t(o.elite ? 'table.event.more.fightElite' : 'table.event.more.fight');
    }
  }
}

/** 결과 여럿을 한 줄로 (없으면 "아무 일도 없다"). 같은 패를 거듭 주는 것은 장수로 모은다 */
function phrases(list: readonly EventOutcome[]): string {
  const said: string[] = [];
  const cards = new Map<string, { o: Extract<PlainOutcome, { type: 'card' }>; n: number; at: number }>();
  // 거듭 오르는 재주 · 연장은 한 마디로 모은다: 「재주 1단계 · 재주 1단계」 → 「재주 2단계」
  const ups = new Map<'skillUp' | 'weaponUp', { n: number; at: number }>();
  for (const o of list) {
    if (o.type === 'chance') continue;
    if (o.type === 'skillUp' || o.type === 'weaponUp') {
      const seen = ups.get(o.type);
      if (seen) seen.n++;
      else {
        ups.set(o.type, { n: 1, at: said.length });
        said.push('');
      }
      continue;
    }
    if (o.type === 'card') {
      const key = `${o.id ?? ''}|${o.rank ?? ''}|${o.suit ?? ''}`;
      const seen = cards.get(key);
      if (seen) seen.n++;
      else {
        cards.set(key, { o, n: 1, at: said.length });
        said.push('');
      }
      continue;
    }
    said.push(outcomePhrase(o));
  }
  for (const c of cards.values()) said[c.at] = cardPhrase(c.o, c.n);
  for (const [type, u] of ups) said[u.at] = t(type === 'skillUp' ? 'table.event.more.skillUp' : 'table.event.more.weaponUp', { n: u.n });
  return said.length > 0 ? said.join(` ${t('table.event.more.sep')} `) : t('table.event.more.nothing');
}

/**
 * 사건의 고를 말 하나의 "더 보기" (DESIGN 5장의 2단, story.md §0): outcome 을 화면이 줄로 푼다.
 * 확률 없는 결과는 한 줄에 모으고, 확률(chance)마다 「p%: 좋은 쪽」 「아니면: 나쁜 쪽」 두 줄.
 * 엽전 값(cost)은 말 옆에 이미 적혀 있어 여기에는 적지 않는다. 아무 일도 없는 말은 빈 목록.
 */
export function eventChoiceDetail(choice: Pick<EventChoice, 'outcome'>): string[] {
  const out: string[] = [];
  const plain = choice.outcome.filter((o) => o.type !== 'chance');
  if (plain.length > 0) out.push(phrases(plain));
  for (const o of choice.outcome) {
    if (o.type !== 'chance') continue;
    out.push(t('table.event.more.chance', { p: pct(o.p), what: phrases(o.win) }));
    out.push(t('table.event.more.otherwise', { what: phrases(o.lose) }));
  }
  return out.slice(0, EVENT_DETAIL_LINES);
}

/** 사건 뒤에 일어난 일 한 줄 */
export interface GainView {
  text: string;
  /** 좋은 일 · 궂은 일 · 그냥 적어 두는 일 */
  tone: 'good' | 'bad' | 'plain';
  card: CardDef | null;
  icon: IconSpec | null;
}

/** +3 · -3 · 0 */
export function signed(n: number): string {
  const r = Math.round(n);
  return r > 0 ? `+${r}` : r < 0 ? `-${Math.abs(r)}` : '0';
}

function upName(kind: 'skillUp' | 'weaponUp', id: string): { name: string; icon: IconSpec | null } {
  const def = kind === 'skillUp' ? Skills.find(id) : Weapons.find(id);
  return def ? { name: tx(def.name), icon: def.icon } : { name: t('table.unknown'), icon: null };
}

export function viewGain(g: RunGain): GainView {
  switch (g.type) {
    case 'heal':
      return { text: t('table.event.gain.heal', { n: Math.round(g.n) }), tone: 'good', card: null, icon: { motif: 'persimmon' } };
    case 'hurt':
      return { text: t('table.event.gain.hurt', { n: Math.round(Math.abs(g.n)) }), tone: 'bad', card: null, icon: null };
    case 'maxHp':
      return { text: t('table.event.gain.maxHp', { n: Math.round(g.n) }), tone: g.n >= 0 ? 'good' : 'bad', card: null, icon: { motif: 'peach' } };
    case 'coins':
      return { text: t('table.event.gain.coins', { n: signed(g.n) }), tone: g.n >= 0 ? 'good' : 'bad', card: null, icon: { motif: 'coin' } };
    case 'feathers':
      return { text: t('table.event.gain.feathers', { n: Math.round(g.n) }), tone: 'good', card: null, icon: { motif: 'feather' } };
    case 'card':
    case 'loseCard': {
      const def = Cards.find(g.id) ?? null;
      const name = def ? tx(def.name) : t('table.unknown');
      return { text: t(g.type === 'card' ? 'table.event.gain.card' : 'table.event.gain.loseCard', { name }), tone: g.type === 'card' ? 'good' : 'bad', card: def, icon: null };
    }
    case 'skillUp':
    case 'weaponUp': {
      const u = upName(g.type, g.id);
      return { text: t('table.event.gain.up', { name: u.name }), tone: 'good', card: null, icon: u.icon };
    }
    case 'lore': {
      const def = Lores.find(g.id);
      return { text: def ? tx(def.title) : t('table.event.gain.lore'), tone: 'plain', card: null, icon: { motif: 'scroll' } };
    }
    case 'mods':
      return { text: tx(g.note), tone: 'plain', card: null, icon: null };
    case 'fight':
      return { text: t(g.elite ? 'table.event.gain.elite' : 'table.event.gain.fight'), tone: 'bad', card: null, icon: null };
  }
}

/**
 * 고른 뒤 적을 일: 아무것도 바뀌지 않은 숫자(체력이 가득할 때 되찾은 「체력 +0」 따위)는 적지 않는다.
 * 싸움 · 패 · 보정처럼 숫자가 아닌 일은 그대로 둔다.
 */
export function shownGains(gains: readonly RunGain[] | undefined): RunGain[] {
  return (gains ?? []).filter((g) => {
    switch (g.type) {
      case 'heal':
      case 'hurt':
      case 'maxHp':
      case 'coins':
      case 'feathers':
        return Math.round(g.n) !== 0;
      default:
        return true;
    }
  });
}

/** 사건을 마친 뒤 싸움이 벌어지는가 (넘어가는 단추의 말이 달라진다) */
export function leadsToFight(gains: readonly RunGain[] | undefined): boolean {
  return (gains ?? []).some((g) => g.type === 'fight');
}

// ── 보상 ────────────────────────────────────────────────────────────────────

/** 보상 판의 옆줄: 어디서 받은 것인가 */
export function rewardLine(from: NodeKind): string {
  switch (from) {
    case 'fight':
      return t('table.reward.fight');
    case 'hunt':
      return t('table.reward.hunt');
    case 'boss':
      return t('table.reward.boss');
    case 'chest':
      return t('table.reward.chest');
    default:
      return t('table.reward.other');
  }
}

// ── 쉼터 ────────────────────────────────────────────────────────────────────

type RestOffer = Extract<Offer, { kind: 'rest' }>;

/** 쉼터의 두 갈래를 고르기 판의 꼴로 */
export function restViews(o: RestOffer, hp: number, maxHp: number): { heal: OptionView; train: OptionView } {
  const blank = { kind: 'heal' as const, card: null, detail: [], mark: null, pips: null, band: null, suitMark: null, bright: false, banishable: false };
  const full = hp >= maxHp;
  const heal: OptionView = {
    ...blank,
    key: 'rest:heal',
    icon: { motif: 'persimmon' },
    name: t('table.rest.heal'),
    line: o.canHeal ? ((o.heal ?? 0) > 0 ? t('table.rest.healBy', { n: Math.round(o.heal!) }) : t('table.rest.healLine')) : full ? t('table.rest.full') : t('table.rest.barred'),
  };
  const up = o.train ? viewOption(o.train) : null;
  const train: OptionView = {
    ...blank,
    kind: 'weaponUp',
    key: 'rest:train',
    icon: up?.icon ?? { motif: 'crossedtools' },
    name: t('table.rest.train'),
    line: o.canTrain && up && o.train ? t('table.rest.trainLine', { name: up.name, n: o.train.level }) : t('table.rest.none'),
    detail: o.canTrain && up ? [up.line] : [],
    pips: up?.pips ?? null,
    band: up?.band ?? null,
    suitMark: up?.suitMark ?? null,
  };
  return { heal, train };
}

// ── 키 ──────────────────────────────────────────────────────────────────────

/** 1..9 (숫자 줄과 숫자판) → 0..8. 아니면 -1 */
export function digitIndex(code: string): number {
  const m = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  return m ? Number(m[1]) - 1 : -1;
}
