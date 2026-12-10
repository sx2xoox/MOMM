/**
 * 시험용 도구. 작은 싸움터를 세우고, 닭을 세우고, 틱을 돌린다.
 * 콘텐츠 시험(tests/content)과 엔진 시험(tests/sim)이 함께 쓴다. 게임 코드에서는 쓰지 않는다.
 *
 * 쓰기 전에 시험 파일 맨 위에서 `import '@/content'` 로 콘텐츠를 등록해야 한다.
 */
import { EMPTY_INPUT } from '@/input/types';
import type { InputFrame } from '@/input/types';
import type { CombatSpec, Enemy, EnemyCtx, KillEvent, PickupKind, Player, PlayerCtx, SpawnOpts } from './types';
import type { SimEnemy, SimPlayer } from './internal';
import { damageEnemy, drainKills, SRC_ENV } from './damage';
import { spawnEnemy } from './enemies';
import { spawnFlock } from './director';
import { baseRunMods } from './mods';
import { World } from './world';
import type { WorldHooks } from './world';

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

/** 쌓여 있는 연출 가운데 kind 가 몇 번 나왔는가 (world.fx 는 시험에서 비우지 않는 한 4096개까지 남는다) */
export function countFx(world: World, kind: string): number {
  let n = 0;
  for (const f of world.fx) if (f.kind === kind) n++;
  return n;
}
