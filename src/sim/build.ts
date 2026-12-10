/**
 * 밤손님의 구성(연장·재주·패·족보)을 바꾸는 연산과 훅 돌리기.
 *
 * 훅을 가진 출처(패 하나, 족보 하나, 밤손님의 타고난 재주)마다 PlayerCtx 하나와 mem 하나가 있다.
 * mem 은 길목이 바뀔 때 비워지고, ctx.counter() 값은 판이 끝날 때까지 밤손님에게 남는다.
 */
import { Cards, Characters, DEFAULT_MAX_STACKS, Sets, Skills, Weapons } from './registry';
import type {
  CardDef,
  CardStack,
  HitSpec,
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
  kind: 'card' | 'set' | 'char';
  id: string;
  hooks: PlayerHooks;
  ctx: PlayerCtxImpl;
}

export interface PlayerBuild {
  world: World;
  /** 타고난 재주 → 패(얻은 순서) → 족보 순으로 돈다 */
  sources: HookSource[];
  lists: Record<HookName, HookSource[]>;
  weaponDef: WeaponDef;
  weaponCtx: PlayerCtxImpl;
  skillDefs: SkillDef[];
  skillCtx: PlayerCtxImpl[];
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

function rebuildLists(b: PlayerBuild): void {
  const lists = emptyLists();
  for (const s of b.sources) {
    for (const n of HOOK_NAMES) if (s.hooks[n] !== undefined) lists[n].push(s);
  }
  b.lists = lists;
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
    skillDefs: [],
    skillCtx: [],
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
    });
    rebuildLists(b);
  }
  if (ch.startSkill) giveSkill(p, ch.startSkill);
  if (ch.startCards) for (const id of ch.startCards) giveCard(p, id);
}

/** 훅을 돌린다. 훅 안에서 난 피해는 기본적으로 다른 훅을 다시 부르지 않는다(ctx 가 처리) */
export function dispatch(w: World, p: SimPlayer, name: HookName, a?: unknown, b?: unknown): void {
  const list = p.build.lists[name];
  if (list.length === 0 || w.hookDepth >= MAX_HOOK_DEPTH) return;
  w.hookDepth++;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    (s.hooks[name] as (ctx: PlayerCtx, a?: unknown, b?: unknown) => void)(s.ctx, a, b);
  }
  w.hookDepth--;
}

export function runModifyHit(w: World, p: SimPlayer, spec: HitSpec, target: Enemy): void {
  const list = p.build.lists.modifyHit;
  if (w.hookDepth >= MAX_HOOK_DEPTH) return;
  w.hookDepth++;
  for (let i = 0; i < list.length; i++) list[i].hooks.modifyHit!(list[i].ctx, spec, target);
  w.hookDepth--;
}

export function runModifyShot(w: World, p: SimPlayer, spec: ShootSpec): void {
  const list = p.build.lists.modifyShot;
  if (list.length === 0 || w.hookDepth >= MAX_HOOK_DEPTH) return;
  w.hookDepth++;
  for (let i = 0; i < list.length; i++) list[i].hooks.modifyShot!(list[i].ctx, spec);
  w.hookDepth--;
}

export function runModifyHurt(w: World, p: SimPlayer, damage: number, attackerId: number): number {
  const list = p.build.lists.modifyHurt;
  if (w.hookDepth >= MAX_HOOK_DEPTH) return damage;
  w.hookDepth++;
  for (let i = 0; i < list.length; i++) damage = list[i].hooks.modifyHurt!(list[i].ctx, damage, attackerId);
  w.hookDepth--;
  return damage;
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
      });
      rebuildLists(b);
    }
  }
  syncCardMods(p, def, stack.stacks);
  if (def.hooks?.onAcquire) {
    const src = b.sources.find((s) => s.kind === 'card' && s.id === id);
    if (src) {
      b.world.hookDepth++;
      def.hooks.onAcquire(src.ctx);
      b.world.hookDepth--;
    }
  }
  recomputeSets(p);
  return true;
}

/** 패 한 장을 뺀다(all 이면 겹친 것 전부). 없으면 false */
export function removeCard(player: Player, id: string, all = false): boolean {
  const p = sim(player);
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
        };
        b.sources.push(src);
        changed = true;
        if (def.hooks.onAcquire && !restoring) {
          b.world.hookDepth++;
          def.hooks.onAcquire(src.ctx);
          b.world.hookDepth--;
        }
      }
      if (!b.setsSeen[def.id]) {
        b.setsSeen[def.id] = true;
        if (!restoring) b.world.hooks.counter(`set:${def.id}`, 1);
      }
    } else if (!ok && has >= 0) {
      p.sets.splice(has, 1);
      p.stats.clearMods(`set:${def.id}`);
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
  const p = sim(player);
  if (findSkill(p, id) || p.skills.length >= skillSlots(p)) return false;
  const def = Skills.get(id);
  const b = p.build;
  const haste = 1 + p.stats.get('skillHaste');
  const inst: SkillInstance = { defId: id, level: 1, awakened: false, cd: def.cooldown / haste, maxCd: def.cooldown / haste };
  // 얻자마자 한 번 나가게 짧게 잡는다
  if (def.cooldown > 0) inst.cd = Math.min(inst.cd, 0.8);
  p.skills.push(inst);
  const ctx = new PlayerCtxImpl(b.world, p, { kind: 'skill', id }, inst);
  b.skillDefs.push(def);
  b.skillCtx.push(ctx);
  if (def.onEnter && b.world.inCombat) def.onEnter(ctx);
  return true;
}

/** 재주를 한 단계 올린다(최대 5). 못 올리면 false */
export function upgradeSkill(player: Player, id: string): boolean {
  const s = findSkill(player, id);
  if (!s || s.level >= MAX_LEVEL) return false;
  s.level++;
  return true;
}

export function removeSkill(player: Player, id: string): boolean {
  const p = sim(player);
  const i = p.skills.findIndex((s) => s.defId === id);
  if (i < 0) return false;
  p.skills.splice(i, 1);
  p.build.skillDefs.splice(i, 1);
  p.build.skillCtx.splice(i, 1);
  return true;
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
  const def = Weapons.get(id);
  const level = keepLevel ? p.weapon.level : 1;
  p.weapon = { defId: id, level, awakened: false, cd: 0.2, charge: 0, shots: 0 };
  p.build.weaponDef = def;
  p.build.weaponCtx = new PlayerCtxImpl(p.build.world, p, { kind: 'weapon', id }, p.weapon);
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
  // 비우기
  for (const c of p.cards.slice()) removeCard(p, c.defId, true);
  for (const s of p.skills.slice()) removeSkill(p, s.defId);
  swapWeapon(p, saved.weapon.defId, false);
  p.weapon.level = saved.weapon.level;
  p.weapon.awakened = saved.weapon.awakened;
  p.weapon.cd = 0;
  for (const c of saved.cards) {
    const def = Cards.find(c.defId);
    if (!def) continue;
    const stack: CardStack = { defId: c.defId, stacks: Math.min(c.stacks, maxStacksOf(def)) };
    p.cards.push(stack);
    if (def.hooks) {
      b.sources.push({ kind: 'card', id: c.defId, hooks: def.hooks, ctx: new PlayerCtxImpl(b.world, p, { kind: 'card', id: c.defId }, stack) });
    }
    syncCardMods(p, def, stack.stacks);
  }
  // 패가 족보보다 앞에 오게 다시 줄 세운다
  b.sources.sort((x, y) => rank(x) - rank(y));
  rebuildLists(b);
  restoring = true;
  try {
    recomputeSets(p);
  } finally {
    restoring = false;
  }
  // 재주는 패와 족보 뒤에: 재주 칸을 늘려 주는 패·족보가 먼저 서 있어야 다섯째 재주가 떨어지지 않는다
  for (const s of saved.skills) {
    if (giveSkill(p, s.defId)) {
      const inst = findSkill(p, s.defId)!;
      inst.level = s.level;
      inst.awakened = s.awakened;
    }
  }
}

const rank =(s: HookSource): number => (s.kind === 'char' ? 0 : s.kind === 'card' ? 1 : 2);
