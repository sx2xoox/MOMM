/**
 * docs/CONTENT_GUIDE.md 만 보고 처음 만들어 본 콘텐츠(_follow)가 엔진 위에서 뜻대로 도는지 본다.
 * 게임 콘텐츠(@/content)는 싣지 않는다. _follow 의 것만 등록된 세상에서 돈다. id 는 전부 'follow-' 로 시작한다.
 */
import { describe, expect, it } from 'vitest';
import { freshSave } from '@/meta/defaults';
import { settle } from '@/meta/progress';
import { giveCard, giveSkill, upgradeWeapon } from '@/sim';
import { Bosses, Enemies, Weapons } from '@/sim/registry';
import { buildRunMods, isOpen, Run } from '@/sim/run';
import { countFx, holdStill, makeTestWorld, playerCtx, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { TestWorldOpts } from '@/sim/testkit';
import type { Player, Projectile, RunConfig, RunMods } from '@/sim/types';

// _follow 아래 파일을 전부 등록한다 (src/content 와 같은 방식)
import.meta.glob('./_follow/**/*.ts', { eager: true });

type World = ReturnType<typeof makeTestWorld>['world'];

/** 시험 세상: 너구리가 뒷골에 선다 */
function followWorld(over: TestWorldOpts = {}): ReturnType<typeof makeTestWorld> {
  return makeTestWorld({ charId: 'follow-neoguri', ...over, spec: { biomeId: 'follow-dwitgol', ...over.spec } });
}

/** 연장이 쏠 수 있을 때까지 기다렸다가 hold 틱 동안 모아 쏜다. 새로 나간 불살을 돌려준다 */
function chargeShot(world: World, player: Player, hold: number, aim = 0): Projectile[] {
  runTicks(world, 120, { fire: false, aim }, () => player.weapon.cd <= 0);
  const before = new Set(world.projectiles.map((p) => p.id));
  runTicks(world, hold, { fire: true, aim });
  runTicks(world, 1, { fire: false, aim });
  return world.projectiles.filter((p) => p.defId === 'follow-p.hwaseung' && !before.has(p.id));
}

describe('1. 모으는 연장: 화승총', () => {
  it('오래 모을수록 세고, 닭 세 마리를 꿰뚫는다', () => {
    const { world, player } = followWorld();
    // 운에 맡기는 치명타를 끈다
    player.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
    const tap = chargeShot(world, player, 2);
    expect(tap.length).toBe(1);
    // 0.15 아래로 떼도 0.15 로 쏜다
    expect(tap[0].damage).toBeCloseTo(10 * (1 + 2 * 0.15));
    const full = chargeShot(world, player, 90);
    expect(full.length).toBe(1);
    expect(full[0].damage).toBeCloseTo(30);
    expect(full[0].pierce).toBe(3);
    expect(player.weapon.shots).toBe(2);
    // 앞서 쏜 불살이 다 사라질 때까지 기다린다
    runTicks(world, 60, {}, () => world.projectiles.length === 0);

    // 한 줄로 선 닭 넷을 한 발이 다 꿰뚫는다
    const line = [150, 220, 290, 360].map((x) => spawnTestEnemy(world, 'follow-byeongari', x, 0, { hpMul: 100 }));
    for (const e of line) holdStill(e);
    chargeShot(world, player, 90);
    runTicks(world, 30);
    for (const e of line) expect(e.maxHp - e.hp).toBeCloseTo(30);
  });

  it('4단계부터 불살이 멎은 자리에 짧은 불이 남는다', () => {
    const { world, player } = followWorld();
    for (let i = 0; i < 2; i++) upgradeWeapon(player);
    chargeShot(world, player, 10);
    runTicks(world, 60);
    expect(world.zones.filter((z) => z.team === 0 && z.visual === 'fire').length).toBe(0);

    upgradeWeapon(player);
    expect(player.weapon.level).toBe(4);
    const [bolt] = chargeShot(world, player, 10);
    runTicks(world, 60, {}, () => bolt.dead);
    const fire = world.zones.filter((z) => z.team === 0 && z.visual === 'fire');
    expect(fire.length).toBe(1);
    expect(fire[0].shape).toEqual({ kind: 'circle', r: 48 });
    expect(Math.hypot(fire[0].x, fire[0].y)).toBeGreaterThan(600);
    runTicks(world, 100);
    expect(world.zones.filter((z) => z.team === 0 && z.visual === 'fire').length).toBe(0);
  });
});

describe('2. 알아서 나가는 재주: 투호', () => {
  it('가까운 졸개를 두고 대장닭 둘레에 살 셋을 꽂고, 살은 조금 뒤에 떨어진다', () => {
    const { world, player } = followWorld();
    const near = spawnTestEnemy(world, 'follow-byeongari', 120, 0, { hpMul: 50 });
    holdStill(near);
    const flock = spawnTestFlock(world, [{ enemy: 'follow-ssiamtak', count: 1 }, { enemy: 'follow-byeongari', count: 2 }], 0, 360);
    for (const e of flock) holdStill(e);
    const leader = flock[0];
    expect(leader.leader).toBe(true);
    giveSkill(player, 'follow-tuho');
    runTicks(world, 120, {}, () => world.zones.some((z) => z.team === 0));
    const strikes = world.zones.filter((z) => z.team === 0 && z.visual === 'slam');
    expect(strikes.length).toBe(3);
    for (const z of strikes) expect(Math.hypot(z.x - leader.x, z.y - leader.y)).toBeLessThan(70);
    expect(strikes.map((z) => z.delay).sort()).toEqual([0.6, 0.75, 0.9].map((d) => expect.closeTo(d, 5)));
    expect(leader.hp).toBe(leader.maxHp);
    runTicks(world, 60);
    expect(leader.hp).toBeLessThan(leader.maxHp);
    expect(near.hp).toBe(near.maxHp);
  });

  it('노릴 닭이 없으면 재사용을 돌려받아, 울음닭이 나오자마자 다시 던진다', () => {
    const { world, player } = followWorld();
    const plain = spawnTestEnemy(world, 'follow-byeongari', 120, 0, { hpMul: 50 });
    holdStill(plain);
    giveSkill(player, 'follow-tuho');
    runTicks(world, 90);
    expect(world.zones.length).toBe(0);
    expect(player.skills[0].cd).toBeLessThan(1);
    const crower = spawnTestEnemy(world, 'follow-mokcheongdak', -300, 0);
    runTicks(world, 300, {}, () => crower.crow > 0);
    expect(crower.anim).toBe('crow');
    const waited = runTicks(world, 120, {}, () => world.zones.some((z) => z.team === 0));
    expect(waited).toBeLessThan(120);
    for (const z of world.zones.filter((q) => q.team === 0)) expect(Math.hypot(z.x - crower.x, z.y - crower.y)).toBeLessThan(70);
  });
});

describe('3. 패', () => {
  it('찢긴 볏: 대장닭을 잡으면 6초 동안 피해 +20%', () => {
    const { world, player } = followWorld();
    giveCard(player, 'follow-jjitginbyeot');
    const flock = spawnTestFlock(world, [{ enemy: 'follow-ssiamtak', count: 1 }, { enemy: 'follow-byeongari', count: 2 }], 300, 0);
    for (const e of flock) holdStill(e);
    const ctx = playerCtx(player);
    // 졸개를 잡아서는 들지 않는다
    ctx.hit(flock[1], { damage: 1e6, raw: true });
    runTicks(world, 1);
    expect(player.stats.get('damage')).toBe(1);
    ctx.hit(flock[0], { damage: 1e6, raw: true });
    runTicks(world, 1);
    expect(player.stats.get('damage')).toBeCloseTo(1.2);
    runTicks(world, 5.8 * 60);
    expect(player.stats.get('damage')).toBeCloseTo(1.2);
    runTicks(world, 0.3 * 60);
    expect(player.stats.get('damage')).toBe(1);
  });

  it('천둥북: 다섯 번째 발에 벼락이 닭 셋을 건너뛴다', () => {
    const { world, player } = followWorld();
    giveCard(player, 'follow-cheondungbuk');
    // 불살이 지나가는 줄(y = 0)에서 비켜 세운다. 마지막 닭은 너무 멀어 닿지 않는다
    const chain = [0, 150, 300, 700].map((x) => spawnTestEnemy(world, 'follow-byeongari', x, 220, { hpMul: 100 }));
    for (const e of chain) holdStill(e);
    for (let i = 0; i < 4; i++) chargeShot(world, player, 2);
    expect(player.weapon.shots).toBe(4);
    expect(countFx(world, 'chain')).toBe(0);
    expect(chain.every((e) => e.hp === e.maxHp)).toBe(true);
    chargeShot(world, player, 2);
    expect(player.weapon.shots).toBe(5);
    expect(countFx(world, 'chain')).toBe(3);
    expect(chain.slice(0, 3).every((e) => e.hp < e.maxHp)).toBe(true);
    expect(chain[3].hp).toBe(chain[3].maxHp);
  });
});

describe('4. 족보: 천둥 사냥', () => {
  it('두 패를 다 쥐면 서고 재주 칸이 하나 는다', () => {
    const { player, log } = followWorld();
    expect(player.stats.get('skillSlots')).toBe(0);
    giveCard(player, 'follow-jjitginbyeot');
    expect(player.sets).not.toContain('follow-cheondungsanyang');
    giveCard(player, 'follow-cheondungbuk');
    expect(player.sets).toContain('follow-cheondungsanyang');
    expect(log.counters['set:follow-cheondungsanyang']).toBe(1);
    expect(player.stats.get('skillSlots')).toBe(1);
  });
});

describe('5. 닭', () => {
  it('솥뚜껑닭: 앞에서 맞힌 피해는 다섯에 하나만 들어간다', () => {
    const { world, player } = followWorld();
    player.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
    const e = spawnTestEnemy(world, 'follow-sotttukkeongdak', 200, 0, { hpMul: 10 });
    runTicks(world, 10);
    holdStill(e);
    expect(e.facing).toBe(-1);
    const ctx = playerCtx(player);
    let hp = e.hp;
    ctx.hit(e, { damage: 10 });
    expect(hp - e.hp).toBeCloseTo(2);
    // 등 뒤로 돌아가서 친다 (시험이라 자리를 옮겨 놓는다)
    player.x = e.x + 200;
    hp = e.hp;
    ctx.hit(e, { damage: 10 });
    expect(hp - e.hp).toBeCloseTo(10);
  });

  it('솥뚜껑닭: 바닥에 선을 그은 뒤에 들이받는다', () => {
    const { world, player } = followWorld();
    player.iframes = 0;
    const e = spawnTestEnemy(world, 'follow-sotttukkeongdak', 260, 0);
    runTicks(world, 300, {}, () => e.anim === 'windup');
    expect(e.anim).toBe('windup');
    const tele = world.zones.find((z) => z.team === 1 && z.visual === 'telegraph');
    expect(tele?.shape.kind).toBe('line');
    expect(player.damageTaken).toBe(0);
    const wait = runTicks(world, 120, {}, () => player.damageTaken > 0);
    expect(wait).toBeGreaterThanOrEqual(Math.floor(0.8 * 60));
    expect(player.damageTaken).toBeCloseTo(16);
  });

  it('씨암탉: 알을 낳고, 알은 2.5초 뒤 병아리로 깬다', () => {
    const { world, player } = followWorld();
    spawnTestEnemy(world, 'follow-ssiamtak', 300, 0);
    runTicks(world, 600, {}, () => world.enemies.some((e) => e.defId === 'follow-byeongari'));
    // 알은 나올 닭의 id 를 단 'egg' 몸이다. 0.2초 뒤부터 맞고, 체력은 나올 닭의 30% 다 (CONTENT_GUIDE 의 lay)
    const egg = world.enemies.find((e) => e.defId === 'follow-byeongari')!;
    expect(egg.def.look.body).toBe('egg');
    expect(egg.maxHp).toBeLessThan(Enemies.get('follow-byeongari').hp * 0.31 * world.hpMul + 1e-6);
    runTicks(world, 13);
    playerCtx(player).hit(egg, { damage: 1, raw: true });
    expect(egg.hp).toBeLessThan(egg.maxHp);
    // 깨어나는 시계는 맞기 시작한 뒤(0.2초)부터 돈다
    runTicks(world, Math.round(2.5 * 60) + 3);
    // 깬 알은 비키고 그 자리에 병아리가 나온다
    expect(egg.dead).toBe(true);
    const chick = world.enemies.find((e) => !e.dead && e.defId === 'follow-byeongari' && e.def.look.body !== 'egg' && Math.hypot(e.x - egg.x, e.y - egg.y) < 1);
    expect(chick).toBeDefined();
    // 낳은 수(알 포함)가 max(3) 에 이르면 더 낳지 않는다
    runTicks(world, 20 * 60);
    expect(world.enemies.filter((e) => !e.dead && e.defId === 'follow-byeongari').length).toBe(3);
  });
});

describe('6. 수식어: 돌보는', () => {
  it('1초마다 둘레의 다친 닭을 5%씩 낫게 하고, 저 자신과 먼 닭은 두지 않는다', () => {
    const { world, player } = followWorld();
    const healer = spawnTestEnemy(world, 'follow-ssiamtak', 300, 0, { affixes: ['follow-dolboneun'], hpMul: 10 });
    const near = spawnTestEnemy(world, 'follow-byeongari', 360, 0, { hpMul: 10 });
    const far = spawnTestEnemy(world, 'follow-byeongari', -300, 0, { hpMul: 10 });
    for (const e of [healer, near, far]) holdStill(e);
    const ctx = playerCtx(player);
    for (const e of [healer, near, far]) ctx.hit(e, { damage: 50, raw: true });
    const hp = [healer.hp, near.hp, far.hp];
    runTicks(world, 70);
    expect(near.hp).toBeCloseTo(hp[1] + near.maxHp * 0.05);
    expect(healer.hp).toBe(hp[0]);
    expect(far.hp).toBe(hp[2]);
  });
});

describe('7. 우두머리: 홰장군', () => {
  it('1단계에서 불씨를 뿌리고, 절반에서 멈췄다가 외치며 무리를 부르고 2단계로 넘어간다', () => {
    const { world, player } = followWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 'follow-hwaejanggun' } });
    player.iframes = 1e9;
    const boss = world.getEnemy(world.combat.bossId)!;
    expect(boss.defId).toBe('follow-hwaejanggun');
    runTicks(world, 600, {}, () => !boss.boss!.invuln);
    let bullets = 0;
    runTicks(world, 8 * 60, {}, () => {
      bullets = Math.max(bullets, world.projectiles.filter((p) => p.defId === 'follow-eb.bulssi').length);
      return false;
    });
    expect(bullets).toBeGreaterThan(0);
    playerCtx(player).hit(boss, { damage: 1e7, raw: true });
    expect(boss.hp).toBeCloseTo(boss.maxHp * 0.5);
    runTicks(world, 1);
    expect(boss.boss!.phase).toBe(1);
    expect(boss.boss!.invuln).toBe(true);
    // enter 는 단계가 바뀐 다음 틱에 시작한다
    expect(boss.boss!.bark).toBeNull();
    runTicks(world, 1);
    expect(boss.boss!.bark?.ko).toBe('횃대에서 내려온 놈이 누구냐.');
    runTicks(world, 300, {}, () => !boss.boss!.invuln);
    expect(boss.boss!.invuln).toBe(false);
    expect(world.enemies.filter((e) => e.defId === 'follow-mokcheongdak').length).toBe(1);
    expect(world.enemies.filter((e) => e.defId === 'follow-byeongari').length).toBe(4);
    expect(Bosses.get('follow-hwaejanggun').bar).toEqual({ paper: '#d6c59c', ink: '#e2472b', seal: '홰', edge: 'ember' });
  });
});

describe('8. 사건: 빈 헛간', () => {
  const config: RunConfig = {
    seed: 'follow',
    mode: 'story',
    depth: 0,
    whims: [],
    players: [{ slot: 0, name: '시험', charId: 'follow-neoguri', local: true }],
    metaMods: [[]],
    perks: [[]],
    unlocked: [],
  };
  /** 첫 길목을 사건으로 바꿔 끼운 판. 등록된 사건이 헛간 하나라 헛간이 나온다 */
  function eventRun(seed: string): Run {
    const run = Run.create({ ...config, seed }, { seenStory: () => true });
    const node = run.choices()[0];
    node.kind = 'event';
    run.pickNode(node.id);
    const offer = run.offer;
    expect(offer?.kind === 'event' && offer.eventId).toBe('follow-heotgan');
    return run;
  }

  it('값: 엽전 12닢이 있어야 알을 사고, 사면 최대 체력이 는다', () => {
    const run = eventRun('follow');
    const p = run.world.players[0];
    expect(p.coins).toBe(0);
    expect(run.eventChoose(0)).toBe(false);
    p.coins = 20;
    const maxHp = p.maxHp;
    expect(run.eventChoose(0)).toBe(true);
    expect(p.coins).toBe(8);
    expect(p.maxHp).toBe(maxHp + 10);
  });

  it('운: 둥지를 뒤지면 판마다 엽전 20닢이나 체력 15% 가운데 하나가 든다', () => {
    const seen = new Set<string>();
    for (let s = 0; s < 12; s++) {
      const run = eventRun(`nest${s}`);
      const p = run.world.players[0];
      p.hp = p.maxHp;
      expect(run.eventChoose(1)).toBe(true);
      const done = run.offer;
      const gains = done?.kind === 'event' ? (done.gains ?? []) : [];
      expect(gains.length).toBe(1);
      seen.add(gains[0].type);
      if (gains[0].type === 'coins') expect(p.coins).toBe(20);
      else expect(p.hp).toBeCloseTo(p.maxHp * 0.85);
    }
    expect([...seen].sort()).toEqual(['coins', 'hurt']);
  });

  it('싸움: 짚더미를 걷어차면 사건을 닫은 뒤 싸움이 난다', () => {
    const run = eventRun('follow');
    expect(run.eventChoose(2)).toBe(true);
    const done = run.offer;
    expect(done?.kind === 'event' && done.gains).toEqual([{ type: 'fight', elite: false }]);
    expect(run.eventDone()).toBe(true);
    expect(run.phase).toBe('combat');
  });
});

describe('9. 업적과 변덕', () => {
  it('울음을 끊으면 엔진이 crowCuts 를 적는다', () => {
    const { world, player, log } = followWorld();
    const e = spawnTestEnemy(world, 'follow-mokcheongdak', 260, 0);
    runTicks(world, 300, {}, () => e.crow > 0);
    playerCtx(player).hit(e, { damage: 1e6, raw: true });
    runTicks(world, 1);
    expect(log.counters.crowCuts).toBe(1);
  });

  it('울음을 20번 끊으면 업적이 이루어지고 화승총이 풀린다', () => {
    const d = freshSave(0);
    expect(isOpen(Weapons.get('follow-hwaseung'), new Set())).toBe(false);
    d.counters.crowCuts = 19;
    expect(settle(d, 1).achievements).toEqual([]);
    d.counters.crowCuts = 20;
    const gains = settle(d, 2);
    expect(gains.achievements).toEqual(['follow-ach.mokcheong']);
    expect(gains.unlocks).toEqual(['follow-hwaseung']);
    expect(gains.feathers).toBe(25);
    expect(isOpen(Weapons.get('follow-hwaseung'), new Set(gains.unlocks))).toBe(true);
  });

  it('성급한 새벽: 울음이 1.4배 빨리 차고 깃털 배율이 붙는다', () => {
    const { mods, bounty } = buildRunMods(0, ['follow-seonggeuphan']);
    expect(mods.crowSpeed).toBeCloseTo(1.4);
    expect(bounty).toBeCloseTo(0.2);
    const crowAfter = (m: RunMods): number => {
      const { world } = followWorld({ spec: { mods: m } });
      const e = spawnTestEnemy(world, 'follow-mokcheongdak', 260, 0);
      runTicks(world, 300, {}, () => e.crow > 0);
      runTicks(world, 60);
      return e.crow;
    };
    expect(crowAfter(mods) / crowAfter(buildRunMods(0, []).mods)).toBeCloseTo(1.4, 2);
  });
});
