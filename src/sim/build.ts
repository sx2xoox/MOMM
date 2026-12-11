/**
 * 밤손님의 구성(연장·재주·패·족보)을 바꾸는 연산과 훅 돌리기.
 *
 * 훅을 가진 출처(패 하나, 족보 하나, 밤손님의 타고난 재주)마다 PlayerCtx 하나와 mem 하나가 있다.
 * mem 은 길목이 바뀔 때 비워지고, ctx.counter() 값은 판이 끝날 때까지 밤손님에게 남는다.
 *
 * 훅의 두 가지 약속:
 *  - 훅은 그 밤손님을 움직이는 기기에서만 돈다(남의 밤손님의 복제본에서는 돌지 않는다).
 *  - 훅은 제가 일으킨 일로 저 자신을 다시 부르지 않는다. "맞히면 둘레를 친다"가 그 피해로 또 불리면
 *    닭 수의 거듭제곱으로 불어나기 때문이다. 다른 출처의 훅은 불릴 수 있다(연쇄는 출처 수만큼만 깊어진다).
 */
import { Cards, Characters, DEFAULT_MAX_STACKS, Sets, Skills, Weapons } from './registry';
import type {
  CardDef,
  CardStack,
  HitSpec,
  HurtKind,
  Player,
  PlayerCtx,
  PlayerHooks,
  ShootSpec,
  SkillDef,
  SkillInstance,
  WeaponDef,
  Enemy,
} from './types';
import { MAX_HOOK_DEPTH } from './internal';
import type { SimPlayer } from './internal';
import { PlayerCtxImpl } from './ctx';
import type { World } from './world';

export type HookName = keyof PlayerHooks;

const HOOK_NAMES: HookName[] = [
  'onAcquire',
  'onNodeEnter',
  'onNodeClear',
  'onTick',
  'onFire',
  'onHit',
  'onCrit',
  'onKill',
  'onUsurp',
  'onCrowCut',
  'onDash',
  'onDashEnd',
  'onHurt',
  'onHeal',
  'onLevelUp',
  'onPickup',
  'onSkill',
  'onActive',
  'modifyHit',
  'modifyShot',
  'modifyHurt',
];

export const MAX_LEVEL = 5;
export const BASE_SKILL_SLOTS = 4;

export interface HookSource {
  kind: 'card' | 'set' | 'char' | 'weapon' | 'skill';
  id: string;
  hooks: PlayerHooks;
  ctx: PlayerCtxImpl;
  /** 지금 돌고 있는 훅들 (HOOK_BIT 의 합). 같은 훅이 저를 다시 부르는 것을 막는다 */
  busy: number;
  /** modify* 훅을 남들 뒤에 돌린다 (CardDef.modifyLast) */
  last?: boolean;
}

const HOOK_BIT = {} as Record<HookName, number>;
for (let i = 0; i < HOOK_NAMES.length; i++) HOOK_BIT[HOOK_NAMES[i]] = 1 << i;

export interface PlayerBuild {
  world: World;
  /** 타고난 재주 → 패(얻은 순서) → 족보. 훅은 타고난 재주 → 연장 → 재주 → 패 → 족보 순으로 돈다 */
  sources: HookSource[];
  lists: Record<HookName, HookSource[]>;
  weaponDef: WeaponDef;
  weaponCtx: PlayerCtxImpl;
  /** 연장이 건 훅 (WeaponDef.hooks). 없으면 null */
  weaponSrc: HookSource | null;
  skillDefs: SkillDef[];
  skillCtx: PlayerCtxImpl[];
  /** 재주가 건 훅 (SkillDef.hooks). skills 와 같은 차례, 없으면 null */
  skillSrc: Array<HookSource | null>;
  /** 고유 재주 */
  activeCtx: PlayerCtxImpl;
  /** 이번 판에 한 번이라도 선 족보 */
  setsSeen: Record<string, true>;
}

function emptyLists(): Record<HookName, HookSource[]> {
  const lists = {} as Record<HookName, HookSource[]>;
  for (const n of HOOK_NAMES) lists[n] = [];
  return lists;
}

const MODIFY_HOOKS: readonly HookName[] = ['modifyHit', 'modifyShot', 'modifyHurt'];

function rebuildLists(b: PlayerBuild): void {
  const lists = emptyLists();
  const order: HookSource[] = [];
  let at = 0;
  // 타고난 재주가 맨 앞, 그 뒤에 연장과 재주, 그리고 패와 족보
  while (at < b.sources.length && b.sources[at].kind === 'char') order.push(b.sources[at++]);
  if (b.weaponSrc !== null) order.push(b.weaponSrc);
  for (const s of b.skillSrc) if (s !== null) order.push(s);
  for (; at < b.sources.length; at++) order.push(b.sources[at]);
  for (const s of order) {
    for (const n of HOOK_NAMES) if (s.hooks[n] !== undefined) lists[n].push(s);
  }
  // 남이 고친 값을 읽어야 하는 출처는 고쳐 쓰는 훅에서만 맨 뒤로 보낸다 (서로의 차례는 그대로)
  for (const n of MODIFY_HOOKS) {
    const l = lists[n];
    if (l.some((s) => s.last === true)) lists[n] = [...l.filter((s) => s.last !== true), ...l.filter((s) => s.last === true)];
  }
  b.lists = lists;
}

function weaponSource(b: PlayerBuild): HookSource | null {
  const def = b.weaponDef;
  return def.hooks ? { kind: 'weapon', id: def.id, hooks: def.hooks, ctx: b.weaponCtx, busy: 0 } : null;
}

const sim = (p: Player): SimPlayer => p as SimPlayer;

/** 밤손님을 처음 만들 때: 캐릭터의 기본 스탯·타고난 재주·시작 연장·재주·패를 갖춘다 */
export function initBuild(w: World, p: SimPlayer, weaponId: string | undefined): void {
  const ch = Characters.get(p.charId);
  if (ch.base) {
    for (const k of Object.keys(ch.base) as Array<keyof typeof ch.base>) p.stats.setBase(k, ch.base[k]!);
  }
  if (ch.passive.mods && ch.passive.mods.length > 0) p.stats.setMods('char', ch.passive.mods);
  if (p.metaMods.length > 0) p.stats.setMods('meta', p.metaMods);

  const wdef = Weapons.get(weaponId ?? ch.weapon);
  p.weapon = { defId: wdef.id, level: 1, awakened: false, cd: 0, charge: 0, shots: 0 };
  const b: PlayerBuild = {
    world: w,
    sources: [],
    lists: emptyLists(),
    weaponDef: wdef,
    weaponCtx: new PlayerCtxImpl(w, p, { kind: 'weapon', id: wdef.id }, p.weapon),
    weaponSrc: null,
    skillDefs: [],
    skillCtx: [],
    skillSrc: [],
    activeCtx: new PlayerCtxImpl(w, p, { kind: 'char', id: ch.id }, null),
    setsSeen: {},
  };
  p.build = b;
  p.activeCd = 0;
  p.activeMaxCd = ch.active.cooldown;
  if (ch.passive.hooks) {
    b.sources.push({
      kind: 'char',
      id: ch.id,
      hooks: ch.passive.hooks,
      ctx: new PlayerCtxImpl(w, p, { kind: 'char', id: ch.id }, null),
      busy: 0,
    });
  }
  b.weaponSrc = weaponSource(b);
  rebuildLists(b);
  if (b.weaponSrc !== null) acquire(w, p, b.weaponSrc);
  if (ch.startSkill) giveSkill(p, ch.startSkill);
  if (ch.startCards) for (const id of ch.startCards) giveCard(p, id);
}

/**
 * 훅을 돌린다. 이 기기의 밤손님에게만 돌고, 이미 돌고 있는 훅은 건너뛴다(머리말의 두 약속).
 * 훅 안에서 난 피해는 기본적으로 onHit/onCrit 을 다시 부르지 않는다(ctx 가 처리).
 */
export function dispatch(w: World, p: SimPlayer, name: HookName, a?: unknown, b?: unknown): void {
  const list = p.build.lists[name];
  if (list.length === 0 || !p.local || w.hookDepth >= MAX_HOOK_DEPTH) return;
  const bit = HOOK_BIT[name];
  w.hookDepth++;
  try {
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if ((s.busy & bit) !== 0) continue;
      s.busy |= bit;
      try {
        (s.hooks[name] as (ctx: PlayerCtx, a?: unknown, b?: unknown) => void)(s.ctx, a, b);
      } finally {
        s.busy &= ~bit;
      }
    }
  } finally {
    w.hookDepth--;
  }
}

/** 출처 하나의 onAcquire (패를 얻거나 겹쳤을 때, 족보가 섰을 때). 이 기기의 밤손님에게만 */
function acquire(w: World, p: SimPlayer, src: HookSource): void {
  const fn = src.hooks.onAcquire;
  if (fn === undefined || !p.local) return;
  w.hookDepth++;
  try {
    fn(src.ctx);
  } finally {
    w.hookDepth--;
  }
}

const BIT_MODIFY_HIT = HOOK_BIT.modifyHit;
const BIT_MODIFY_SHOT = HOOK_BIT.modifyShot;
const BIT_MODIFY_HURT = HOOK_BIT.modifyHurt;

export function runModifyHit(w: World, p: SimPlayer, spec: HitSpec, target: Enemy): void {
  const list = p.build.lists.modifyHit;
  if (list.length === 0 || !p.local || w.hookDepth >= MAX_HOOK_DEPTH) return;
  w.hookDepth++;
  try {
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if ((s.busy & BIT_MODIFY_HIT) !== 0) continue;
      s.busy |= BIT_MODIFY_HIT;
      try {
        s.hooks.modifyHit!(s.ctx, spec, target);
      } finally {
        s.busy &= ~BIT_MODIFY_HIT;
      }
    }
  } finally {
    w.hookDepth--;
  }
}

export function runModifyShot(w: World, p: SimPlayer, spec: ShootSpec): void {
  const list = p.build.lists.modifyShot;
  if (list.length === 0 || !p.local || w.hookDepth >= MAX_HOOK_DEPTH) return;
  w.hookDepth++;
  try {
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if ((s.busy & BIT_MODIFY_SHOT) !== 0) continue;
      s.busy |= BIT_MODIFY_SHOT;
      try {
        s.hooks.modifyShot!(s.ctx, spec);
      } finally {
        s.busy &= ~BIT_MODIFY_SHOT;
      }
    }
  } finally {
    w.hookDepth--;
  }
}

export function runModifyHurt(w: World, p: SimPlayer, damage: number, attackerId: number, kind: HurtKind, through = false): number {
  const list = p.build.lists.modifyHurt;
  if (list.length === 0 || !p.local || w.hookDepth >= MAX_HOOK_DEPTH) return damage;
  w.hookDepth++;
  try {
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if ((s.busy & BIT_MODIFY_HURT) !== 0) continue;
      s.busy |= BIT_MODIFY_HURT;
      try {
        const out = s.hooks.modifyHurt!(s.ctx, damage, attackerId, kind, through);
        // 값을 돌려주지 않은 훅(실수)이 피해를 NaN 으로 만들지 않게 한다
        if (typeof out === 'number' && out === out) damage = out;
      } finally {
        s.busy &= ~BIT_MODIFY_HURT;
      }
    }
  } finally {
    w.hookDepth--;
  }
  return damage;
}

// ── 콘텐츠가 스스로 건 보정 ─────────────────────────────────────────────────

/** 잠깐 드는 보정(ctx.buff)의 출처 이름에 붙는 표시: '<kind>:<id>#~<key>' */
export const BUFF_MARK = '#~';

/** owner('card:<id>' 같은 것)가 스스로 건 보정을 전부 걷는다 — 판 내내 남는 것(setMods)과 잠깐 드는 것(buff) 모두 */
export function dropOwnedMods(p: SimPlayer, owner: string): void {
  const prefix = `${owner}#`;
  for (const id of p.stats.sourceIds()) if (id.startsWith(prefix)) p.stats.clearMods(id);
  const buffs = p.buffs;
  for (let i = buffs.length - 1; i >= 0; i--) if (buffs[i].id.startsWith(prefix)) buffs.splice(i, 1);
  // 그 출처가 띄운 머리 위 눈금(ctx.gauge)도 함께 내린다
  for (const key of Object.keys(p.gauges)) if (key.startsWith(prefix)) delete p.gauges[key];
}

/** 이 출처(`card:<id>` 꼴)를 지금 쥐고 있는가. 모르는 종류는 쥔 것으로 친다 */
function holdsOwner(p: SimPlayer, owner: string): boolean {
  const cut = owner.indexOf(':');
  if (cut < 0) return true;
  const kind = owner.slice(0, cut);
  const id = owner.slice(cut + 1);
  if (kind === 'card') return p.cards.some((c) => c.defId === id);
  if (kind === 'skill') return p.skills.some((s) => s.defId === id);
  if (kind === 'weapon') return p.weapon.defId === id;
  if (kind === 'set') return p.sets.indexOf(id) >= 0;
  return true;
}

/** 잠깐 드는 보정을 전부 푼다 (길목이 바뀔 때 — 시간도 0 부터 다시 센다) */
export function clearBuffs(p: SimPlayer): void {
  const buffs = p.buffs;
  for (let i = 0; i < buffs.length; i++) p.stats.clearMods(buffs[i].id);
  buffs.length = 0;
}

/** 시간이 다한 보정을 푼다 (매 틱) */
export function tickBuffs(w: World, p: SimPlayer): void {
  const buffs = p.buffs;
  if (buffs.length === 0) return;
  const now = w.time;
  for (let i = buffs.length - 1; i >= 0; i--) {
    if (now < buffs[i].until) continue;
    p.stats.clearMods(buffs[i].id);
    buffs.splice(i, 1);
  }
}

/** 길목에 들어설 때: 출처마다 mem 을 비우고 onNodeEnter·재주의 onEnter 를 부른다 */
export function enterNode(w: World, p: SimPlayer): void {
  const b = p.build;
  b.weaponCtx.reset();
  b.activeCtx.reset();
  for (const c of b.skillCtx) c.reset();
  for (const s of b.sources) s.ctx.reset();
  dispatch(w, p, 'onNodeEnter');
  for (let i = 0; i < b.skillDefs.length; i++) {
    const fn = b.skillDefs[i].onEnter;
    if (fn) fn(b.skillCtx[i]);
  }
}

// ── 패 ──────────────────────────────────────────────────────────────────────

export const maxStacksOf = (def: CardDef): number => def.maxStacks ?? DEFAULT_MAX_STACKS[def.rank];

export function cardStacks(player: Player, id: string): number {
  for (const c of player.cards) if (c.defId === id) return c.stacks;
  return 0;
}

/** 가진 패의 장수 (겹친 것을 다 센다) */
export function cardCount(player: Player): number {
  let n = 0;
  for (const c of player.cards) n += c.stacks;
  return n;
}

function syncCardMods(p: SimPlayer, def: CardDef, stacks: number): void {
  if (def.mods) p.stats.setMods(`card:${def.id}`, stacks > 0 ? def.mods(stacks) : []);
}

/**
 * 패 한 장을 준다. 이미 가진 패면 겹친다. 더 겹칠 수 없으면 false.
 * 처음 얻었을 때와 겹칠 때 모두 onAcquire 가 불린다(ctx.level = 지금 장수).
 */
export function giveCard(player: Player, id: string): boolean {
  const p = sim(player);
  const def = Cards.get(id);
  const b = p.build;
  let stack: CardStack | undefined;
  for (const c of p.cards) if (c.defId === id) stack = c;
  if (stack) {
    if (stack.stacks >= maxStacksOf(def)) return false;
    stack.stacks++;
  } else {
    stack = { defId: id, stacks: 1 };
    p.cards.push(stack);
    if (def.hooks) {
      // 족보보다 앞, 다른 패보다 뒤
      let at = b.sources.length;
      while (at > 0 && b.sources[at - 1].kind === 'set') at--;
      b.sources.splice(at, 0, {
        kind: 'card',
        id,
        hooks: def.hooks,
        ctx: new PlayerCtxImpl(b.world, p, { kind: 'card', id }, stack),
        busy: 0,
        last: def.modifyLast === true,
      });
      rebuildLists(b);
    }
  }
  syncCardMods(p, def, stack.stacks);
  if (def.hooks?.onAcquire) {
    const src = b.sources.find((s) => s.kind === 'card' && s.id === id);
    if (src) acquire(b.world, p, src);
  }
  recomputeSets(p);
  return true;
}

/**
 * 패 한 장을 뺀다(all 이면 겹친 것 전부). 없으면 false.
 * 마지막 한 장까지 빠지면 그 패가 스스로 건 보정(ctx.setMods · ctx.buff)도 함께 걷힌다.
 */
export function removeCard(player: Player, id: string, all = false): boolean {
  return takeCard(sim(player), id, all, true);
}

/** purge = false 는 구성을 되살리는 중(restoreBuild): 곧 같은 패를 다시 쥐므로 그 패가 건 보정은 그대로 둔다 */
function takeCard(p: SimPlayer, id: string, all: boolean, purge: boolean): boolean {
  const i = p.cards.findIndex((c) => c.defId === id);
  if (i < 0) return false;
  const def = Cards.get(id);
  const stack = p.cards[i];
  stack.stacks = all ? 0 : stack.stacks - 1;
  if (stack.stacks <= 0) {
    p.cards.splice(i, 1);
    const b = p.build;
    const k = b.sources.findIndex((s) => s.kind === 'card' && s.id === id);
    if (k >= 0) {
      b.sources.splice(k, 1);
      rebuildLists(b);
    }
    if (purge) dropOwnedMods(p, `card:${id}`);
  }
  syncCardMods(p, def, stack.stacks);
  recomputeSets(p);
  return true;
}

// ── 족보 ────────────────────────────────────────────────────────────────────

/** 이어하기로 구성을 되살리는 중: 족보가 다시 서도 onAcquire 와 통계는 건너뛴다 (이미 한 번 치른 일이다) */
let restoring = false;

/**
 * 족보를 다시 센다. 조건을 채운 족보는 서고, 깨진 족보는 내려간다.
 * "같은 기운 n 장"은 겹친 장수까지 센다. 판에서 처음 선 족보는 통계 set:<id> 를 올린다.
 */
export function recomputeSets(player: Player): void {
  const p = sim(player);
  const b = p.build;
  const suitCount: Record<string, number> = {};
  for (const c of p.cards) {
    const def = Cards.find(c.defId);
    if (def) suitCount[def.suit] = (suitCount[def.suit] ?? 0) + c.stacks;
  }
  let changed = false;
  for (const def of Sets.all()) {
    const need = def.need;
    const ok =
      'suit' in need
        ? (suitCount[need.suit] ?? 0) >= need.count
        : need.cards.every((id) => p.cards.some((c) => c.defId === id));
    const has = p.sets.indexOf(def.id);
    if (ok && has < 0) {
      p.sets.push(def.id);
      if (def.mods && def.mods.length > 0) p.stats.setMods(`set:${def.id}`, def.mods);
      if (def.hooks) {
        const src: HookSource = {
          kind: 'set',
          id: def.id,
          hooks: def.hooks,
          ctx: new PlayerCtxImpl(b.world, p, { kind: 'set', id: def.id }, null),
          busy: 0,
          last: def.modifyLast === true,
        };
        b.sources.push(src);
        changed = true;
        if (!restoring) acquire(b.world, p, src);
      }
      if (!b.setsSeen[def.id]) {
        b.setsSeen[def.id] = true;
        if (!restoring) b.world.hooks.counter(`set:${def.id}`, 1);
      }
    } else if (!ok && has >= 0) {
      p.sets.splice(has, 1);
      p.stats.clearMods(`set:${def.id}`);
      if (!restoring) dropOwnedMods(p, `set:${def.id}`);
      const k = b.sources.findIndex((s) => s.kind === 'set' && s.id === def.id);
      if (k >= 0) {
        b.sources.splice(k, 1);
        changed = true;
      }
    }
  }
  if (changed) rebuildLists(b);
}

// ── 재주 ────────────────────────────────────────────────────────────────────

/** 재주 칸 수 = 4 + skillSlots 스탯 */
export const skillSlots = (player: Player): number => BASE_SKILL_SLOTS + Math.round(player.stats.get('skillSlots'));

export function findSkill(player: Player, id: string): SkillInstance | undefined {
  return player.skills.find((s) => s.defId === id);
}

/** 새 재주를 준다. 이미 있거나 칸이 없으면 false */
export function giveSkill(player: Player, id: string): boolean {
  return addSkill(sim(player), id, false);
}

/**
 * force = 칸 수를 따지지 않는다 (이어하기: 칸을 늘려 주던 족보가 깨진 뒤에도 쥐고 있던 재주는 판이 끝날 때까지 남는다).
 * at = 들어설 칸 (바꿔 들기: 내려놓은 재주의 칸). 없으면 맨 뒤
 */
function addSkill(p: SimPlayer, id: string, force: boolean, at = p.skills.length, level = 1): boolean {
  if (findSkill(p, id) || (!force && p.skills.length >= skillSlots(p))) return false;
  const def = Skills.get(id);
  const b = p.build;
  const haste = 1 + p.stats.get('skillHaste');
  const inst: SkillInstance = { defId: id, level, awakened: false, cd: def.cooldown / haste, maxCd: def.cooldown / haste };
  // 얻자마자 한 번 나가게 짧게 잡는다
  if (def.cooldown > 0) inst.cd = Math.min(inst.cd, 0.8);
  const i = Math.max(0, Math.min(at, p.skills.length));
  p.skills.splice(i, 0, inst);
  const ctx = new PlayerCtxImpl(b.world, p, { kind: 'skill', id }, inst);
  b.skillDefs.splice(i, 0, def);
  b.skillCtx.splice(i, 0, ctx);
  const src: HookSource | null = def.hooks ? { kind: 'skill', id, hooks: def.hooks, ctx, busy: 0 } : null;
  b.skillSrc.splice(i, 0, src);
  if (src !== null) {
    rebuildLists(b);
    if (!restoring) acquire(b.world, p, src);
  }
  if (def.onEnter && b.world.inCombat && p.local) def.onEnter(ctx);
  return true;
}

/** 재주를 한 단계 올린다(최대 5). 못 올리면 false */
export function upgradeSkill(player: Player, id: string): boolean {
  const s = findSkill(player, id);
  if (!s || s.level >= MAX_LEVEL) return false;
  s.level++;
  return true;
}

/** 재주를 내려놓는다. 그 재주가 스스로 건 보정과 불러 둔 아군도 함께 걷힌다 */
export function removeSkill(player: Player, id: string): boolean {
  return takeSkill(sim(player), id, true);
}

/**
 * 재주를 바꿔 든다: from 의 칸에 to 가 들어선다. 단계는 그대로 가져가고(keepLevel = false 면 1), 각성은 풀린다.
 * from 을 쥐지 않았거나, to 를 이미 쥐었거나, to 가 없는 재주면 false (아무것도 바뀌지 않는다)
 */
export function swapSkill(player: Player, from: string, to: string, keepLevel = true): boolean {
  const p = sim(player);
  const at = p.skills.findIndex((s) => s.defId === from);
  if (at < 0 || from === to || findSkill(p, to) || !Skills.has(to)) return false;
  const level = keepLevel ? p.skills[at].level : 1;
  takeSkill(p, from, true);
  return addSkill(p, to, true, at, level);
}

function takeSkill(p: SimPlayer, id: string, purge: boolean): boolean {
  const i = p.skills.findIndex((s) => s.defId === id);
  if (i < 0) return false;
  p.skills.splice(i, 1);
  p.build.skillDefs.splice(i, 1);
  p.build.skillCtx.splice(i, 1);
  const had = p.build.skillSrc.splice(i, 1)[0];
  if (had !== null && had !== undefined) rebuildLists(p.build);
  if (purge) {
    dropOwnedMods(p, `skill:${id}`);
    dismissAllies(p, id);
  }
  return true;
}

/** 그 재주가 불러 둔 아군을 물린다 (수명이 끝없는 굴렁쇠·춤꾼·연도 재주와 함께 떠난다) */
function dismissAllies(p: SimPlayer, id: string): void {
  const w = p.build.world;
  for (const a of w.allies) {
    // 복제본(다른 기기가 부른 것)은 손이 없다: 부른 기기가 물린다
    if (a.dead || !a.auth || a.ownerId !== p.slot || a.ctx.source.kind !== 'skill' || a.ctx.source.id !== id) continue;
    a.dead = true;
    w.emit('spawnPoof', a.x, a.y, undefined, a.radius / 14, undefined, a.id);
  }
}

// ── 연장 ────────────────────────────────────────────────────────────────────

export function upgradeWeapon(player: Player): boolean {
  if (player.weapon.level >= MAX_LEVEL) return false;
  player.weapon.level++;
  return true;
}

/**
 * 연장을 바꿔 든다. 단계는 그대로 가져가고(keepLevel = false 면 1), 각성은 풀린다.
 */
export function swapWeapon(player: Player, id: string, keepLevel = true): void {
  const p = sim(player);
  if (p.weapon.defId !== id) dropOwnedMods(p, `weapon:${p.weapon.defId}`);
  holdWeapon(p, id, keepLevel);
  const src = p.build.weaponSrc;
  if (src !== null) acquire(p.build.world, p, src);
}

function holdWeapon(p: SimPlayer, id: string, keepLevel: boolean): void {
  const def = Weapons.get(id);
  const level = keepLevel ? p.weapon.level : 1;
  p.weapon = { defId: id, level, awakened: false, cd: 0.2, charge: 0, shots: 0 };
  p.build.weaponDef = def;
  p.build.weaponCtx = new PlayerCtxImpl(p.build.world, p, { kind: 'weapon', id }, p.weapon);
  p.build.weaponSrc = weaponSource(p.build);
  rebuildLists(p.build);
}

/**
 * 각성할 수 있는가: 5단계이고, 아직 각성하지 않았고, 정의에 awaken 이 있으며 requires 패를 가졌다.
 * what = 'weapon' 또는 재주 id.
 */
export function canAwaken(player: Player, what: 'weapon' | string): boolean {
  if (what === 'weapon') {
    const def = Weapons.find(player.weapon.defId);
    const w = player.weapon;
    return !!def?.awaken && !w.awakened && w.level >= MAX_LEVEL && cardStacks(player, def.awaken.requires) > 0;
  }
  const s = findSkill(player, what);
  const def = Skills.find(what);
  return !!s && !!def?.awaken && !s.awakened && s.level >= MAX_LEVEL && cardStacks(player, def.awaken.requires) > 0;
}

export function awakenWeapon(player: Player): boolean {
  if (!canAwaken(player, 'weapon')) return false;
  player.weapon.awakened = true;
  return true;
}

export function awakenSkill(player: Player, id: string): boolean {
  if (!canAwaken(player, id)) return false;
  findSkill(player, id)!.awakened = true;
  return true;
}

/** 이어하기용: 저장해 둔 구성을 그대로 다시 세운다 (onAcquire 는 부르지 않는다) */
export function restoreBuild(
  player: Player,
  saved: { weapon: { defId: string; level: number; awakened: boolean }; skills: Array<{ defId: string; level: number; awakened: boolean }>; cards: CardStack[] },
): void {
  const p = sim(player);
  const b = p.build;
  // 되살리는 동안에는 족보가 내려갔다 다시 서도 onAcquire·통계·"스스로 건 보정 걷기"를 하지 않는다
  restoring = true;
  try {
    // 비우기
    for (const c of p.cards.slice()) takeCard(p, c.defId, true, false);
    for (const s of p.skills.slice()) takeSkill(p, s.defId, false);
    holdWeapon(p, saved.weapon.defId, false);
    p.weapon.level = saved.weapon.level;
    p.weapon.awakened = saved.weapon.awakened;
    p.weapon.cd = 0;
    for (const c of saved.cards) {
      const def = Cards.find(c.defId);
      if (!def) continue;
      const stack: CardStack = { defId: c.defId, stacks: Math.min(c.stacks, maxStacksOf(def)) };
      p.cards.push(stack);
      if (def.hooks) {
        b.sources.push({
          kind: 'card',
          id: c.defId,
          hooks: def.hooks,
          ctx: new PlayerCtxImpl(b.world, p, { kind: 'card', id: c.defId }, stack),
          busy: 0,
          last: def.modifyLast === true,
        });
      }
      syncCardMods(p, def, stack.stacks);
    }
    // 패가 족보보다 앞에 오게 다시 줄 세운다
    b.sources.sort((x, y) => rank(x) - rank(y));
    rebuildLists(b);
    recomputeSets(p);
    // 재주는 칸 수를 따지지 않고 되살린다: 칸을 늘려 주던 족보가 깨졌어도 쥐고 있던 재주는 판 끝까지 남는다
    for (const s of saved.skills) {
      if (Skills.has(s.defId) && addSkill(p, s.defId, true)) {
        const inst = findSkill(p, s.defId)!;
        inst.level = s.level;
        inst.awakened = s.awakened;
      }
    }
    // 이제 쥐지 않은 출처의 눈금은 내린다 (쥔 것의 눈금은 그대로 — 저장에서 되살린 값이 있으면 그것을 쓴다)
    for (const key of Object.keys(p.gauges)) {
      if (!holdsOwner(p, key.slice(0, Math.max(0, key.indexOf('#'))))) delete p.gauges[key];
    }
  } finally {
    restoring = false;
  }
}

const rank = (s: HookSource): number => (s.kind === 'char' ? 0 : s.kind === 'card' ? 1 : 2);
