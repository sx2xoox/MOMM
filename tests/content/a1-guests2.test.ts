import '@/content';
import { describe, expect, it } from 'vitest';
import { hurtPlayer } from '@/sim/damage';
import { beginCrow } from '@/sim/enemies';
import type { SimEnemy, SimPlayer } from '@/sim/internal';
import { Allies, Characters, Projectiles } from '@/sim/registry';
import { countFx, holdStill, makeTestWorld, removeSkill, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { Ally, Enemy, Player } from '@/sim/types';
import type { World } from '@/sim/world';

/** 그 밤손님으로 선 작은 싸움. 시작 재주는 걷어 내서 밤손님 자신의 것만 보이게 한다 */
function guest(charId: string): { world: World; player: Player } {
  const t = makeTestWorld({ charId });
  const start = Characters.get(charId).startSkill;
  if (start !== undefined) removeSkill(t.player, start);
  return t;
}

/** 서 있기만 하는 과녁 닭(체력을 넉넉히) */
function dummy(world: World, x: number, y: number, id = 'amtak', hpMul = 20): Enemy {
  const e = spawnTestEnemy(world, id, x, y, { hpMul });
  holdStill(e);
  return e;
}

function stunned(e: Enemy): boolean {
  return (e.statuses.stun?.t ?? 0) > 0;
}

function lost(e: Enemy): number {
  return e.maxHp - e.hp;
}

function live(world: World, allyId: string): Ally[] {
  return world.allies.filter((a) => !a.dead && a.defId === allyId);
}

function traps(world: World): number {
  return world.projectiles.filter((p) => !p.dead && p.defId === 'p.trap').length;
}

/** 이 밤손님이 띄운 눈금 하나의 값 */
function gauge(p: Player, key: string): number | undefined {
  for (const [k, g] of Object.entries(p.gauges)) if (k.endsWith(`#${key}`)) return g.value;
  return undefined;
}

/** 엔진의 받는 피해 길(modifyHurt · onHurt 를 다 거친다). through 라 무적 · 방어는 건너뛴다 */
function hurt(world: World, p: Player, dmg: number): void {
  hurtPlayer(world, p as SimPlayer, dmg, -1, null, p.x, p.y, null, true, 'env');
}

describe('정의', () => {
  it.each([
    ['dokkaebi', 'buk', 'ttakjichigi', ['tteokme', 'malttuk', 'deungjan'], 'ach.satba'],
    ['neoguri', 'deungjan', 'paengichigi', ['horibyeong', 'kkwaenggwari', 'dambaetdae'], 'ach.samgyeong'],
    ['dukkeobi', 'meokmul', 'gonggi', ['solip', 'buchae', 'yeouguseul'], 'ach.bamjigi'],
    ['horangi', 'dambaetdae', 'bulkkonnori', ['dokkaebibul', 'godeureum', 'hwal'], 'ach.ilgopsonnim'],
  ])('%s 는 시작 연장 · 시작 재주 · 숙련 연장 셋 · 칭호 셋 · 잠금을 가진다', (id, weapon, skill, alts, unlock) => {
    const d = Characters.get(id);
    expect(d.weapon).toBe(weapon);
    expect(d.startSkill).toBe(skill);
    expect(d.altWeapons).toEqual(alts);
    expect(d.titles).toHaveLength(3);
    expect(d.unlock).toBe(unlock);
    const { player } = guest(id);
    expect(player.weapon.defId).toBe(weapon);
  });

  it('네 밤손님의 회피는 서로 다르다', () => {
    const dashes = ['dokkaebi', 'neoguri', 'dukkeobi', 'horangi'].map((id) => JSON.stringify(Characters.get(id).dash));
    expect(new Set(dashes).size).toBe(4);
    expect(Characters.get('neoguri').dash.charges).toBe(2);
    expect(Characters.get('dukkeobi').dash.dist).toBe(260);
  });

  it('아군 둘과 덫이 등록돼 있다', () => {
    expect(Allies.get('heosuabi').taunt).toBe(true);
    expect(Allies.get('dukkeobi_saekki').taunt ?? false).toBe(false);
    expect(Projectiles.get('p.trap').motion).toEqual({ kind: 'drag', drag: 6 });
  });
});

describe('도깨비', () => {
  it('배짱: 둘레의 닭 하나에 받는 피해 -6%, 다섯에 -30% 에서 멈춘다', () => {
    const { world, player } = guest('dokkaebi');
    hurt(world, player, 50);
    expect(player.maxHp - player.hp).toBeCloseTo(50, 5);

    const one = guest('dokkaebi');
    dummy(one.world, 60, 0);
    hurt(one.world, one.player, 50);
    expect(one.player.maxHp - one.player.hp).toBeCloseTo(47, 5);

    const crowd = guest('dokkaebi');
    for (let i = 0; i < 7; i++) dummy(crowd.world, Math.cos(i) * 100, Math.sin(i) * 100);
    hurt(crowd.world, crowd.player, 50);
    expect(crowd.player.maxHp - crowd.player.hp).toBeCloseTo(35, 5);
  });

  it('회피는 어깨로 민다: 길의 닭이 맞고 날아간다, 한 번만', () => {
    const { world, player } = guest('dokkaebi');
    const e = dummy(world, 90, 0);
    runTicks(world, 1, { dash: true, mx: 1 });
    runTicks(world, 24, { mx: 1 });
    expect(player.dashT).toBe(0);
    expect(lost(e)).toBeCloseTo(10, 0);
    expect(e.x).toBeGreaterThan(130);
  });

  it('메치기: 겨눈 쪽의 닭을 집어 150 너머로 던지고, 떨어진 자리가 0.35초 뒤에 친다', () => {
    const { world, player } = guest('dokkaebi');
    const near = dummy(world, 60, 0);
    const behind = dummy(world, -70, 10);
    const landing = dummy(world, 215, 30);
    runTicks(world, 1, { skill: true, aim: 0 });
    expect(lost(near)).toBeCloseTo(40, 0);
    expect(lost(behind)).toBe(0);
    expect(lost(landing)).toBe(0);
    expect(player.activeCd).toBeGreaterThan(10);
    runTicks(world, 30, { aim: 0 });
    expect(near.x).toBeGreaterThan(160);
    // 떨어진 둘레 110: 던진 닭과 그 자리에 서 있던 닭이 피해 30 과 기절을 받는다
    expect(lost(landing)).toBeCloseTo(30, 0);
    expect(stunned(landing)).toBe(true);
    expect(lost(near)).toBeCloseTo(70, 0);
    expect(lost(behind)).toBe(0);
  });

  it('메치기: 대장닭을 메치면 그 무리가 1초 굳는다', () => {
    const { world } = guest('dokkaebi');
    const members = spawnTestFlock(world, [{ enemy: 'amtak', count: 5 }], 90, 0);
    for (const m of members) holdStill(m);
    const leader = members.find((m) => m.leader)!;
    // 대장만 가까이, 나머지는 집히지 않게 멀리 둔다
    for (const m of members) {
      (m as SimEnemy).x = m === leader ? 60 : -300 - m.id;
      (m as SimEnemy).y = m === leader ? 0 : 200;
    }
    world.grid.rebuild(world.enemies);
    runTicks(world, 1, { skill: true, aim: 0 });
    const rest = members.filter((m) => m !== leader && !m.dead);
    expect(rest.length).toBeGreaterThan(0);
    for (const m of rest) expect(stunned(m)).toBe(true);
  });

  it('메치기: 둘레에 닭이 없으면 헛손질이고 재사용은 돈다', () => {
    const { world, player } = guest('dokkaebi');
    const far = dummy(world, 400, 0);
    runTicks(world, 1, { skill: true });
    expect(lost(far)).toBe(0);
    expect(player.activeCd).toBeGreaterThan(10);
  });
});

describe('너구리', () => {
  it('덫 놓기: 회피한 자리에 덫이 남고, 밟은 닭은 피해 18 · 기절 · 저주를 받는다. 둘레 닭도 굳는다', () => {
    const { world } = guest('neoguri');
    runTicks(world, 1, { dash: true, mx: -1 });
    expect(traps(world)).toBe(1);
    const trap = world.projectiles.find((p) => p.defId === 'p.trap')!;
    expect(Math.hypot(trap.x, trap.y)).toBeLessThan(1);
    runTicks(world, 30);
    const e = dummy(world, trap.x + 10, trap.y);
    const side = dummy(world, trap.x + 58, trap.y);
    runTicks(world, 2);
    expect(lost(e)).toBeCloseTo(18, 0);
    expect(stunned(e)).toBe(true);
    expect((e.statuses.curse?.t ?? 0) > 3).toBe(true);
    expect(stunned(side)).toBe(true);
    expect(lost(side)).toBe(0);
    // 문 덫은 사라진다
    expect(traps(world)).toBe(0);
  });

  it('덫은 셋까지: 넷째를 놓으면 가장 오래된 것이 빠진다', () => {
    const { world } = guest('neoguri');
    const placed: number[] = [];
    for (let i = 0; i < 4; i++) {
      runTicks(world, 400, { mx: i % 2 === 0 ? 1 : -1 }, () => world.players[0].dashCharges > 0 && world.players[0].dashT <= 0);
      runTicks(world, 1, { dash: true, mx: i % 2 === 0 ? 1 : -1 });
      const newest = world.projectiles.filter((p) => !p.dead && p.defId === 'p.trap').map((p) => p.id);
      placed.push(Math.max(...newest));
    }
    runTicks(world, 12);
    const left = world.projectiles.filter((p) => !p.dead && p.defId === 'p.trap').map((p) => p.id);
    expect(left).toHaveLength(3);
    expect(left).not.toContain(placed[0]);
  });

  it('허수아비: 겨눈 자리에 서서 닭의 눈길을 끌고, 때가 되면 터진다', () => {
    const { world, player } = guest('neoguri');
    runTicks(world, 1, { skill: true, aim: 0 });
    const [post] = live(world, 'heosuabi');
    expect(post).toBeDefined();
    expect(post.x).toBeGreaterThan(150);
    // 걸어오는 닭은 밤손님이 아니라 허수아비 쪽으로 간다
    const walker = spawnTestEnemy(world, 'amtak', post.x + 120, post.y + 160, { hpMul: 20 });
    const d0 = Math.hypot(walker.x - post.x, walker.y - post.y);
    runTicks(world, 60);
    expect((walker as unknown as { taunt: Ally | null }).taunt).toBe(post);
    expect(Math.hypot(walker.x - post.x, walker.y - post.y)).toBeLessThan(d0 - 40);
    holdStill(walker);
    const by = dummy(world, post.x + 40, post.y);
    runTicks(world, 60 * 8);
    expect(live(world, 'heosuabi')).toHaveLength(0);
    expect(lost(by)).toBeGreaterThanOrEqual(39);
    expect(player.hp).toBe(player.maxHp);
  });

  it('허수아비: 쪼여서 12 아래로 닳으면 그 자리에서 터진다. 큰 한 방에도 터진다', () => {
    const { world } = guest('neoguri');
    runTicks(world, 1, { skill: true, aim: 0 });
    const [post] = live(world, 'heosuabi');
    const by = dummy(world, post.x - 30, post.y);
    runTicks(world, 10);
    expect(lost(by)).toBe(0);
    // 체력 60 을 한 번에 넘는 피해: 엔진이 두뇌보다 먼저 걷지 않고 터진다
    post.hp -= 75;
    runTicks(world, 2);
    expect(post.dead || post.life <= 0).toBe(true);
    expect(lost(by)).toBeCloseTo(40, 0);
  });
});

describe('두꺼비', () => {
  it('진 자리: 닭이 있으면 1.2초마다 발밑에 독 웅덩이가 남는다. 닭이 없으면 남지 않는다', () => {
    const empty = guest('dukkeobi');
    runTicks(empty.world, 60 * 4);
    expect(empty.world.zones.filter((z) => z.team === 0).length).toBe(0);

    const { world } = guest('dukkeobi');
    dummy(world, 500, 0);
    const e = dummy(world, 0, 0, 'amtak', 20);
    runTicks(world, 60 * 4);
    expect(world.zones.filter((z) => !z.dead && z.team === 0 && z.visual === 'poison').length).toBeGreaterThanOrEqual(2);
    expect(e.statuses.poison?.stacks ?? 0).toBeGreaterThanOrEqual(3);
  });

  it('뛰어내린 자리: 둘레 110 에 피해 16 · 중독 3겹, 큰 웅덩이가 남는다', () => {
    const { world, player } = guest('dukkeobi');
    const e = dummy(world, 290, 0);
    runTicks(world, 1, { dash: true, mx: 1 });
    runTicks(world, 40, {}, () => player.dashT <= 0);
    expect(player.x).toBeGreaterThan(240);
    expect(lost(e)).toBeGreaterThanOrEqual(16);
    expect(e.statuses.poison?.stacks ?? 0).toBeGreaterThanOrEqual(3);
    expect(world.zones.some((z) => !z.dead && z.team === 0 && z.shape.kind === 'circle' && z.shape.r >= 90)).toBe(true);
  });

  it('새끼 풀기: 새끼 셋이 닭에게 뛰어가 둘레 70 을 독 5겹으로 터뜨린다', () => {
    const { world, player } = guest('dukkeobi');
    const e = dummy(world, 260, 20, 'amtak', 40);
    runTicks(world, 1, { skill: true, aim: 0 });
    expect(live(world, 'dukkeobi_saekki')).toHaveLength(3);
    expect(player.activeCd).toBeGreaterThan(11);
    runTicks(world, 60 * 3, {}, () => live(world, 'dukkeobi_saekki').length === 0);
    expect(live(world, 'dukkeobi_saekki')).toHaveLength(0);
    expect(lost(e)).toBeGreaterThanOrEqual(14 * 3);
    expect(e.statuses.poison?.stacks ?? 0).toBeGreaterThanOrEqual(10);
  });

  it('새끼는 닭이 없으면 수명이 다하기 직전에 제자리에서 터진다', () => {
    const { world } = guest('dukkeobi');
    runTicks(world, 1, { skill: true, aim: 0 });
    const spots = live(world, 'dukkeobi_saekki').map((a) => ({ x: a.x, y: a.y }));
    runTicks(world, 60 * 5.9);
    const late = dummy(world, spots[1].x + 20, spots[1].y);
    runTicks(world, 12);
    expect(live(world, 'dukkeobi_saekki')).toHaveLength(0);
    expect(lost(late)).toBeGreaterThanOrEqual(14);
  });
});

describe('호랑이', () => {
  it('한 대: 6초 뜸을 들이면 연장을 쏠 때 앞발이 나간다. 피해 55 · 기절', () => {
    const { world, player } = guest('horangi');
    expect(gauge(player, 'g')).toBe(0);
    const e = dummy(world, 120, 0);
    runTicks(world, 60 * 6 + 2);
    expect(gauge(player, 'g')).toBe(6);
    expect(lost(e)).toBe(0);
    runTicks(world, 1, { fire: true, aim: 0 }, () => (gauge(player, 'g') ?? 6) < 6);
    runTicks(world, 2, { fire: false, aim: 0 });
    // 쏜 틱에 비우고 다시 뜸을 들이기 시작한다
    expect(gauge(player, 'g') ?? 6).toBeLessThan(0.1);
    expect(lost(e)).toBeGreaterThanOrEqual(55);
    expect(stunned(e)).toBe(true);
  });

  it('한 대: 뜸이 덜 찼으면 연장만 나간다', () => {
    const { world, player } = guest('horangi');
    const e = dummy(world, 120, 0);
    runTicks(world, 60 * 2);
    runTicks(world, 2, { fire: true, aim: 0 });
    expect(lost(e)).toBeLessThan(20);
    expect(gauge(player, 'g') ?? 0).toBeGreaterThan(1.9);
  });

  it('한 대: 맞으면 뜸이 2초 늦어진다. 다 찬 한 방은 맞아도 그대로다', () => {
    const { world, player } = guest('horangi');
    runTicks(world, 60 * 3);
    const before = gauge(player, 'g') ?? 0;
    hurt(world, player, 5);
    expect(gauge(player, 'g') ?? 0).toBeCloseTo(before - 2, 5);
    runTicks(world, 60 * 6);
    hurt(world, player, 5);
    expect(gauge(player, 'g')).toBe(6);
  });

  it('어흥: 둘레 420 이 1.5초 굳고, 우는 닭은 네 배로 맞는다. 한 방이 바로 찬다', () => {
    const { world, player } = guest('horangi');
    const calm = dummy(world, 200, 0);
    const crier = dummy(world, -200, 100);
    beginCrow(world, crier as SimEnemy, 4, 200, 10, 0.2);
    const far = dummy(world, 700, 0);
    runTicks(world, 1, { skill: true });
    expect(lost(calm)).toBeCloseTo(20, 0);
    expect(lost(crier)).toBeCloseTo(80, 0);
    expect(lost(far)).toBe(0);
    expect(stunned(calm)).toBe(true);
    expect(stunned(crier)).toBe(true);
    expect(gauge(player, 'g')).toBe(6);
    expect(countFx(world, 'text')).toBeGreaterThan(0);
  });

  it('회피: 지나간 길 둘레의 닭이 0.5초 굳는다. 피해는 없다', () => {
    const { world, player } = guest('horangi');
    const e = dummy(world, 100, 90);
    runTicks(world, 1, { dash: true, mx: 1 });
    runTicks(world, 20, { mx: 1 }, () => player.dashT <= 0);
    expect(stunned(e)).toBe(true);
    expect(lost(e)).toBe(0);
  });
});
