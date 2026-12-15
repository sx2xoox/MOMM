/**
 * 시험용 도구. 작은 싸움터를 세우고, 닭을 세우고, 틱을 돌린다.
 * 콘텐츠 시험(tests/content)과 엔진 시험(tests/sim)이 함께 쓴다. 게임 코드에서는 쓰지 않는다.
 *
 * 쓰기 전에 시험 파일 맨 위에서 `import '@/content'` 로 콘텐츠를 등록해야 한다.
 * (시험 전용 콘텐츠만 쓰려면 대신 `import.meta.glob('./_<이름>/**\/*.ts', { eager: true })` 로 그 폴더를 등록한다.)
 *
 * 밤손님의 구성을 바꾸는 손잡이(giveCard · giveSkill · upgradeWeapon …)도 여기서 다시 내보낸다. 시험은 이 파일 하나에서 가져오면 된다.
 */
import { EMPTY_INPUT } from '@/input/types';
import type { InputFrame } from '@/input/types';
import type { CombatSpec, Enemy, EnemyCtx, KillEvent, PickupKind, Player, PlayerCtx, Projectile, Prop, SpawnOpts } from './types';
import { DT } from './types';
import { ST_EXEC, ST_RECOVER, ST_WINDUP } from './internal';
import type { SimEnemy, SimPlayer, SimProp } from './internal';
import type { Run } from './run';
import { damageEnemy, drainKills, SRC_ENV } from './damage';
import { spawnEnemy } from './enemies';
import { spawnFlock } from './director';
import { baseRunMods } from './mods';
import { Events, Props } from './registry';
import { World } from './world';
import type { WorldHooks } from './world';

export {
  awakenSkill,
  awakenWeapon,
  giveCard,
  giveSkill,
  removeCard,
  removeSkill,
  swapSkill,
  swapWeapon,
  upgradeSkill,
  upgradeWeapon,
} from './build';

/** 훅으로 들어온 일을 모아 둔 장부 */
export interface TestLog {
  xp: number;
  coins: number;
  kills: KillEvent[];
  counters: Record<string, number>;
  cleared: boolean;
  wiped: boolean;
  killedBy: string | null;
  downed: number[];
  pickups: Array<{ slot: number; kind: PickupKind; value: number }>;
}

export interface TestWorldOpts {
  seed?: number;
  /** 밤손님 수 (기본 1). 전부 이 기기의 것(local)으로 만든다 */
  players?: number;
  charId?: string;
  weaponId?: string;
  /** 주문서 덮어쓰기 (objective, kind, budget, hpMul, mods …) */
  spec?: Partial<CombatSpec>;
  /** true(기본): 연출가를 세워 둔다 — 닭이 저절로 나오지 않고, 목표도 진행되지 않는다 */
  idle?: boolean;
  /** false(기본): 소품을 걷어 낸다 — 탄이 장독에 막히지 않게 */
  props?: boolean;
  hooks?: Partial<WorldHooks>;
}

export function testSpec(over: Partial<CombatSpec> = {}): CombatSpec {
  return {
    seed: 7,
    biomeId: 'chogyeong',
    act: 1,
    nodeIndex: 3,
    kind: 'fight',
    objective: 'purge',
    hpMul: 1,
    damageMul: 1,
    speedMul: 1,
    budget: 12,
    mods: baseRunMods(),
    ...over,
  };
}

/** 작은 싸움 하나를 세운다. 밤손님은 싸움터 한가운데 (0, 0) 둘레에 선다 */
export function makeTestWorld(opts: TestWorldOpts = {}): { world: World; player: Player; log: TestLog } {
  const log: TestLog = { xp: 0, coins: 0, kills: [], counters: {}, cleared: false, wiped: false, killedBy: null, downed: [], pickups: [] };
  const hooks: WorldHooks = {
    xp: (n) => {
      log.xp += n;
    },
    coins: (_slot, n) => {
      log.coins += n;
    },
    kill: (ev) => {
      log.kills.push(ev);
    },
    counter: (key, n) => {
      if (key.startsWith('max:')) log.counters[key] = Math.max(log.counters[key] ?? 0, n);
      else log.counters[key] = (log.counters[key] ?? 0) + n;
    },
    cleared: () => {
      log.cleared = true;
    },
    playerDowned: (slot) => {
      log.downed.push(slot);
    },
    wiped: (by) => {
      log.wiped = true;
      log.killedBy = by;
    },
    pickup: (slot, kind, value) => {
      log.pickups.push({ slot, kind, value });
    },
    ...opts.hooks,
  };
  const seed = opts.seed ?? 7;
  const world = new World({ seed, isHost: true, hooks });
  const n = opts.players ?? 1;
  for (let slot = 0; slot < n; slot++) {
    world.addPlayer({
      slot,
      name: `손님${slot + 1}`,
      charId: opts.charId ?? 'jokjebi',
      weaponId: opts.weaponId,
      local: true,
      metaMods: [],
      perks: [],
    });
  }
  world.beginCombat(testSpec({ seed, ...opts.spec }));
  if (opts.idle !== false && world.director !== null) world.director.done = true;
  if (opts.props !== true) {
    world.props.length = 0;
    world.propGrid.build(world.arena, world.props);
    world.breakables = 0;
  }
  return { world, player: world.players[0], log };
}

/** 조작 한 틱 분량을 만든다 (적지 않은 것은 "아무것도 안 함") */
export function input(over: Partial<InputFrame> = {}): InputFrame {
  return { ...EMPTY_INPUT, ...over };
}

/**
 * n 틱을 돌린다. inp 는 모든 자리에 똑같이 들어가는 조작이거나, 틱마다 자리별 조작을 돌려주는 함수.
 * until 이 true 를 돌려주면 거기서 멈춘다. 돌린 틱 수를 돌려준다.
 */
export function runTicks(
  world: World,
  n: number,
  inp?: Partial<InputFrame> | ((tick: number) => Array<InputFrame | null>),
  until?: () => boolean,
): number {
  const fixed = typeof inp === 'function' ? null : input(inp);
  const frames: Array<InputFrame | null> = [];
  for (let i = 0; i < n; i++) {
    if (typeof inp === 'function') {
      world.step(inp(i));
    } else {
      frames.length = 0;
      for (const p of world.players) frames[p.slot] = fixed;
      world.step(frames);
    }
    if (until !== undefined && until()) return i + 1;
  }
  return n;
}

/** 닭 한 마리를 세운다. 등장 연출 없이 바로 움직이고 맞는다 (opts.spawnT 로 바꿀 수 있다) */
export function spawnTestEnemy(world: World, defId: string, x: number, y: number, opts: SpawnOpts = {}): Enemy {
  const e = spawnEnemy(world, defId, x, y, { spawnT: 0, ...opts });
  if (e === null) throw new Error(`[testkit] 닭을 세우지 못했다: ${defId}`);
  if (e.spawnT <= 0) e.anim = 'idle';
  // 다음 틱을 기다리지 않고 바로 범위 판정(ctx.hitCircle 등)에 잡히게 한다
  world.grid.rebuild(world.enemies);
  return e;
}

/**
 * 소품 하나를 (x, y) 에 세운다. 부서지는 것이면 world.breakables 에도 센다. 세운 소품을 돌려준다.
 * makeTestWorld 는 따로 말하지 않으면 소품을 걷어 내므로, 소품 시험은 이것으로 필요한 것만 세운다.
 * 자리는 그대로 쓴다(다른 소품·밤손님과 겹치는지 따지지 않는다).
 */
export function placeTestProp(world: World, id: string, x: number, y: number): Prop {
  const def = Props.get(id);
  const r = def.rect ? Math.max(def.rect.w, def.rect.h) / 2 : (def.r ?? 16);
  const prop: SimProp = {
    id: world.newId(),
    defId: id,
    def,
    x,
    y,
    r,
    w: def.rect ? def.rect.w : r * 2,
    h: def.rect ? def.rect.h : r * 2,
    rect: def.rect !== undefined,
    solid: def.solid,
    hp: def.hp ?? Infinity,
    destructible: def.hp !== undefined,
    shake: 0,
    dead: false,
  };
  world.props.push(prop);
  world.propGrid.build(world.arena, world.props);
  if (prop.destructible) world.breakables++;
  return prop;
}

/** 무리 하나를 세운다. members 의 첫 항목이 대장이다. 등장 연출 없이 바로 움직인다 */
export function spawnTestFlock(world: World, members: Array<{ enemy: string; count: number }>, x: number, y: number): Enemy[] {
  const f = spawnFlock(world, members, x, y, false);
  if (f === null) throw new Error('[testkit] 무리를 세우지 못했다');
  for (const m of f.members) {
    m.spawnT = 0;
    m.anim = 'idle';
  }
  world.grid.rebuild(world.enemies);
  return f.members;
}

/** 닭을 그 자리에 세워 둔다 (걷지도 공격하지도 않는다). 과녁으로 쓸 때 */
export function holdStill(e: Enemy): void {
  const s = e as SimEnemy;
  s.baseSpeed = 0;
  s.attacks = null;
  s.cds.length = 0;
  if (s.state === ST_WINDUP || s.state === ST_EXEC) {
    // 하던 공격도 내려놓는다 (공격 목록을 비운 채 실행 단계에 남아 있지 않게)
    if (s.teleZone !== null) s.teleZone.dead = true;
    s.teleZone = null;
    s.script = null;
    s.airborne = false;
    s.state = ST_RECOVER;
    s.stateT = 0;
  }
}

/**
 * 밤손님의 손잡이 하나(연장의 것)를 꺼낸다. ctx.hit · ctx.zone · ctx.shoot 같은 것을 시험에서 직접 불러 볼 때.
 * 출처는 { kind: 'weapon', id: 들고 있는 연장 } 으로 찍힌다.
 */
export function playerCtx(player: Player): PlayerCtx {
  return (player as SimPlayer).build.weaponCtx;
}

/** 닭 쪽 손잡이 (월드에 하나) */
export function enemyCtx(world: World): EnemyCtx {
  return world.ectx;
}

/** 겨눌 수 있는 닭을 전부 쓰러뜨린다 (slot 의 밤손님이 잡은 것으로 친다). 쓰러뜨린 수를 돌려준다 */
export function killAll(world: World, slot = 0): number {
  const targets = world.enemies.filter((e) => !e.dead && e.spawnT <= 0 && e.fleeT <= 0 && !(e.boss !== null && e.boss.invuln));
  for (const e of targets) damageEnemy(world, e, e.hp + 1, slot, SRC_ENV, 'phys', false, 0, 0, null, 0, false);
  drainKills(world);
  return targets.length;
}

/**
 * 모아 쏘는 연장(mode: 'charge')으로 한 발 쏜다. 새로 나간 밤손님의 탄을 돌려준다(탄을 쏘지 않는 연장이면 빈 배열).
 *  1. 쏠 수 있을 때까지(weapon.cd ≤ 0) 손을 떼고 기다린다. 길목 첫 0.25초와 쏜 뒤의 쉬는 시간(1 / rate)에는 눌러도 모이지 않는다.
 *  2. hold 초 동안 누른다(적어도 한 틱). 모이는 양은 틱마다 DT / chargeTime, 1 에서 멈춘다.
 *  3. 한 틱 뗀다. 이 틱에 fire 가 불린다(0.15 아래면 0.15 로).
 * 모든 밤손님에게 같은 조작이 들어간다.
 */
export function chargeShot(world: World, player: Player, hold: number, aim = 0): Projectile[] {
  if (player.weapon.cd > 0 || player.weapon.charge > 0) {
    runTicks(world, 600, { fire: false, aim }, () => player.weapon.cd <= 0);
    if (player.weapon.cd > 0) throw new Error('[testkit] 10초를 기다려도 연장이 쏠 준비가 되지 않았다');
  }
  const before = new Set<number>();
  for (const p of world.projectiles) before.add(p.id);
  runTicks(world, Math.max(1, Math.round(hold / DT)), { fire: true, aim });
  runTicks(world, 1, { fire: false, aim });
  return world.projectiles.filter((p) => p.team === 0 && p.ownerId === player.slot && !before.has(p.id));
}

/**
 * 시험: 판의 다음 길목 하나를 사건 길목으로 바꿔 들어간다. 지도(run.phase === 'map')에서만 부른다.
 * 나온 사건의 id 를 돌려준다. 꺼낼 사건이 없어 보따리가 되었으면 null.
 * 어느 사건이 나올지는 판이 고른다(지금 경에 나올 수 있고 이 판에서 아직 안 나온 것 가운데, 씨앗으로).
 * 사건을 하나만 등록해 두면 그것이 나온다.
 */
export function openEventNode(run: Run): string | null {
  if (run.phase !== 'map') throw new Error(`[testkit] 지도가 아니다: ${run.phase}`);
  const node = run.choices()[0];
  if (node === undefined) throw new Error('[testkit] 갈 길목이 없다');
  // 판에는 사건을 골라 여는 문이 없어서, 아직 밟지 않은 길목의 종류를 바꿔 끼운다
  node.kind = 'event';
  run.pickNode(node.id);
  const offer = run.offer;
  return offer !== null && offer.kind === 'event' ? offer.eventId : null;
}

/**
 * 시험: 사건 id 를 골라 연다. openEventNode 와 같지만 판이 고르는 대신 이 사건이 나온다.
 * 지금 경에 나올 수 없는 사건(acts 밖, 고를 것 없음)이면 던진다. 지도(run.phase === 'map')에서만 부른다.
 * 판에는 사건을 골라 여는 문이 없어서, 다른 사건을 잠깐 "이미 나온 것"으로 적어 두고 연 뒤 되돌린다.
 */
export function openEvent(run: Run, id: string): void {
  Events.get(id);
  const seen = (run as unknown as { seenEvents?: unknown }).seenEvents;
  if (!(seen instanceof Set)) throw new Error('[testkit] 판의 seenEvents 를 찾지 못했다 (Run 의 속이 바뀌었다)');
  const set = seen as Set<string>;
  const before = [...set];
  set.clear();
  for (const other of Events.ids()) if (other !== id) set.add(other);
  let got: string | null;
  try {
    got = openEventNode(run);
  } finally {
    set.clear();
    for (const k of before) set.add(k);
  }
  if (got !== id) throw new Error(`[testkit] 사건 ${id} 를 열지 못했다 (이 경에는 나오지 않는 사건이다): ${got ?? '보따리'}`);
  set.add(id);
}

/** 쌓여 있는 연출 가운데 kind 가 몇 번 나왔는가 (world.fx 는 시험에서 비우지 않는 한 4096개까지 남는다) */
export function countFx(world: World, kind: string): number {
  let n = 0;
  for (const f of world.fx) if (f.kind === kind) n++;
  return n;
}
