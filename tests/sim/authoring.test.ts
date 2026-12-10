/**
 * 콘텐츠를 쓰는 쪽에서 본 엔진. 연장·재주·패·닭을 types.ts 와 registry.ts 만으로 적을 때
 * 돌아가야 하는 길들을 하나씩 밟는다: 연장과 재주의 훅, 단계별 연사, 다시 맞히는 탄, 막는 닭,
 * 맞은 종류, 쓰러진 닭의 무리, 탄 지우기, 눈길 끌기, 고쳐 쓰는 훅의 차례.
 * 여기서만 쓰는 콘텐츠의 id 는 전부 'a.' 으로 시작한다.
 */
import { describe, expect, it } from 'vitest';
import { defineAlly, defineCard, defineEnemy, defineProjectile, defineSet, defineSkill, defineWeapon } from '@/sim/registry';
import { giveCard, giveSkill, removeCard, removeSkill, restoreBuild, swapWeapon, upgradeWeapon, World } from '@/sim';
import { damageEnemy, hurtPlayer, SRC_BURN } from '@/sim/damage';
import type { SimEnemy, SimPlayer } from '@/sim/internal';
import type { HurtKind, KillEvent, StatusApply } from '@/sim/types';
import { enemyCtx, holdStill, playerCtx, runTicks, spawnTestEnemy, spawnTestFlock, testSpec } from '@/sim/testkit';
import { simWorld } from './_defs';

const T = (ko: string): { ko: string } => ({ ko });
const ICON = { motif: 'test' };
const LOOK = { body: 'hen' as const, size: 28, palette: { body: '#c8b79a' } };
const LEVELS = [{ desc: T('둘') }, { desc: T('셋') }, { desc: T('넷') }, { desc: T('다섯') }] as [
  { desc: { ko: string } },
  { desc: { ko: string } },
  { desc: { ko: string } },
  { desc: { ko: string } },
];
const sim = (p: unknown): SimPlayer => p as SimPlayer;

const seen = {
  weaponKills: [] as KillEvent[],
  weaponDash: 0,
  weaponAcquire: 0,
  skillDash: 0,
  skillHits: 0,
  kinds: [] as HurtKind[],
  hurtKinds: [] as HurtKind[],
  order: [] as string[],
  crit: -1,
};

defineProjectile({ id: 'a.shot', look: { shape: 'orb' }, radius: 4, motion: { kind: 'linear' } });
defineProjectile({ id: 'a.saw', look: { shape: 'orb' }, radius: 8, rehit: 0.1, ghost: true, onHit: () => false });
defineProjectile({ id: 'a.once', look: { shape: 'orb' }, radius: 8, ghost: true, onHit: () => false });
defineProjectile({ id: 'a.eb', look: { shape: 'orb' }, radius: 5 });

defineWeapon({
  id: 'a.gun',
  name: T('글총'),
  desc: T('단계가 오르면 빨라진다.'),
  element: 'phys',
  icon: ICON,
  held: 'test',
  rate: 2,
  rateAt: (level, awakened) => (awakened ? 10 : level >= 3 ? 5 : 2),
  levels: LEVELS,
  fire(ctx, ev) {
    ctx.shoot({ proj: 'a.shot', angle: ev.angle, speed: 900, damage: 200, range: 600 });
  },
  hooks: {
    onAcquire() {
      seen.weaponAcquire++;
    },
    onKill(ctx, ev) {
      seen.weaponKills.push(ev);
      ctx.buff('quick', [{ stat: 'fireRate', pct: 1 }], 2);
      ctx.setMods('notch', [{ stat: 'maxHp', add: ctx.counter('kills', 1) }]);
    },
    onDash() {
      seen.weaponDash++;
    },
  },
});

defineSkill({
  id: 'a.drum',
  name: T('글북'),
  desc: T('치고 나서 조금 돌려받는다.'),
  element: 'wind',
  icon: ICON,
  cooldown: 4,
  levels: LEVELS,
  cast(ctx) {
    ctx.hitCircle(ctx.player.x, ctx.player.y, 200, { damage: 1 });
    ctx.refund(1.5, 'a.drum');
  },
  hooks: {
    onDash() {
      seen.skillDash++;
    },
    onHit(_ctx, ev) {
      if (ev.source.kind === 'skill') seen.skillHits++;
    },
  },
});
defineSkill({ id: 'a.s2', name: T('둘째'), desc: T('없다.'), element: 'phys', icon: ICON, cooldown: 9, levels: LEVELS });
defineSkill({ id: 'a.s3', name: T('셋째'), desc: T('없다.'), element: 'phys', icon: ICON, cooldown: 9, levels: LEVELS });
defineSkill({ id: 'a.s4', name: T('넷째'), desc: T('없다.'), element: 'phys', icon: ICON, cooldown: 9, levels: LEVELS });
defineSkill({ id: 'a.s5', name: T('다섯째'), desc: T('없다.'), element: 'phys', icon: ICON, cooldown: 9, levels: LEVELS });
defineCard({ id: 'a.slotA', name: T('칸 하나'), desc: T('없다.'), suit: 'luck', rank: 'pi', icon: ICON });
defineCard({ id: 'a.slotB', name: T('칸 둘'), desc: T('없다.'), suit: 'luck', rank: 'pi', icon: ICON });
defineSet({ id: 'a.fifth', name: T('다섯 칸'), desc: T('재주 칸이 하나 는다.'), need: { cards: ['a.slotA', 'a.slotB'] }, mods: [{ stat: 'skillSlots', add: 1 }] });

const CURSE: StatusApply = { id: 'curse', power: 0.2, duration: 4 };
defineCard({
  id: 'a.knot',
  name: T('글매듭'),
  desc: T('대장을 잡으면 무리가 저주받는다.'),
  suit: 'shadow',
  rank: 'tti',
  icon: ICON,
  hooks: {
    onKill(ctx, ev) {
      if (!ev.leader || ev.flockId < 0) return;
      for (const e of ctx.world.enemies) if (!e.dead && e.flockId === ev.flockId) ctx.applyStatus(e, CURSE);
    },
    modifyHurt(_ctx, damage, _attackerId, kind) {
      seen.kinds.push(kind);
      return kind === 'bullet' ? damage * 0.5 : damage;
    },
    onHurt(_ctx, ev) {
      seen.hurtKinds.push(ev.kind);
    },
  },
});
defineCard({
  id: 'a.dice',
  name: T('글주사위'),
  desc: T('남이 더한 치명타를 읽는다.'),
  suit: 'luck',
  rank: 'kkut',
  icon: ICON,
  modifyLast: true,
  hooks: {
    modifyHit(_ctx, spec) {
      seen.order.push('dice');
      seen.crit = spec.critAdd ?? 0;
    },
  },
});
defineCard({
  id: 'a.poker',
  name: T('글부지깽이'),
  desc: T('치명타가 는다.'),
  suit: 'fire',
  rank: 'pi',
  icon: ICON,
  hooks: {
    modifyHit(_ctx, spec) {
      seen.order.push('poker');
      spec.critAdd = (spec.critAdd ?? 0) + 0.25;
    },
  },
});

defineEnemy({
  id: 'a.lid',
  name: T('글뚜껑닭'),
  blurb: T('앞을 막는다.'),
  tier: 'heavy',
  look: LOOK,
  hp: 100,
  speed: 0,
  radius: 14,
  touch: 0,
  xp: 1,
  move: { kind: 'static' },
  guard(e, damage, by) {
    if (by === null || e.anim === 'windup') return damage;
    return Math.sign(by.x - e.x) === e.facing ? 0 : damage;
  },
  onHurt(e) {
    e.data.hurts = (e.data.hurts ?? 0) + 1;
  },
});
defineEnemy({ id: 'a.head', name: T('글앞닭'), blurb: T('앞선다.'), tier: 'grunt', look: LOOK, hp: 30, speed: 0, radius: 12, touch: 0, xp: 1, move: { kind: 'static' } });
defineEnemy({ id: 'a.tail', name: T('글뒷닭'), blurb: T('따른다.'), tier: 'fodder', look: LOOK, hp: 30, speed: 0, radius: 9, touch: 0, xp: 1, move: { kind: 'static' } });
defineEnemy({ id: 'a.walker', name: T('글걷는닭'), blurb: T('걷는다.'), tier: 'grunt', look: LOOK, hp: 30, speed: 60, radius: 10, touch: 0, xp: 1, move: { kind: 'chase' } });

defineAlly({ id: 'a.decoy', name: T('글허수'), rig: 'test', radius: 12, life: 30, taunt: true, tauntRange: 500, tauntFilter: (e) => !e.leader, brain() {} });

function resetSeen(): void {
  seen.weaponKills.length = 0;
  seen.weaponDash = 0;
  seen.weaponAcquire = 0;
  seen.skillDash = 0;
  seen.skillHits = 0;
  seen.kinds.length = 0;
  seen.hurtKinds.length = 0;
  seen.order.length = 0;
  seen.crit = -1;
}

describe('연장과 재주의 훅', () => {
  it('연장의 훅은 들고 있는 동안만 돌고, fire 와 같은 손잡이를 쓴다', () => {
    resetSeen();
    const { world, player } = simWorld({ weaponId: 'a.gun' });
    expect(seen.weaponAcquire).toBe(1);
    const e = spawnTestEnemy(world, 't.dummy', 120, 0);
    holdStill(e);
    player.aim = 0;
    const hp0 = player.maxHp;
    runTicks(world, 40, { fire: true, aim: 0 }, () => e.dead);
    expect(e.dead).toBe(true);
    expect(seen.weaponKills.length).toBe(1);
    expect(seen.weaponKills[0].source).toEqual({ kind: 'weapon', id: 'a.gun' });
    expect(seen.weaponKills[0].enemyId).toBe(e.id);
    // 훅이 건 보정: 잠깐 드는 것과 판 내내 남는 것
    expect(player.stats.get('fireRate')).toBeCloseTo(2);
    runTicks(world, 1);
    expect(player.maxHp).toBe(hp0 + 1);
    runTicks(world, 130);
    expect(player.stats.get('fireRate')).toBeCloseTo(1);
    runTicks(world, 2, { dash: true, mx: 1 });
    expect(seen.weaponDash).toBe(1);
    // 내려놓으면 훅도, 스스로 건 보정도 같이 간다
    swapWeapon(player, 't.gun');
    runTicks(world, 80);
    runTicks(world, 2, { dash: true, mx: 1 });
    expect(seen.weaponDash).toBe(1);
    expect(player.maxHp).toBe(hp0);
    expect(sim(player).build.lists.onKill.length).toBe(0);
  });

  it('rateAt 이 있으면 단계와 각성에 따라 연사가 달라진다', () => {
    const { world, player } = simWorld({ weaponId: 'a.gun' });
    const shotsIn = (ticks: number): number => {
      const before = player.weapon.shots;
      runTicks(world, ticks, { fire: true });
      return player.weapon.shots - before;
    };
    runTicks(world, 30);
    expect(shotsIn(120)).toBe(4);
    upgradeWeapon(player);
    upgradeWeapon(player);
    runTicks(world, 60);
    expect(shotsIn(120)).toBe(10);
    player.weapon.awakened = true;
    runTicks(world, 60);
    expect(shotsIn(120)).toBe(20);
  });

  it('재주의 훅이 돌고, cast 안에서 부른 refund 가 듣는다', () => {
    resetSeen();
    const { world, player } = simWorld();
    giveSkill(player, 'a.drum');
    const e = spawnTestEnemy(world, 't.tank', 100, 0);
    holdStill(e);
    const s = player.skills[0];
    runTicks(world, 120, undefined, () => seen.skillHits > 0);
    expect(seen.skillHits).toBe(1);
    // 재사용 4초에서 1.5초를 돌려받았다
    expect(s.cd).toBeGreaterThan(2.4);
    expect(s.cd).toBeLessThanOrEqual(2.5);
    runTicks(world, 2, { dash: true, mx: 1 });
    expect(seen.skillDash).toBe(1);
    removeSkill(player, 'a.drum');
    runTicks(world, 80);
    runTicks(world, 2, { dash: true, mx: 1 });
    expect(seen.skillDash).toBe(1);
    expect(sim(player).build.lists.onDash.length).toBe(0);
  });

  it('칸을 늘려 주던 족보가 깨진 채 저장돼도 쥐고 있던 다섯째 재주는 되살아난다', () => {
    const { player } = simWorld();
    giveCard(player, 'a.slotA');
    giveCard(player, 'a.slotB');
    for (const id of ['a.drum', 'a.s2', 'a.s3', 'a.s4', 'a.s5']) expect(giveSkill(player, id)).toBe(true);
    removeCard(player, 'a.slotB');
    // 족보는 깨졌지만 재주는 판이 끝날 때까지 남는다
    expect(player.sets).not.toContain('a.fifth');
    expect(player.skills.length).toBe(5);
    expect(giveSkill(player, 't.pulse')).toBe(false);
    const saved = {
      weapon: { defId: player.weapon.defId, level: 2, awakened: false },
      skills: player.skills.map((s) => ({ defId: s.defId, level: s.level, awakened: s.awakened })),
      cards: player.cards.map((c) => ({ ...c })),
    };
    const again = simWorld().player;
    restoreBuild(again, saved);
    expect(again.skills.map((s) => s.defId)).toEqual(['a.drum', 'a.s2', 'a.s3', 'a.s4', 'a.s5']);
    expect(sim(again).build.lists.onDash.length).toBe(1);
  });
});

describe('패가 읽는 것들', () => {
  it('쓰러진 닭의 무리 번호로 남은 무리를 찾는다', () => {
    const { world, player } = simWorld();
    giveCard(player, 'a.knot');
    const flock = spawnTestFlock(world, [{ enemy: 'a.head', count: 1 }, { enemy: 'a.tail', count: 3 }], 200, 0);
    const other = spawnTestEnemy(world, 'a.tail', -200, 0);
    const head = flock.find((e) => e.leader)!;
    playerCtx(player).hit(head, { damage: 999, raw: true });
    runTicks(world, 1);
    expect(head.dead).toBe(true);
    for (const e of flock) if (e !== head) expect(e.statuses.curse?.t ?? 0).toBeGreaterThan(0);
    expect(other.statuses.curse).toBeUndefined();
  });

  it('맞은 종류가 modifyHurt 와 onHurt 에 온다', () => {
    resetSeen();
    const { world, player } = simWorld();
    giveCard(player, 'a.knot');
    const p = sim(player);
    const hit = (kind: HurtKind): number => {
      p.iframes = 0;
      const before = p.hp;
      hurtPlayer(world, p, 10, -1, null, p.x + 1, p.y, null, false, kind);
      return before - p.hp;
    };
    expect(hit('bullet')).toBe(5);
    expect(hit('touch')).toBe(10);
    expect(hit('dawn')).toBe(10);
    expect(seen.kinds).toEqual(['bullet', 'touch', 'dawn']);
    expect(seen.hurtKinds).toEqual(['bullet', 'touch', 'dawn']);
    // 엔진이 스스로 내는 피해에도 종류가 붙는다: 닭의 탄
    seen.kinds.length = 0;
    p.iframes = 0;
    const shooter = spawnTestEnemy(world, 't.dummy', 300, 0);
    enemyCtx(world).shoot(shooter, { proj: 'a.eb', angle: Math.PI, speed: 600, damage: 4 });
    runTicks(world, 60, undefined, () => seen.kinds.length > 0);
    expect(seen.kinds).toEqual(['bullet']);
  });

  it('modifyLast 인 패는 얻은 차례와 상관없이 맨 뒤에 고쳐 쓴다', () => {
    resetSeen();
    const { world, player } = simWorld();
    giveCard(player, 'a.dice');
    giveCard(player, 'a.poker');
    const e = spawnTestEnemy(world, 't.tank', 100, 0);
    playerCtx(player).hit(e, { damage: 1 });
    expect(seen.order).toEqual(['poker', 'dice']);
    expect(seen.crit).toBeCloseTo(0.25);
  });

  it('경과 닭 체력 배율을 손잡이에서 읽는다', () => {
    const { player } = simWorld({ spec: { act: 3, hpMul: 2.7 } });
    const ctx = playerCtx(player);
    expect(ctx.act).toBe(3);
    expect(ctx.hpMul).toBeCloseTo(2.7);
  });
});

describe('탄', () => {
  it('rehit 을 적은 탄은 그 간격으로 같은 닭을 다시 맞힌다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.tank', 60, 0);
    holdStill(e);
    const ctx = playerCtx(player);
    ctx.shoot({ proj: 'a.saw', x: 60, y: 0, angle: 0, speed: 0, damage: 1, life: 1.05, raw: true });
    runTicks(world, 70);
    const saw = e.maxHp - e.hp;
    expect(saw).toBeGreaterThanOrEqual(10);
    expect(saw).toBeLessThanOrEqual(11);
    const hp = e.hp;
    ctx.shoot({ proj: 'a.once', x: 60, y: 0, angle: 0, speed: 0, damage: 1, life: 1.05, raw: true });
    runTicks(world, 70);
    expect(hp - e.hp).toBe(1);
  });

  it('clearBullets 는 원 안에 있는 닭의 탄만 지우고, 다른 기기에도 알린다', () => {
    const { world, player } = simWorld();
    world.outbox.enabled = true;
    const shooter = spawnTestEnemy(world, 't.dummy', 400, 0);
    holdStill(shooter);
    const ectx = enemyCtx(world);
    for (let i = 0; i < 5; i++) ectx.shoot(shooter, { proj: 'a.eb', x: 100 + i * 10, y: 0, angle: Math.PI / 2, speed: 1, damage: 4 });
    ectx.shoot(shooter, { proj: 'a.eb', x: 600, y: 300, angle: 0, speed: 1, damage: 4 });
    const ctx = playerCtx(player);
    ctx.shoot({ proj: 'a.shot', x: 110, y: 0, angle: Math.PI / 2, speed: 1, damage: 1 });
    world.outbox.clear();
    expect(ctx.clearBullets(120, 0, 60)).toBe(5);
    expect(world.outbox.eatenBullets.length).toBe(5);
    expect(world.liveProjectiles).toBe(2);
    runTicks(world, 1);
    expect(world.projectiles.filter((s) => s.team === 1).length).toBe(1);
    expect(world.projectiles.filter((s) => s.team === 0).length).toBe(1);
  });
});

describe('닭', () => {
  it('막는 닭: 앞에서 온 타격은 들어가지 않고, 등 뒤와 상태이상의 피해는 들어간다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 'a.lid', 100, 0) as SimEnemy;
    holdStill(e);
    const ctx = playerCtx(player);
    // 밤손님은 (0, 0), 닭은 오른쪽에 서서 왼쪽(밤손님 쪽)을 본다
    e.facing = -1;
    ctx.hit(e, { damage: 30, raw: true, status: [{ id: 'burn', power: 5, duration: 2 }] });
    expect(e.hp).toBe(100);
    expect(e.data.hurts).toBeUndefined();
    expect(player.damageDealt).toBe(0);
    // 막혀도 상태이상은 걸린다 — 방패를 푸는 길이다
    expect(e.statuses.burn?.t ?? 0).toBeGreaterThan(0);
    damageEnemy(world, e, 7, 0, SRC_BURN, 'fire', false, 0, 0, null, 0, false);
    expect(e.hp).toBe(93);
    // 등을 보이면 맞는다
    e.facing = 1;
    ctx.hit(e, { damage: 30, raw: true });
    expect(e.hp).toBe(63);
    expect(e.data.hurts).toBe(2);
    // 한 방에 쓰러질 피해도 앞에서는 막는다
    e.facing = -1;
    ctx.hit(e, { damage: 9999, raw: true });
    expect(e.dead).toBe(false);
    // 전조 중에는 뚜껑을 든다
    e.anim = 'windup';
    ctx.hit(e, { damage: 10, raw: true });
    expect(e.hp).toBe(53);
  });

  it('손님 기기에서도 막힌 타격은 깎아 보이지 않고, 방장에서도 막힌다', () => {
    const spec = testSpec({ seed: 5, biomeId: 't.yard', nodeIndex: 0 });
    const host = new World({ seed: 5, isHost: true });
    const guest = new World({ seed: 5, isHost: false });
    host.outbox.enabled = true;
    guest.outbox.enabled = true;
    for (const [w, mine] of [
      [host, 0],
      [guest, 1],
    ] as Array<[World, number]>) {
      for (let slot = 0; slot < 2; slot++) w.addPlayer({ slot, name: `손님${slot + 1}`, charId: 't.char', local: slot === mine, metaMods: [], perks: [] });
      w.beginCombat(spec);
    }
    host.director!.done = true;
    const e = spawnTestEnemy(host, 'a.lid', 300, 0) as SimEnemy;
    holdStill(e);
    for (const n of host.outbox.enemySpawns) guest.spawnReplicaEnemy(n);
    host.outbox.clear();
    const r = guest.getEnemy(e.id)! as SimEnemy;
    const gp = guest.getPlayer(1)!;
    const side = Math.sign(gp.x - r.x) || -1;
    e.facing = r.facing = side as 1 | -1;
    host.applyPlayerState(guest.snapshotPlayer(1)!);
    playerCtx(gp).hit(r, { damage: 40, raw: true });
    expect(r.hp).toBe(100);
    host.applyRemoteHits(guest.outbox.hits);
    expect(e.hp).toBe(100);
    guest.outbox.clear();
    e.facing = r.facing = -side as 1 | -1;
    playerCtx(gp).hit(r, { damage: 40, raw: true });
    expect(r.hp).toBe(60);
    host.applyRemoteHits(guest.outbox.hits);
    expect(e.hp).toBe(60);
  });

  it('눈길 끌기: 정해 준 거리 안에서, 걸러 낸 닭은 빼고 끈다', () => {
    const { world, player } = simWorld();
    const flock = spawnTestFlock(world, [{ enemy: 'a.walker', count: 1 }, { enemy: 'a.walker', count: 1 }], 0, 420);
    const head = flock.find((e) => e.leader)! as SimEnemy;
    const tail = flock.find((e) => !e.leader)! as SimEnemy;
    const decoy = playerCtx(player).summon('a.decoy', 0, 840)!;
    expect(decoy).not.toBeNull();
    runTicks(world, 30);
    // 졸개는 260 을 넘는 거리에서도 허수에게 끌리고, 대장은 속지 않는다
    expect(tail.taunt).toBe(decoy);
    expect(head.taunt).toBeNull();
    expect(tail.y).toBeGreaterThan(head.y);
  });
});
