/**
 * 콘텐츠 1·2차 뒤 엔진 다듬기. 하나하나가 실제로 고친 결함이거나 새로 연 손잡이다.
 * 진짜 콘텐츠(@/content)를 등록하고 본다. 여기서만 쓰는 콘텐츠의 id 는 'pe.' 으로 시작한다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import type { SimEnemy, SimPlayer, SimProp } from '@/sim/internal';
import { hitProp } from '@/sim/projectiles';
import { defineBoss, defineCard, defineEnemy, defineProjectile, defineSkill, Weapons } from '@/sim/registry';
import { PATTERN_MAX, spawnBoss } from '@/sim/boss';
import { layEgg } from '@/sim/enemies';
import { applyStatus, BY_SELF, hurtPlayer } from '@/sim/damage';
import { dawnBreaks, ESCORT_FIRST } from '@/sim/director';
import { chickenHpMul } from '@/sim/run/scaling';
import { baseRunMods } from '@/sim/mods';
import { countFx, enemyCtx, giveCard, giveSkill, holdStill, spawnTestFlock, input, killAll, makeTestWorld, placeTestProp, playerCtx, runTicks, spawnTestEnemy, upgradeWeapon } from '@/sim/testkit';
import { DT } from '@/sim/types';
import { SUIT_COLOR } from '@/render/palette';
import { STOOD_TEXT } from '@/content/sets/_stood';
import type { HurtKind } from '@/sim/types';
import type { World } from '@/sim';

/** 쏘기를 누른 채 틱을 돌리다가 밤손님의 탄이 처음 나온 틱에 멈춘다. 그 틱 수를 돌려준다 */
function untilFirstShot(world: World, aim: number, max = 240): number {
  let ticks = 0;
  for (; ticks < max; ticks++) {
    const before = world.projectiles.filter((p) => p.team === 0).length;
    runTicks(world, 1, { fire: true, aim });
    const shots = world.projectiles.filter((p) => p.team === 0).length;
    if (shots > before) return ticks + 1;
  }
  throw new Error('탄이 나오지 않았다');
}

describe('1. 바싹 붙은 닭도 곧은 탄에 맞는다 (총구 안쪽)', () => {
  it('새총: 밤손님 (0,0) 에 붙은 불티(반지름 8, (0,1))가 첫 발이 나온 틱에 맞는다', () => {
    const { world, player } = makeTestWorld({ weaponId: 'saechong' });
    const e = spawnTestEnemy(world, 'bulti', player.x, player.y + 1) as SimEnemy;
    expect(e.radius).toBe(8);
    holdStill(e);
    e.maxHp = e.hp = 1e6;
    untilFirstShot(world, Math.PI / 2);
    expect(e.hp).toBeLessThan(1e6);
  });

  it('새총: 붙은 불티를 5초 쏘면 쓰러진다', () => {
    const { world, player } = makeTestWorld({ weaponId: 'saechong' });
    const e = spawnTestEnemy(world, 'bulti', player.x, player.y + 1) as SimEnemy;
    holdStill(e);
    runTicks(world, 300, { fire: true, aim: Math.PI / 2 }, () => e.dead);
    expect(e.dead).toBe(true);
  });

  it('나란히 나가는 두 알(3단계 셋째 발)이 비스듬히 붙은 닭을 둘 다 맞힌다', () => {
    const { world, player } = makeTestWorld({ weaponId: 'saechong' });
    upgradeWeapon(player);
    upgradeWeapon(player);
    player.weapon.shots = 2;
    const e = spawnTestEnemy(world, 'bulti', player.x + 7, player.y + 7) as SimEnemy;
    holdStill(e);
    e.maxHp = e.hp = 1e6;
    untilFirstShot(world, Math.PI / 4);
    const pebbles = world.projectiles.filter((p) => p.team === 0 && p.defId === 'p.pebble');
    expect(pebbles.length).toBe(2);
    for (const p of pebbles) expect(p.hitIds).toContain(e.id);
  });

  it('등 뒤의 닭은 총구 길에 맞지 않는다', () => {
    const { world, player } = makeTestWorld({ weaponId: 'saechong' });
    const e = spawnTestEnemy(world, 'bulti', player.x, player.y + 14) as SimEnemy;
    holdStill(e);
    e.maxHp = e.hp = 1e6;
    untilFirstShot(world, -Math.PI / 2);
    runTicks(world, 1, { fire: false, aim: -Math.PI / 2 });
    expect(e.hp).toBe(1e6);
  });

  it('총구에서 나가는 연장은 전부 붙은 닭을 2초 안에 맞힌다 (모아 쏘는 것은 1초 모아 놓는다)', () => {
    // 던지는 연장(떨어질 자리를 겨눈다)과 총구에서 줄을 긋는 거문고는 여기서 보지 않는다
    const LOBS = new Set(['deungjan', 'horibyeong', 'meokmul', 'tteokme', 'geomungo']);
    const missed: string[] = [];
    for (const id of Weapons.ids()) {
      if (LOBS.has(id)) continue;
      const charge = Weapons.get(id).mode === 'charge';
      const { world, player } = makeTestWorld({ weaponId: id });
      const e = spawnTestEnemy(world, 'bulti', player.x, player.y + 1) as SimEnemy;
      holdStill(e);
      e.maxHp = e.hp = 1e6;
      runTicks(world, 120, (t) => [input({ fire: !charge || t % 70 < 60, aim: Math.PI / 2 })], () => e.hp < 1e6);
      if (e.hp >= 1e6) missed.push(id);
    }
    expect(missed).toEqual([]);
  });
});

// ── 2. 닭 쪽 손잡이: 몸짓 붙들기 · 바라보는 쪽 잠그기 · 장판 걷기 · 던진 탄의 낙하 전조 ──────────────

const PE_LOOK = { body: 'hen' as const, size: 28, palette: { body: '#c8b79a' } };
const T = (ko: string): { ko: string } => ({ ko });

/** onTick 에서 한 번(처음 틱) 몸짓을 붙든다. data.pe_mode: 1 = holdAnim, 2 = setAnim 을 틱마다(예전 방식) */
defineEnemy({
  id: 'pe.crier',
  name: T('시험닭'),
  blurb: T('시험용.'),
  tier: 'fodder',
  look: PE_LOOK,
  hp: 100,
  speed: 60,
  radius: 12,
  touch: 0,
  xp: 1,
  move: { kind: 'chase' },
  onTick(e, ctx) {
    const d = e.data;
    if (d.pe_mode === 1 && d.pe_done !== 1) {
      d.pe_done = 1;
      ctx.holdAnim(e, 'crow', 1);
    } else if (d.pe_mode === 2) ctx.setAnim(e, 'crow');
  },
});

defineProjectile({ id: 'pe.lob', look: { shape: 'orb' }, radius: 6, motion: { kind: 'lob', airtime: 0.8 }, lobTell: 40 });
defineProjectile({ id: 'pe.lob.plain', look: { shape: 'orb' }, radius: 6, motion: { kind: 'lob', airtime: 0.8 } });

const tells = (world: World) => world.zones.filter((z) => !z.dead && z.team === 1 && z.visual === 'telegraph' && z.shape.kind === 'circle');

describe('2. 닭 쪽 손잡이', () => {
  it('holdAnim: 한 번 부르면 쫓아 걷는 동안에도 그 몸짓이 이어 돈다 (setAnim 을 틱마다 부르면 첫 그림에 멈춘다)', () => {
    const held = makeTestWorld();
    const a = spawnTestEnemy(held.world, 'pe.crier', 200, 0) as SimEnemy;
    a.data.pe_mode = 1;
    runTicks(held.world, 30);
    expect(a.anim).toBe('crow');
    expect(a.animT).toBeGreaterThan(0.45);
    expect(Math.hypot(a.x - 200, a.y)).toBeGreaterThan(10);
    // 1초가 지나면 다시 걷는다
    runTicks(held.world, 40);
    expect(a.anim).toBe('walk');

    const old = makeTestWorld();
    const b = spawnTestEnemy(old.world, 'pe.crier', 200, 0) as SimEnemy;
    b.data.pe_mode = 2;
    runTicks(old.world, 30);
    expect(b.anim).toBe('crow');
    expect(b.animT).toBeLessThan(0.05);
  });

  it('holdAnim: 공격의 전조와 기절이 앞선다. 기절이 풀리면 붙든 몸짓으로 돌아간다', () => {
    const { world, player } = makeTestWorld();
    const e = spawnTestEnemy(world, 'pe.crier', 200, 0) as SimEnemy;
    enemyCtx(world).setAnim(e, 'windup');
    enemyCtx(world).holdAnim(e, 'crow', 2);
    expect(e.anim).toBe('windup');
    enemyCtx(world).setAnim(e, 'walk');
    playerCtx(player).applyStatus(e, { id: 'stun', power: 1, duration: 0.5 });
    runTicks(world, 2);
    expect(e.anim).toBe('stun');
    runTicks(world, 40);
    expect(e.anim).toBe('crow');
  });

  it('lockFacing: 잠근 동안은 표적이 등 뒤로 가도 돌아서지 않고, 풀리면 돈다', () => {
    const { world, player } = makeTestWorld();
    const e = spawnTestEnemy(world, 'pe.crier', -100, 0) as SimEnemy;
    holdStill(e);
    runTicks(world, 2);
    expect(e.facing).toBe(1);
    enemyCtx(world).lockFacing(e, 0.5, -1);
    expect(e.facing).toBe(-1);
    runTicks(world, 20);
    expect(e.facing).toBe(-1);
    runTicks(world, 20);
    expect(e.facing).toBe(1);
    expect(player.x).toBeGreaterThan(e.x);
  });

  it('endZone: 닭의 장판을 바로 걷고, 함께하기 편지함에 id 를 싣는다. 받는 쪽은 endZoneById 로 걷는다', () => {
    const { world } = makeTestWorld();
    world.outbox.enabled = true;
    const ectx = enemyCtx(world);
    const z = ectx.zone(null, { x: 0, y: 0, shape: { kind: 'circle', r: 50 }, visual: 'fire', delay: 0.5, duration: 4, damage: 1 });
    const z2 = ectx.zone(null, { x: 0, y: 0, shape: { kind: 'circle', r: 50 }, visual: 'fire', delay: 0.5, duration: 4, damage: 1 });
    runTicks(world, 5);
    // 밤손님의 손잡이로는 닭의 장판을 걷지 못한다
    playerCtx(world.players[0]).endZone(z);
    expect(z.dead).toBe(false);
    ectx.endZone(z);
    ectx.endZone(z2.id);
    expect(z.dead).toBe(true);
    expect(z2.dead).toBe(true);
    expect(world.outbox.zoneEnds).toEqual([z.id, z2.id]);
    // 다른 기기의 복제본
    const other = makeTestWorld();
    const rz = enemyCtx(other.world).zone(null, { x: 0, y: 0, shape: { kind: 'circle', r: 50 }, visual: 'fire', delay: 0.5, duration: 4, damage: 1 });
    other.world.endZoneById(rz.id);
    expect(rz.dead).toBe(true);
  });

  it('endZone: 밤손님은 제 장판만 걷는다', () => {
    const { world, player } = makeTestWorld({ players: 2 });
    const mine = playerCtx(player).zone({ x: 0, y: 0, shape: { kind: 'circle', r: 50 }, visual: 'fire', duration: 4, damage: 1 });
    const theirs = playerCtx(world.players[1]).zone({ x: 0, y: 0, shape: { kind: 'circle', r: 50 }, visual: 'fire', duration: 4, damage: 1 });
    playerCtx(player).endZone(theirs);
    playerCtx(player).endZone(mine);
    expect(theirs.dead).toBe(false);
    expect(mine.dead).toBe(true);
  });

  it('lobTell: 던진 탄이 떨어질 자리에 체공 시간만큼 차오르는 전조 원이 깔린다. tell 0 이면 없고, airtime 은 한 발만 바꾼다', () => {
    const { world } = makeTestWorld();
    const ectx = enemyCtx(world);
    const e = spawnTestEnemy(world, 'pe.crier', -200, 0);
    holdStill(e);
    ectx.shoot(e, { proj: 'pe.lob', angle: 0, speed: 0, damage: 5, tx: 100, ty: 50 });
    let t = tells(world);
    expect(t.length).toBe(1);
    expect(t[0]!.x).toBe(100);
    expect(t[0]!.y).toBe(50);
    expect(t[0]!.delay).toBeCloseTo(0.8, 6);
    expect((t[0]!.shape as { r: number }).r).toBe(40);
    t[0]!.dead = true;

    ectx.shoot(e, { proj: 'pe.lob', angle: 0, speed: 0, damage: 5, tx: 100, ty: 50, tell: 0 });
    ectx.shoot(e, { proj: 'pe.lob.plain', angle: 0, speed: 0, damage: 5, tx: 100, ty: 50 });
    expect(tells(world).length).toBe(0);

    ectx.shoot(e, { proj: 'pe.lob.plain', angle: 0, speed: 0, damage: 5, tx: -50, ty: 0, tell: 30, airtime: 0.5 });
    t = tells(world);
    expect(t.length).toBe(1);
    expect(t[0]!.delay).toBeCloseTo(0.5, 6);
    const shot = world.projectiles.find((p) => p.team === 1 && p.defId === 'pe.lob.plain' && p.tx === -50)!;
    runTicks(world, Math.round(0.5 / DT) - 2);
    expect(shot.dead).toBe(false);
    runTicks(world, 3);
    expect(shot.dead).toBe(true);
    expect(shot.x).toBe(-50);
  });

  it('lobTell: 떨어지기 전에 탄이 걷히면 전조 원도 걷힌다. 쏜 닭이 쓰러져도 전조는 남는다', () => {
    const { world, player } = makeTestWorld();
    const ectx = enemyCtx(world);
    const e = spawnTestEnemy(world, 'pe.crier', -200, 0);
    holdStill(e);
    ectx.shoot(e, { proj: 'pe.lob', angle: 0, speed: 0, damage: 5, tx: 300, ty: 0 });
    ectx.shoot(e, { proj: 'pe.lob', angle: 0, speed: 0, damage: 5, tx: 0, ty: 300 });
    expect(tells(world).length).toBe(2);
    killAll(world);
    runTicks(world, 2);
    expect(tells(world).length).toBe(2);
    // 탄은 아직 던진 닭 곁에 있다: 그 둘레를 걷는다
    const shot = world.projectiles.find((p) => p.team === 1 && p.ty === 300)!;
    playerCtx(player).clearBullets(shot.x, shot.y, 1);
    const left = tells(world);
    expect(left.length).toBe(1);
    expect(left[0]!.x).toBe(300);
  });
});

defineBoss({
  id: 'pe.boss',
  name: T('시험 우두머리'),
  title: T('시험의 문지기'),
  act: 1,
  look: { ...PE_LOOK, size: 120 },
  hp: 1000,
  speed: 60,
  radius: 40,
  touch: 0,
  bar: { paper: '#eee', ink: '#a00', seal: '시', edge: 'ink' },
  phases: [
    {
      until: 0.5,
      patterns: [
        {
          id: 'toss',
          *run(ctx) {
            const b = ctx.boss;
            ctx.zone(b, { x: b.x, y: b.y + 200, shape: { kind: 'circle', r: 30 }, visual: 'telegraph', delay: 3, duration: 0, damage: 5 });
            ctx.shoot(b, { proj: 'pe.lob.plain', angle: 0, speed: 0, damage: 5, tx: b.x + 200, ty: b.y, tell: 44, airtime: 2 });
            yield 5;
          },
        },
      ],
      rest: [0.1, 0.1],
      move: { kind: 'static' },
    },
    { until: 0, patterns: [{ id: 'idle', *run() { yield 1; } }], rest: [0.2, 0.3], move: { kind: 'static' } },
  ],
  intro: [T('시험이 시작된다.')],
  blurb: T('시험용 우두머리다.'),
});

describe('2. 던진 탄의 낙하 전조와 우두머리의 단계', () => {
  it('단계가 바뀌면 우두머리의 장판은 걷히지만, 날아가는 탄의 낙하 전조는 남는다', () => {
    const { world } = makeTestWorld();
    const b = spawnBoss(world, 'pe.boss', 0, -200);
    runTicks(world, 180, {}, () => tells(world).length >= 2);
    const lob = tells(world).find((z) => (z.shape as { r: number }).r === 44)!;
    const own = tells(world).find((z) => (z.shape as { r: number }).r === 30)!;
    expect(lob.ownerId).toBe(b.id);
    b.hp = b.maxHp * 0.4;
    runTicks(world, 2);
    expect(b.boss!.phase).toBe(1);
    expect(own.dead).toBe(true);
    expect(lob.dead).toBe(false);
  });
});

describe('3. 화상·독의 틱은 맞은 번쩍임을 켜지 않는다', () => {
  it('화상 틱: 체력은 줄고 flashT 는 0 그대로, 옅은 dotT 만 켜진다. 직접 맞으면 flashT 가 켜진다', () => {
    const { world, player } = makeTestWorld();
    const e = spawnTestEnemy(world, 'pe.crier', 200, 0) as SimEnemy;
    holdStill(e);
    const ctx = playerCtx(player);
    ctx.applyStatus(e, { id: 'burn', power: 10, duration: 3 });
    ctx.applyStatus(spawnTestEnemy(world, 'pe.crier', 260, 0), { id: 'poison', power: 10, duration: 3 });
    const hp0 = e.hp;
    let ticked = 0;
    let flashed = 0;
    for (let i = 0; i < 60; i++) {
      const before = e.hp;
      runTicks(world, 1);
      if (e.hp < before) {
        ticked++;
        if (e.flashT > 0) flashed++;
        expect(e.dotT).toBeGreaterThan(0);
      }
    }
    expect(e.hp).toBeLessThan(hp0);
    expect(ticked).toBeGreaterThanOrEqual(3);
    expect(flashed).toBe(0);
    const poisoned = world.enemies.find((o) => o !== e && o.defId === 'pe.crier')!;
    expect(poisoned.hp).toBeLessThan(poisoned.maxHp);
    expect(poisoned.flashT).toBe(0);
    ctx.hit(e, { damage: 1 });
    expect(e.flashT).toBeGreaterThan(0);
  });
});

describe('4. 터진 소품이 남긴 불이 닭도 태운다 (burst.zone.enemyDamage)', () => {
  it('기름통: 터진 뒤 불 안에 들어온 닭은 틱(0.5초)마다 6 × 닭 체력 배율을 맞고, 쓰러지면 통을 깬 밤손님이 잡은 것이다', () => {
    const slots: number[] = [];
    const { world, log } = makeTestWorld({ players: 2, spec: { hpMul: 2 }, hooks: { kill: (ev, slot) => { log.kills.push(ev); slots.push(slot); } } });
    const barrel = placeTestProp(world, 'gireumtong', 300, 0);
    hitProp(world, barrel as SimProp, Infinity, 1);
    // 터짐과 화상을 피해 0.6초 뒤에 불 안으로 들어온다: 맞는 것은 남은 불뿐이다
    runTicks(world, 36);
    const e = spawnTestEnemy(world, 'pe.crier', 320, 10) as SimEnemy;
    holdStill(e);
    const hp0 = e.hp;
    runTicks(world, 60);
    const lost = hp0 - e.hp;
    expect(lost % 12).toBeCloseTo(0, 6);
    expect(lost).toBeGreaterThanOrEqual(24);
    expect(lost).toBeLessThanOrEqual(36);
    expect(e.statuses.burn === undefined || (e.statuses.burn.t ?? 0) <= 0).toBe(true);
    // 쓰러지는 것까지
    e.hp = 5;
    runTicks(world, 40);
    expect(e.dead).toBe(true);
    const k = log.kills.find((ev) => ev.enemyId === e.id)!;
    expect(k.source).toEqual({ kind: 'env', id: 'gireumtong' });
    expect(slots[log.kills.indexOf(k)]).toBe(1);
  });

  it('enemyDamage 를 적지 않은 터짐 장판은 예전처럼 밤손님만 맞는다', () => {
    const { world } = makeTestWorld();
    const z = enemyCtx(world).zone(null, { x: 300, y: 0, shape: { kind: 'circle', r: 80 }, visual: 'fire', delay: 0.45, duration: 3, tick: 0.5, damage: 4 });
    const e = spawnTestEnemy(world, 'pe.crier', 300, 0) as SimEnemy;
    holdStill(e);
    runTicks(world, 220);
    expect(z.dead).toBe(true);
    expect(e.hp).toBe(e.maxHp);
  });
});

/** 다 울기 전에 무늬의 시간(PATTERN_MAX)이 다 되는 우두머리 */
defineBoss({
  id: 'pe.longcrow',
  name: T('긴 울음'),
  title: T('시험의 문지기'),
  act: 1,
  look: { ...PE_LOOK, size: 120 },
  hp: 1e6,
  speed: 0,
  radius: 40,
  touch: 0,
  bar: { paper: '#eee', ink: '#a00', seal: '시', edge: 'ink' },
  phases: [
    {
      until: 0,
      patterns: [
        {
          id: 'longcrow',
          *run(ctx) {
            yield* ctx.crow({ charge: 100, damage: 0, cut: 99 });
          },
        },
      ],
      rest: [0.1, 0.1],
      move: { kind: 'static' },
    },
  ],
  intro: [T('운다.')],
  blurb: T('시험용 우두머리다.'),
});

/** 받은 피해를 고칠 때 넘어온 것을 적어 두는 패 */
const hurtSeen: Array<{ kind: HurtKind; through: boolean }> = [];
defineCard({
  id: 'pe.hurtlog',
  name: T('시험 패'),
  desc: T('받는 피해를 적는다.'),
  suit: 'shadow',
  rank: 'pi',
  icon: { motif: 'test' },
  special: true,
  hooks: {
    modifyHurt(_ctx, damage, _attackerId, kind, through) {
      hurtSeen.push({ kind, through });
      return damage;
    },
  },
});

/** 친 닭과 다른 닭을 하나 더 쓰러뜨리는 패 (훅 안에서 다시 친다) */
defineCard({
  id: 'pe.echo',
  name: T('시험 메아리'),
  desc: T('맞히면 옆의 닭을 하나 쓰러뜨린다.'),
  suit: 'shadow',
  rank: 'pi',
  icon: { motif: 'test' },
  special: true,
  hooks: {
    onHit(ctx, ev) {
      const other = ctx.world.enemies.find((o) => !o.dead && o !== ev.target);
      if (other) ctx.hit(other, { damage: 1e9, raw: true });
    },
  },
});

describe('5. modifyHurt 의 through · ctx.hitKilled · 방향 있는 불티', () => {
  it('modifyHurt 다섯째 값: 거짓 새벽(무적·방어를 건너뛰는 피해)은 true, 닭의 탄·몸통은 false', () => {
    hurtSeen.length = 0;
    const { world, player } = makeTestWorld();
    giveCard(player, 'pe.hurtlog');
    const p = player as SimPlayer;
    dawnBreaks(world);
    p.iframes = 0;
    hurtPlayer(world, p, 5, -1, null, p.x + 1, p.y, null, false, 'bullet');
    p.iframes = 0;
    hurtPlayer(world, p, 5, -1, null, p.x + 1, p.y, null, false, 'touch');
    expect(hurtSeen).toEqual([
      { kind: 'dawn', through: true },
      { kind: 'bullet', through: false },
      { kind: 'touch', through: false },
    ]);
  });

  it('hitKilled: 쓰러뜨린 타격이면 true, 버틴 닭·이미 쓰러진 닭이면 false. hit 은 예전처럼 아무것도 돌려주지 않는다', () => {
    const { world, player } = makeTestWorld();
    const ctx = playerCtx(player);
    const e = spawnTestEnemy(world, 'pe.crier', 200, 0) as SimEnemy;
    holdStill(e);
    e.maxHp = e.hp = 100;
    expect(ctx.hit(e, { damage: 10, raw: true })).toBeUndefined();
    expect(ctx.hitKilled(e, { damage: 10, raw: true })).toBe(false);
    expect(e.hp).toBe(80);
    expect(ctx.hitKilled(e, { damage: 500, raw: true })).toBe(true);
    expect(e.dead).toBe(true);
    expect(ctx.hitKilled(e, { damage: 500, raw: true })).toBe(false);
  });

  it('hitKilled: 우두머리는 단계의 바닥에 걸리면 false, 마지막 단계에서 쓰러지는 연출에 들어가면 true', () => {
    const { world, player } = makeTestWorld();
    const ctx = playerCtx(player);
    const b = spawnBoss(world, 'pe.boss', 0, -200) as SimEnemy;
    runTicks(world, 1);
    expect(ctx.hitKilled(b, { damage: 1e7, raw: true })).toBe(false);
    expect(b.hp).toBeGreaterThan(0);
    let got = false;
    for (let i = 0; i < 20 && !got; i++) {
      runTicks(world, 30);
      got = ctx.hitKilled(b, { damage: 1e7, raw: true });
    }
    expect(got).toBe(true);
    expect(b.hp).toBeLessThanOrEqual(0);
  });

  it('hitKilled: 훅 안에서 다른 닭을 쓰러뜨려도 돌려받는 것은 제 타격의 결과다', () => {
    const { world, player } = makeTestWorld();
    giveCard(player, 'pe.echo');
    const big = spawnTestEnemy(world, 'pe.crier', 200, 0) as SimEnemy;
    const small = spawnTestEnemy(world, 'pe.crier', 260, 0) as SimEnemy;
    holdStill(big);
    holdStill(small);
    big.maxHp = big.hp = 1e6;
    expect(playerCtx(player).hitKilled(big, { damage: 10, raw: true })).toBe(false);
    expect(small.dead).toBe(true);
  });
});

describe('9. testkit placeTestProp', () => {
  it('소품을 그 자리에 세운다: 탄을 막고, 부서지는 것이면 breakables 에 센다', () => {
    const { world, player } = makeTestWorld();
    expect(world.props.length).toBe(0);
    const jar = placeTestProp(world, 'gireumtong', 200, 0);
    expect(world.props).toContain(jar);
    expect(world.breakables).toBe(1);
    expect(jar.hp).toBe(14);
    const shot = playerCtx(player).shoot({ proj: 'p.pebble', x: 0, y: 0, angle: 0, speed: 600, damage: 7, life: 2, raw: true })!;
    runTicks(world, 30);
    expect(shot.dead).toBe(true);
    expect(shot.x).toBeLessThan(200);
    expect(jar.hp).toBe(7);
  });
});

/** 한 우물의 메아리가 셈을 두 번 하는지 보는 재주 */
const echoSeen: boolean[] = [];
const PE_LEVELS = [{ desc: T('둘') }, { desc: T('셋') }, { desc: T('넷') }, { desc: T('다섯') }] as [
  { desc: { ko: string } },
  { desc: { ko: string } },
  { desc: { ko: string } },
  { desc: { ko: string } },
];
defineSkill({
  id: 'pe.side',
  name: T('시험 재주'),
  desc: T('돈과 셈과 재사용을 건드린다.'),
  element: 'moon',
  icon: { motif: 'test' },
  cooldown: 4,
  levels: PE_LEVELS,
  cast(ctx) {
    echoSeen.push(ctx.echo);
    ctx.addCoins(2);
    ctx.count('pe.cast');
    ctx.refundSelf(1);
    ctx.refund(0.5);
  },
});

describe('10. 엔진 다듬기 목록', () => {
  it('한 우물(skillEcho): 메아리 cast 는 ctx.echo 가 켜지고, 돈 · 셈 · 재사용 돌려받기를 두 번 하지 않는다', () => {
    echoSeen.length = 0;
    const mods = baseRunMods();
    mods.flags.skillEcho = true;
    const { world, player, log } = makeTestWorld({ spec: { mods } });
    giveSkill(player, 'pe.side');
    holdStill(spawnTestEnemy(world, 'pe.crier', 600, 0));
    runTicks(world, 120, undefined, () => echoSeen.length > 0);
    const cd0 = player.skills[0]!.cd;
    runTicks(world, 30);
    expect(echoSeen).toEqual([false, true]);
    expect(log.coins).toBe(2);
    expect(log.counters['pe.cast']).toBe(1);
    // 첫 cast 의 돌려받기(1 + 0.5초)뿐: 메아리 뒤로는 흐른 시간만큼만 줄었다
    expect(player.skills[0]!.cd).toBeCloseTo(cd0 - 30 * DT, 6);
  });

  it('두 대장(twoLeaders): 찬탈은 대(代)로 센다. 짝 대장을 둘 다 잡아도 한 대라 낟알 배율과 max:usurpChain 이 부풀지 않는다', () => {
    const mods = baseRunMods();
    mods.flags.twoLeaders = true;
    const { world, player, log } = makeTestWorld({ spec: { mods } });
    const f = spawnTestFlock(world, [{ enemy: 'pe.crier', count: 5 }], 400, 0) as SimEnemy[];
    for (const e of f) holdStill(e);
    expect(f.map((e) => e.leader)).toEqual([true, true, false, false, false]);
    const ctx = playerCtx(player);
    const wait = (): void => {
      runTicks(world, 120);
    };
    ctx.hit(f[1]!, { damage: 1e9, raw: true });
    wait();
    // 빈 자리를 서열 2 가 채운다: 2대
    expect(f[2]!.leader).toBe(true);
    ctx.hit(f[0]!, { damage: 1e9, raw: true });
    wait();
    ctx.hit(f[2]!, { damage: 1e9, raw: true });
    wait();
    expect(log.kills.map((k) => k.usurp)).toEqual([1, 1, 2]);
    expect(log.counters['max:usurpChain']).toBe(2);
    // 대장을 잡은 수는 그대로 센다
    expect(log.counters.usurps).toBe(3);
  });

  it('기절 틈: 닭이 제풀에 걸린 기절(벽에 들이받음 · 대장을 잃음, BY_SELF)은 틈을 세우지 않고, 틈 동안에도 막히지 않는다', () => {
    const { world, player } = makeTestWorld();
    const ctx = playerCtx(player);
    const e = spawnTestEnemy(world, 'pe.crier', 300, 0, { elite: true }) as SimEnemy;
    holdStill(e);
    applyStatus(world, e, 'stun', 1, 0.6, 0, BY_SELF);
    runTicks(world, 40);
    expect(e.statuses.stun!.t).toBeLessThanOrEqual(0);
    expect(e.lockImmune).toBe(0);
    // 곧바로 밤손님이 건 기절은 든다(버팀 표시 없이)
    world.fx.length = 0;
    ctx.applyStatus(e, { id: 'stun', power: 1, duration: 0.5 });
    expect(e.statuses.stun!.t).toBeGreaterThan(0);
    expect(countFx(world, 'resist')).toBe(0);
    // 밤손님의 기절이 풀리면 틈이 선다. 그동안 밤손님의 기절은 버티지만, 닭 쪽의 기절은 든다
    runTicks(world, 35);
    expect(e.lockImmune).toBeGreaterThan(0);
    ctx.applyStatus(e, { id: 'stun', power: 1, duration: 0.5 });
    expect(e.statuses.stun!.t).toBeLessThanOrEqual(0);
    expect(countFx(world, 'resist')).toBe(1);
    applyStatus(world, e, 'stun', 1, 0.6, 0, BY_SELF);
    expect(e.statuses.stun!.t).toBeGreaterThan(0);
  });

  it('우두머리의 무늬가 울음 도중에 시간 넘김으로 끊기면 울음도 조용히 거둔다(끊기 연출 · 셈은 없다)', () => {
    const { world, log } = makeTestWorld();
    const b = spawnBoss(world, 'pe.longcrow', 0, -200) as SimEnemy;
    runTicks(world, 240, {}, () => b.crowing);
    expect(b.crowing).toBe(true);
    world.fx.length = 0;
    runTicks(world, Math.round((PATTERN_MAX + 1) / DT), {}, () => !b.crowing);
    expect(b.crowing).toBe(false);
    expect(b.crow).toBe(0);
    expect(world.combat.dawn).toBe(0);
    expect(world.zones.some((z) => !z.dead && z.anchor === b && z.visual === 'telegraph')).toBe(false);
    expect(countFx(world, 'crowCut')).toBe(0);
    expect(log.counters.crowCuts).toBeUndefined();
  });

  it('대장이 하나인 무리는 예전과 같다: 1대, 2대, 3대', () => {
    const { world, player, log } = makeTestWorld();
    const f = spawnTestFlock(world, [{ enemy: 'pe.crier', count: 4 }], 400, 0) as SimEnemy[];
    for (const e of f) holdStill(e);
    const ctx = playerCtx(player);
    for (let i = 0; i < 3; i++) {
      const lead = f.find((e) => !e.dead && e.leader)!;
      ctx.hit(lead, { damage: 1e9, raw: true });
      runTicks(world, 120);
    }
    expect(log.kills.map((k) => k.usurp)).toEqual([1, 2, 3]);
  });
});

describe('10. 엔진 다듬기 목록 (알 · 소품)', () => {
  it('우두머리가 쓰러지며 쓸어 가는 닭 가운데 깨기 전의 알은 처치가 아니다: 껍데기만 흩고 낟알 · kill 이 없다', () => {
    const { world, player, log } = makeTestWorld();
    const b = spawnBoss(world, 'pe.boss', 0, -200) as SimEnemy;
    runTicks(world, 1);
    const egg = layEgg(world, b, 'pe.crier', 300, 200, 30)!;
    const stray = spawnTestEnemy(world, 'pe.crier', -300, 200) as SimEnemy;
    holdStill(stray);
    runTicks(world, 1);
    const ctx = playerCtx(player);
    let shells = 0;
    world.fx.length = 0;
    for (let i = 0; i < 40 && !b.dead; i++) {
      ctx.hit(b, { damage: 1e9, raw: true });
      runTicks(world, 30, {}, () => {
        shells += countFx(world, 'shell');
        world.fx.length = 0;
        return false;
      });
    }
    expect(b.dead).toBe(true);
    expect(egg.dead).toBe(true);
    // 껍데기는 한 번(알의 onDeath)만 흩는다
    expect(shells).toBe(1);
    expect(stray.dead).toBe(true);
    expect(log.kills.some((k) => k.enemyId === egg.id)).toBe(false);
    expect(log.kills.some((k) => k.enemyId === stray.id)).toBe(true);
    // 알의 자리에 새끼가 나오지 않는다
    expect(world.enemies.filter((e) => !e.dead).length).toBe(0);
  });

  it('소품의 터짐에 쓰러진 밤손님의 killedBy 는 그 소품의 id 다', () => {
    const { world, player, log } = makeTestWorld();
    const p = player as SimPlayer;
    const jar = placeTestProp(world, 'gireumtong', 30, 0) as SimProp;
    p.hp = 1;
    p.iframes = 0;
    hitProp(world, jar, Infinity, 0);
    runTicks(world, 60, {}, () => log.wiped);
    expect(log.wiped).toBe(true);
    expect(log.killedBy).toBe('gireumtong');
  });

  it('우두머리 호위의 체력은 그 경의 길목 3 닭 체력 배율이다(우두머리 싸움의 배율이 아니다)', () => {
    const mods = baseRunMods();
    mods.flags.bossEscort = true;
    const { world, player } = makeTestWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 'pe.boss', act: 2, hpMul: 7, mods } });
    (player as SimPlayer).iframes = 1e9;
    runTicks(world, Math.round(ESCORT_FIRST / DT) + 2);
    const members = [...world.director!.escorts].flatMap((f) => f.members).filter((e) => !e.leader && !e.elite && e.promotions === 0);
    expect(members.length).toBeGreaterThan(0);
    const want = chickenHpMul(2, 3, mods, 1);
    expect(want).not.toBeCloseTo(7, 1);
    for (const e of members) expect(e.maxHp / e.def.hp).toBeCloseTo(want, 6);
  });
});

/** 피해 0 의 터짐으로 깨어나는 시계를 쓰는 닭(예전 알)과, quiet 로 조용히 깨어나는 닭 */
for (const quiet of [false, true]) {
  defineEnemy({
    id: quiet ? 'pe.egg.quiet' : 'pe.egg.loud',
    name: T('시험 알'),
    blurb: T('시험용 알이다.'),
    tier: 'fodder',
    look: PE_LOOK,
    hp: 10,
    speed: 0,
    radius: 10,
    touch: 0,
    xp: 0,
    move: { kind: 'static' },
    noLeader: true,
    quietDeath: true,
    attacks: [{ kind: 'burst', cooldown: 99, range: [0, 99999], windup: 0.4, fuse: 0.3, radius: 60, damage: 0, warmup: 0, quiet }],
    onDeath(e, ctx) {
      ctx.fx('shell', e.x, e.y, { n: 5 });
      ctx.spawn('pe.crier', e.x, e.y);
    },
  });
}

describe('14. 알이 조용히 깨어나는 길 · summonFlock 이 무리를 돌려준다', () => {
  it("burst 의 quiet: 전조 원은 그대로 차오르고, 다 차면 'explode' 없이 쓰러져 onDeath 가 새끼를 낸다. 피해 0 의 터짐은 '흘렸다' 도 modifyHurt 도 부르지 않는다", () => {
    for (const quiet of [false, true]) {
      hurtSeen.length = 0;
      const { world, player } = makeTestWorld();
      giveCard(player, 'pe.hurtlog');
      (player as SimPlayer).stats.setMods('test', [{ stat: 'evade', add: 0.6 }]);
      // 싸움 첫 1초의 무적이 남아 있으면 hurtPlayer 가 그 앞에서 돌아가 피해 0 의 길을 보지 못한다
      (player as SimPlayer).iframes = 0;
      const egg = spawnTestEnemy(world, quiet ? 'pe.egg.quiet' : 'pe.egg.loud', 10, 0, { spawnT: 0 }) as SimEnemy;
      world.fx.length = 0;
      let teles = 0;
      runTicks(world, 90, {}, () => {
        if (world.zones.some((z) => !z.dead && z.visual === 'telegraph')) teles++;
        return egg.dead;
      });
      expect(egg.dead).toBe(true);
      expect(teles).toBeGreaterThan(10);
      expect(countFx(world, 'explode')).toBe(quiet ? 0 : 1);
      expect(countFx(world, 'shell')).toBe(1);
      expect(countFx(world, 'text')).toBe(0);
      expect(hurtSeen).toEqual([]);
      expect(world.enemies.some((e) => !e.dead && e.defId === 'pe.crier')).toBe(true);
    }
  });

  it('expire: onDeath 는 불리고 kill 연출 · 낟알 · 처치가 없다. 우두머리에는 듣지 않는다', () => {
    const { world, log } = makeTestWorld();
    const egg = spawnTestEnemy(world, 'pe.egg.quiet', 200, 0) as SimEnemy;
    runTicks(world, 1);
    world.fx.length = 0;
    enemyCtx(world).expire(egg);
    expect(egg.dead).toBe(true);
    expect(world.enemyById.has(egg.id)).toBe(false);
    expect(countFx(world, 'kill') + countFx(world, 'killBig') + countFx(world, 'explode')).toBe(0);
    expect(countFx(world, 'shell')).toBe(1);
    expect(log.kills.length).toBe(0);
    runTicks(world, 2);
    expect(log.xp).toBe(0);
    expect(world.enemies.some((e) => !e.dead && e.defId === 'pe.crier')).toBe(true);
    const b = spawnBoss(world, 'pe.boss', 0, -200);
    enemyCtx(world).expire(b);
    expect(b.dead).toBe(false);
  });

  it('expire: 대장이 빠지면 무리는 굳지 않고 다음 서열이 물려받는다', () => {
    const { world } = makeTestWorld();
    const f = spawnTestFlock(world, [{ enemy: 'pe.crier', count: 3 }], 400, 0) as SimEnemy[];
    world.fx.length = 0;
    enemyCtx(world).expire(f[0]!);
    expect(countFx(world, 'leaderDown')).toBe(0);
    expect(f[1]!.statuses.stun?.t ?? 0).toBe(0);
    runTicks(world, 120);
    expect(f[1]!.leader).toBe(true);
  });

  it('hatchNow: 엔진이 낳은 알을 바로 깨운다. 알이 아니면 아무 일도 없다', () => {
    const { world } = makeTestWorld();
    const egg = layEgg(world, null, 'pe.crier', 200, 0, 30)!;
    const other = spawnTestEnemy(world, 'pe.crier', -200, 0) as SimEnemy;
    world.fx.length = 0;
    enemyCtx(world).hatchNow(egg);
    enemyCtx(world).hatchNow(other);
    expect(egg.dead).toBe(true);
    expect(other.dead).toBe(false);
    expect(countFx(world, 'shell')).toBe(1);
    expect(world.enemies.filter((e) => !e.dead && e.defId === 'pe.crier').length).toBe(2);
  });

  it('summonFlock: 불려 나온 닭을 서열 순으로 돌려준다', () => {
    const { world } = makeTestWorld();
    const b = spawnBoss(world, 'pe.boss', 0, -200) as SimEnemy;
    const got = b.bossRun!.ctx.summonFlock([{ enemy: 'pe.crier', count: 3 }], { x: 300, y: 0, r: 0 });
    expect(got.length).toBe(3);
    expect(got[0]!.leader).toBe(true);
    expect(new Set(got.map((e) => e.flockId)).size).toBe(1);
    expect(got[0]!.flockId).toBeGreaterThanOrEqual(0);
  });
});

describe('13. 족보가 선 알림은 한 곳(src/content/sets/_stood.ts)에서 낸다', () => {
  it('기운 족보 파일은 저마다 알림을 베껴 두지 않고, 이름 글은 한 치수 크게 뜬다', () => {
    const files = import.meta.glob('../../src/content/sets/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const own = Object.keys(files).filter((f) => !/\/_[^/]*$/.test(f) && /function stood\(/.test(files[f]!));
    expect(own).toEqual([]);
    const shared = Object.keys(files).filter((f) => !/\/_[^/]*$/.test(f) && /from '\.\/_(stood|ireum)'/.test(files[f]!));
    expect(shared.length).toBe(24);

    const { world, player } = makeTestWorld({});
    runTicks(world, 30);
    for (let i = 0; i < 3; i++) giveCard(player, 'maeunyeongi');
    expect(player.sets).toContain('heundeulgi');
    world.fx.length = 0;
    runTicks(world, 1);
    const name = world.fx.filter((f) => f.kind === 'text' && f.str === '흔들기');
    expect(name.length).toBe(1);
    expect(name[0]!.s).toBe(STOOD_TEXT);
    expect(name[0]!.id).toBe(player.slot);
    expect(world.fx.filter((f) => f.kind === 'ring').map((f) => [f.s, f.c])).toEqual([[140, SUIT_COLOR.fire]]);
    expect(world.fx.filter((f) => f.kind === 'sfx').map((f) => f.str)).toEqual(['bak']);
    // 알림은 한 번
    world.fx.length = 0;
    runTicks(world, 30);
    expect(world.fx.filter((f) => f.kind === 'text' && f.str === '흔들기')).toEqual([]);
  });
});
