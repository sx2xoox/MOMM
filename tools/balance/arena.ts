/**
 * 과녁 싸움과 대본대로 움직이는 밤손님.
 *
 * 싸움터는 시험 도구(src/sim/testkit)의 것을 그대로 쓴다: 연출가는 서 있고(닭이 저절로 나오지 않는다) 소품은 걷어 낸다.
 * 밤손님은 (0, 0) 에, 과녁(probe.ts)은 오른쪽 range 거리에 선다. 과녁은 틱마다 제자리로 돌려놓는다(밀려도 그 자리다).
 *
 * 대본대로 움직이는 밤손님(perfect user):
 *  - 겨누기: 과녁 무리의 가운데(한 마리면 그 닭)를 정확히 겨눈다. aimDist 도 그 거리다.
 *  - 쏘기(style): 'hold' 내내 누른다 · 'charge' 다 모이면 한 틱 놓는다(rest 가 있으면 앞 발에서 그만큼 지난 뒤에 놓는다)
 *    · 'pulse' on 초 누르고 off 초 뗀다 · 'none' 쏘지 않는다.
 *  - 서기(move): 'still' 제자리(틱마다 자리를 다시 잡는다) · 'orbit' 과녁 둘레 반지름 r 을 돈다 · 'shuttle' 과녁을 꿰뚫고 오간다.
 *  - 고유 재주(active): 켜 두면 재사용이 돌 때마다 누른다.
 */
import { holdStill, makeTestWorld, spawnTestEnemy } from '@/sim/testkit';
import { awakenSkill, awakenWeapon, giveCard, giveSkill, removeCard, swapWeapon, upgradeSkill, upgradeWeapon } from '@/sim';
import { Enemies, Skills, Weapons } from '@/sim/registry';
import type { World } from '@/sim/world';
import type { InputFrame } from '@/input/types';
import type { Enemy, Player, StatMod } from '@/sim/types';
import { DT } from '@/sim/types';
import { attachLedger, type Ledger } from './ledger';
import { DUMMY, NEUTRAL_GUEST } from './probe';

export type FireStyle = { kind: 'none' } | { kind: 'hold' } | { kind: 'charge'; rest?: number } | { kind: 'pulse'; on: number; off: number };
export type MoveStyle = { kind: 'still' } | { kind: 'orbit'; r: number } | { kind: 'shuttle'; len: number };

export interface Piece {
  id: string;
  level: number;
  awakened?: boolean;
}

export interface DummySetup {
  charId?: string;
  weapon?: Piece;
  skills?: Piece[];
  /** 패 id. 같은 id 를 여러 번 적으면 겹친다 */
  cards?: string[];
  /** 과녁 수: 1 은 한 마리, 3 은 붙어 선 셋, 8 은 느슨한 떼 */
  targets: number;
  /** 밤손님에서 과녁 무리 가운데까지 */
  range: number;
  fire: FireStyle;
  move?: MoveStyle;
  active?: boolean;
  /** 회피를 쓸 수 있을 때마다 쓴다 (회피에 붙은 재주·버릇을 잴 때) */
  dash?: boolean;
  /** 잴 시간(초)과 그 앞에 흘려보낼 시간 */
  seconds: number;
  warmup?: number;
  seed?: number;
  /** 치명타를 끈다 (설계서의 "치명타 없이") */
  noCrit?: boolean;
  /** 밤손님 단계 (lv() 로 자라는 고정 피해에 든다) */
  level?: number;
  act?: number;
  metaMods?: StatMod[];
  /** 과녁을 대장닭으로 세운다(대장닭에 더 들어가는 피해를 잴 때) */
  leader?: boolean;
  /** 과녁 체력 배수. 한 방이 REF_HP 보다 큰 것을 잴 때 (엔진은 남은 체력까지만 넘겨준다) */
  dummyHpMul?: number;
}

export interface DummyResult {
  /** 과녁에 들어간 1초 피해 (밤손님 쪽 출처 전부) */
  dps: number;
  ledger: Ledger;
  /** 재는 동안 과녁마다 받은 피해 가운데 가장 큰 몫(한 마리에 몰렸는가) */
  focus: number;
  /** 싸움 처음 EARLY 초(흘려보내는 시간 없이 0초부터)의 1초 피해. 쌓이는 독·장판이 차오르기 전의 값 */
  early: number;
  /** 피해 말고 건 것 (과녁 한 마리 평균): 기절·빙결로 묶인 몫, 둔화·서리의 평균 세기, 저주가 걸려 있던 몫 */
  control: { locked: number; slow: number; curse: number };
}

/** 처음 몇 초를 따로 재는가 */
export const EARLY = 6;

/** 과녁 자리. 1 = 한 마리 · 3 = 어깨를 붙인 셋(사이 32) · 8 = 가운데 하나와 둘레 55 에 일곱 */
export function dummyLayout(n: number): Array<[number, number]> {
  if (n <= 1) return [[0, 0]];
  if (n === 3) return [
    [0, 0],
    [0, -32],
    [0, 32],
  ];
  const out: Array<[number, number]> = [[0, 0]];
  for (let i = 0; i < n - 1; i++) {
    const a = (i / (n - 1)) * Math.PI * 2;
    out.push([Math.cos(a) * 55, Math.sin(a) * 55]);
  }
  return out;
}

/** 구성을 세운다: 연장 단계·각성, 재주, 패. 각성은 열쇠 패를 잠깐 쥐여 각성시킨 뒤 패는 도로 뺀다(패의 값이 섞이지 않게) */
export function equip(p: Player, s: Pick<DummySetup, 'weapon' | 'skills' | 'cards'>): void {
  if (s.weapon !== undefined) {
    if (p.weapon.defId !== s.weapon.id) swapWeapon(p, s.weapon.id, false);
    while (p.weapon.level < s.weapon.level && upgradeWeapon(p));
    if (s.weapon.awakened === true) awakenWith(p, 'weapon', Weapons.get(s.weapon.id).awaken?.requires);
  }
  for (const k of s.skills ?? []) {
    giveSkill(p, k.id);
    for (let i = 1; i < k.level; i++) upgradeSkill(p, k.id);
    if (k.awakened === true) awakenWith(p, k.id, Skills.get(k.id).awaken?.requires);
  }
  for (const c of s.cards ?? []) giveCard(p, c);
}

function awakenWith(p: Player, what: string, key: string | undefined): void {
  if (key === undefined) throw new Error(`[balance] ${what} 에는 각성이 없다`);
  const had = p.cards.some((c) => c.defId === key);
  if (!had) giveCard(p, key);
  const ok = what === 'weapon' ? awakenWeapon(p) : awakenSkill(p, what);
  if (!had) removeCard(p, key);
  if (!ok) throw new Error(`[balance] ${what} 을 각성시키지 못했다`);
}

export interface Rig {
  world: World;
  player: Player;
  dummies: Enemy[];
  home: Array<[number, number]>;
  ledger: Ledger;
}

/** 과녁 싸움터를 세운다 */
export function buildDummyRig(s: DummySetup): Rig {
  const { world, player } = makeTestWorld({
    seed: s.seed ?? 7,
    charId: s.charId ?? NEUTRAL_GUEST,
    weaponId: s.weapon?.id,
    spec: { act: s.act ?? 1, budget: 0 },
  });
  const p = player as Player & { metaMods: StatMod[] };
  const mods: StatMod[] = [...(s.metaMods ?? [])];
  if (s.noCrit === true) mods.push({ stat: 'critChance', mult: 0 });
  if (mods.length > 0) p.stats.setMods('meta', mods);
  if (s.level !== undefined && s.level > 1) world.levelUp(s.level);
  equip(player, s);
  // 재는 동안 체력이 다해 끝나지 않게(고유 재주가 제 체력을 쓰는 밤손님도 있다)
  player.hp = player.maxHp;
  const home = dummyLayout(s.targets).map(([x, y]): [number, number] => [x + s.range, y]);
  const dummies = home.map(([x, y]) => {
    const e = spawnTestEnemy(world, DUMMY, x, y, s.dummyHpMul !== undefined ? { hpMul: s.dummyHpMul } : undefined);
    holdStill(e);
    if (s.leader === true) e.leader = true;
    return e;
  });
  const ledger = attachLedger(world);
  return { world, player, dummies, home, ledger };
}

/** 모으는 연장을 마지막으로 놓은 때 */
const lastRelease = new WeakMap<World, number>();

/** 대본대로 한 틱의 조작을 만든다 */
export function scriptedInput(rig: Rig, s: DummySetup, out: InputFrame): InputFrame {
  const { world, player: p } = rig;
  const t = world.time;
  let cx = 0;
  let cy = 0;
  for (const [x, y] of rig.home) {
    cx += x;
    cy += y;
  }
  cx /= rig.home.length;
  cy /= rig.home.length;
  out.mx = 0;
  out.my = 0;
  out.dash = s.dash === true && p.dashCharges > 0 && p.dashT <= 0;
  out.interact = false;
  out.skill = s.active === true && p.activeCd <= 0;
  const move = s.move ?? { kind: 'still' };
  if (move.kind === 'orbit') {
    // 과녁 둘레를 시계 반대로 돈다. 반지름에서 벗어난 만큼 안팎으로 고친다
    const dx = p.x - cx;
    const dy = p.y - cy;
    const d = Math.hypot(dx, dy) || 1;
    const tx = -dy / d;
    const ty = dx / d;
    const k = (move.r - d) / 60;
    out.mx = tx + (dx / d) * k;
    out.my = ty + (dy / d) * k;
  } else if (move.kind === 'shuttle') {
    // 과녁을 꿰뚫고 왼쪽 끝과 오른쪽 끝을 오간다
    const left = cx - move.len / 2;
    const right = cx + move.len / 2;
    const m = (world as unknown as { __dir?: number }).__dir ?? 1;
    let dir = m;
    if (p.x > right) dir = -1;
    if (p.x < left) dir = 1;
    (world as unknown as { __dir?: number }).__dir = dir;
    out.mx = dir;
    out.my = (cy - p.y) / 60;
  }
  const ax = cx - p.x;
  const ay = cy - p.y;
  out.aim = Math.atan2(ay, ax);
  out.aimDist = Math.max(40, Math.hypot(ax, ay));
  switch (s.fire.kind) {
    case 'none':
      out.fire = false;
      break;
    case 'hold':
      out.fire = true;
      break;
    case 'charge': {
      const last = lastRelease.get(world) ?? -Infinity;
      const ready = p.weapon.charge >= 1 && t - last >= (s.fire.rest ?? 0);
      if (ready) lastRelease.set(world, t);
      out.fire = !ready;
      break;
    }
    case 'pulse': {
      const cyc = s.fire.on + s.fire.off;
      out.fire = t % cyc < s.fire.on;
      break;
    }
  }
  return out;
}

/** 과녁과 (제자리면) 밤손님을 제자리로 돌려놓는다 */
export function pin(rig: Rig, s: DummySetup): void {
  for (let i = 0; i < rig.dummies.length; i++) {
    const e = rig.dummies[i];
    const [x, y] = rig.home[i];
    e.x = x;
    e.y = y;
    e.vx = 0;
    e.vy = 0;
    e.kx = 0;
    e.ky = 0;
    if (s.leader === true) e.leader = true;
  }
  const move = s.move ?? { kind: 'still' };
  if (move.kind === 'still') {
    const p = rig.player;
    p.x = 0;
    p.y = 0;
    p.vx = 0;
    p.vy = 0;
  }
  // 대본의 밤손님은 쓰러지지 않는다(과녁은 치지 않지만, 제 체력을 쓰는 재주가 있다)
  if (rig.player.hp < rig.player.maxHp * 0.5) rig.player.hp = rig.player.maxHp;
}

/** 과녁 싸움 한 판: warmup 뒤 seconds 동안 들어간 피해를 잰다 */
export function dummyFight(s: DummySetup): DummyResult {
  const rig = buildDummyRig(s);
  const frame: InputFrame = { mx: 0, my: 0, aim: 0, aimDist: 200, fire: false, dash: false, skill: false, interact: false };
  const frames: Array<InputFrame | null> = [frame];
  const warm = Math.round((s.warmup ?? 1.5) / DT);
  const ticks = Math.round(s.seconds / DT);
  const { world } = rig;
  let locked = 0;
  let slow = 0;
  let curse = 0;
  const earlyAt = Math.round(EARLY / DT);
  let early = 0;
  // 흘려보낸 시간에 든 몫(처음 EARLY 초를 셀 때 더한다)
  let before = 0;
  const mine = (): number => {
    let v = 0;
    for (const [k, x] of rig.ledger.dealt) if (!k.startsWith('env:')) v += x;
    return v;
  };
  for (let i = 0; i < warm + ticks; i++) {
    if (i === earlyAt) early = before + mine();
    if (i === warm) {
      before = mine();
      rig.ledger.dealt.clear();
      rig.ledger.hits.clear();
      rig.ledger.perTarget.clear();
      rig.ledger.total = 0;
      rig.ledger.maxHit = 0;
    }
    scriptedInput(rig, s, frame);
    world.step(frames);
    world.fx.length = 0;
    pin(rig, s);
    if (i >= warm) {
      for (const e of rig.dummies) {
        const st = e.statuses;
        if ((st.stun?.t ?? 0) > 0 || (st.freeze?.t ?? 0) > 0) locked++;
        slow += Math.max((st.slow?.t ?? 0) > 0 ? (st.slow?.power ?? 0) : 0, (st.chill?.t ?? 0) > 0 ? (st.chill?.power ?? 0) : 0);
        if ((st.curse?.t ?? 0) > 0) curse++;
      }
    }
  }
  const n = ticks * rig.dummies.length;
  let focus = 0;
  for (const v of rig.ledger.perTarget.values()) focus = Math.max(focus, v);
  let dealt = 0;
  for (const [k, v] of rig.ledger.dealt) if (!k.startsWith('env:')) dealt += v;
  return {
    dps: dealt / s.seconds,
    early: early / EARLY,
    ledger: rig.ledger,
    focus: rig.ledger.total > 0 ? focus / rig.ledger.total : 0,
    control: { locked: locked / n, slow: slow / n, curse: curse / n },
  };
}

/** 여러 대본 가운데 가장 센 것. 대본이 바뀌어도 같은 차례로 돌고, 같으면 앞의 것을 고른다 */
export function bestOf(setups: DummySetup[]): { setup: DummySetup; result: DummyResult } {
  let best: { setup: DummySetup; result: DummyResult } | null = null;
  for (const s of setups) {
    const r = dummyFight(s);
    if (best === null || r.dps > best.result.dps + 1e-9) best = { setup: s, result: r };
  }
  if (best === null) throw new Error('[balance] 대본이 없다');
  return best;
}

export function styleName(f: FireStyle): string {
  switch (f.kind) {
    case 'none':
      return '—';
    case 'hold':
      return '누름';
    case 'charge':
      return f.rest !== undefined ? `다 모아 ${f.rest}초마다 놓기` : '다 모아 놓기';
    case 'pulse':
      return `${f.on}초 누르고 ${f.off}초 뗌`;
  }
}

export function moveName(m: MoveStyle | undefined): string {
  if (m === undefined || m.kind === 'still') return '제자리';
  return m.kind === 'orbit' ? `둘레 ${m.r} 돌기` : `${m.len} 오가기`;
}

export interface GuardSetup {
  charId?: string;
  skills?: Piece[];
  active?: boolean;
  seconds: number;
  seed?: number;
}

/** 지키기 싸움터의 닭: 쏘는 닭 셋(제자리)과 달려드는 닭 둘. 콘텐츠가 바뀌면 같은 갈래의 첫 닭으로 갈음한다 */
function guardCast(): { shooter: string; melee: string } {
  const all = Enemies.all().filter((e) => !e.id.startsWith('balance.'));
  const shoots = (e: (typeof all)[number]): boolean => (e.attacks ?? []).some((a) => a.kind === 'shoot');
  const shooter = Enemies.has('dakdaegari') ? 'dakdaegari' : (all.find((e) => e.tier === 'grunt' && shoots(e))?.id ?? all[0].id);
  const melee = Enemies.has('tojongdak') ? 'tojongdak' : (all.find((e) => e.tier === 'grunt' && !shoots(e))?.id ?? all[0].id);
  return { shooter, melee };
}

/**
 * 지키기: 밤손님이 제자리에 서서(쏘지 않고) 닭 다섯에게 seconds 동안 받은 1초 피해. 닭은 쓰러지지 않는다(체력을 채운다).
 * 재주가 있을 때와 없을 때를 견주면 막기 · 무적 · 기절 · 딴 데 보기가 덜어 준 몫이 나온다.
 */
export function guardFight(s: GuardSetup): { taken: number } {
  const { world, player } = makeTestWorld({ seed: s.seed ?? 5, charId: s.charId ?? NEUTRAL_GUEST, spec: { act: 1, budget: 0 } });
  equip(player, { skills: s.skills });
  player.stats.setMods('meta', [{ stat: 'maxHp', add: 100000 }]);
  const cast = guardCast();
  const foes: Array<{ e: Enemy; x: number; y: number; pinned: boolean }> = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const x = Math.cos(a) * 220;
    const y = Math.sin(a) * 220;
    foes.push({ e: spawnTestEnemy(world, cast.shooter, x, y, { hpMul: 50 }), x, y, pinned: true });
  }
  for (let i = 0; i < 2; i++) {
    const a = Math.PI / 3 + i * Math.PI;
    foes.push({ e: spawnTestEnemy(world, cast.melee, Math.cos(a) * 150, Math.sin(a) * 150, { hpMul: 50 }), x: 0, y: 0, pinned: false });
  }
  const frame: InputFrame = { mx: 0, my: 0, aim: 0, aimDist: 200, fire: false, dash: false, skill: false, interact: false };
  const frames: Array<InputFrame | null> = [frame];
  const warm = Math.round(1.5 / DT);
  const ticks = Math.round(s.seconds / DT);
  let start = 0;
  for (let i = 0; i < warm + ticks; i++) {
    if (i === warm) start = player.damageTaken;
    frame.skill = s.active === true && player.activeCd <= 0;
    const t = world.nearestEnemy(player.x, player.y);
    if (t !== null) frame.aim = Math.atan2(t.y - player.y, t.x - player.x);
    world.step(frames);
    world.fx.length = 0;
    player.x = 0;
    player.y = 0;
    player.vx = 0;
    player.vy = 0;
    player.hp = player.maxHp;
    for (const f of foes) {
      f.e.hp = f.e.maxHp;
      if (f.pinned) {
        f.e.x = f.x;
        f.e.y = f.y;
        f.e.kx = 0;
        f.e.ky = 0;
      }
    }
  }
  return { taken: (player.damageTaken - start) / s.seconds };
}
