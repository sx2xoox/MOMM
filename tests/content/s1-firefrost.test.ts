/**
 * S1 불 · 서리 재주 여섯 (docs/plan/skills.md §4 · §5 · §12 · §13). 재주마다 엔진 위에서 그 재주가 하는 일이 실제로 일어나는지 본다:
 * 쥐불놀이 · 불꽃놀이 · 고싸움 · 팽이치기(아군 팽이) · 썰매타기 · 고누, 탄 p.firecan · p.firetoss · p.bulkkot · p.bulti · p.go · p.iceshard.
 * 출발 재주는 걷어 내고 운에 맡기는 치명타는 끈다. 닭은 과녁으로 세워 둔다(걸어야 하는 시험만 빼고).
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { P } from '@/render/palette';
import { Allies, Projectiles, Skills } from '@/sim/registry';
import {
  awakenSkill,
  enemyCtx,
  giveCard,
  giveSkill,
  holdStill,
  input,
  makeTestWorld,
  playerCtx,
  removeSkill,
  runTicks,
  spawnTestEnemy,
  spawnTestFlock,
  upgradeSkill,
} from '@/sim/testkit';
import type { Ally, Enemy, Player, Projectile, StatusId, Zone } from '@/sim/types';
import type { World } from '@/sim/world';
import type { InputFrame } from '@/input/types';
import { botInputs } from '../../tools/bot/bot';

const MINE = ['jwibulnori', 'bulkkonnori', 'gossaum', 'paengichigi', 'sseolmae', 'gonu'];
const SHOTS = ['p.firecan', 'p.firetoss', 'p.bulkkot', 'p.bulti', 'p.go', 'p.iceshard'];

const sec = (s: number): number => Math.round(s * 60);

interface Rig {
  world: World;
  player: Player;
  log: ReturnType<typeof makeTestWorld>['log'];
}

/** 그 재주 하나만 든 족제비. level 단계까지 올리고, key 를 주면 그 패를 쥐어 비기를 연다 */
function setup(skill: string, level = 1, key?: string): Rig {
  const t = makeTestWorld();
  for (const s of [...t.player.skills]) removeSkill(t.player, s.defId);
  t.player.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
  t.player.iframes = 1e9;
  expect(giveSkill(t.player, skill)).toBe(true);
  for (let i = 1; i < level; i++) expect(upgradeSkill(t.player, skill)).toBe(true);
  if (key !== undefined) {
    expect(awakenSkill(t.player, skill)).toBe(false);
    giveCard(t.player, key);
    expect(awakenSkill(t.player, skill)).toBe(true);
  }
  return t;
}

function hen(world: World, x: number, y: number, hpMul = 20, id = 'amtak'): Enemy {
  const e = spawnTestEnemy(world, id, x, y, { hpMul });
  holdStill(e);
  return e;
}

const has = (e: Enemy, id: StatusId): boolean => {
  const s = e.statuses[id];
  return s !== undefined && s.t > 0;
};
/** 그동안 쌓인 fx 가운데 그 닭이 피해 n(기운 내성을 곱한 값)으로 맞은 수 */
const hitsOf = (world: World, e: Enemy, n: number, el: 'fire' | 'frost' = 'fire'): number =>
  world.fx.filter((f) => (f.kind === 'hit' || f.kind === 'crit') && f.id === e.id && Math.abs((f.n ?? 0) - n * (e.def.resist?.[el] ?? 1)) < 1e-6).length;
const live = (world: World, id: string): Projectile[] => world.projectiles.filter((p) => !p.dead && p.defId === id);
const zonesOf = (world: World, visual: string): Zone[] => world.zones.filter((z) => !z.dead && z.visual === visual);
const radius = (z: Zone): number => (z.shape.kind === 'circle' ? z.shape.r : 0);
const allies = (world: World, id: string): Ally[] => world.allies.filter((a) => !a.dead && a.defId === id);
const cd = (player: Player, id: string): number => player.skills.find((s) => s.defId === id)!.cd;

/** n 틱을 돌리며 틱마다 f 를 부른다. f 가 true 면 멈춘다 */
function watch(world: World, n: number, f: () => boolean | void, inp?: Partial<InputFrame>): number {
  return runTicks(world, n, inp, () => f() === true);
}

/** 그동안 새로 나온 그 탄들(처음 본 순간의 모습을 베껴 둔다) */
function collect(world: World, id: string, n: number, inp?: Partial<InputFrame>): Array<{ id: number; tick: number; x: number; y: number; angle: number; life: number; size: number; args: number[]; tx: number; ty: number }> {
  const seen = new Map<number, { id: number; tick: number; x: number; y: number; angle: number; life: number; size: number; args: number[]; tx: number; ty: number }>();
  watch(
    world,
    n,
    () => {
      for (const p of world.projectiles) {
        if (p.dead || p.defId !== id || seen.has(p.id)) continue;
        seen.set(p.id, { id: p.id, tick: world.tick, x: p.x, y: p.y, angle: p.angle, life: p.life, size: p.radius / p.def.radius, args: [...p.args], tx: p.tx, ty: p.ty });
      }
    },
    inp,
  );
  return [...seen.values()];
}

/** 재주가 처음 나가려 한 뒤 잡힌 재사용 대기(얻을 때 잡힌 0.8초는 빼고) */
function retry(world: World, player: Player, id: string): number {
  let prev = cd(player, id);
  let got = -1;
  watch(world, sec(2), () => {
    const now = cd(player, id);
    if (now > prev + 0.01) got = now;
    prev = now;
    return got >= 0;
  });
  return got;
}

/** 재주가 처음 나갈 때까지 기다린다(얻은 뒤 0.8초 안) */
function firstCast(world: World, player: Player, id: string): void {
  const n = watch(world, sec(2), () => cd(player, id) > 1);
  expect(n).toBeLessThan(sec(2));
}

describe('S1 불 · 서리 재주: 정의', () => {
  it('여섯 재주가 설계서의 기운 · 재사용 · 열쇠 · 잠금으로 등록되어 있다', () => {
    const got = MINE.map((id) => {
      const d = Skills.get(id);
      return [id, d.element, d.suit, d.cooldown, d.awaken?.requires, d.unlock ?? null, d.icon.tint];
    });
    expect(got).toEqual([
      ['jwibulnori', 'fire', 'fire', 6, 'deulbul', null, P.wisp],
      ['bulkkonnori', 'fire', 'fire', 7, 'hwayak', null, P.wisp],
      ['gossaum', 'fire', 'fire', 9, 'bonghwa', 'ach.sagyeong', P.wisp],
      ['paengichigi', 'frost', 'frost', 9, 'doenseori', null, P.ice],
      ['sseolmae', 'frost', 'frost', 0, 'seoritbal', 'ach.igyeong', P.ice],
      ['gonu', 'frost', 'frost', 9, 'eoreumkkeul', 'ach.seumugogae', P.ice],
    ]);
    expect(Skills.get('bulkkonnori').icon.motif).toBe('bulkkot');
    // 도안의 변주는 설계서의 그림을 따른다: 터진 불꽃 · 팽이와 채 · 우물고누판
    expect(MINE.map((id) => Skills.get(id).icon.variant ?? 0)).toEqual([0, 1, 0, 1, 0, 1]);
    expect(Skills.get('sseolmae').cast).toBeUndefined();
  });

  it('탄 여섯과 아군 팽이가 설계서의 꼴로 등록되어 있다. 탄은 찬 색이다', () => {
    for (const id of SHOTS) {
      const d = Projectiles.get(id);
      expect([P.wisp, P.ice]).toContain(d.look.color);
    }
    expect(Projectiles.get('p.firecan').motion).toEqual({ kind: 'orbit', radius: 62, angVel: 5.4 });
    expect(Projectiles.get('p.firetoss').motion).toEqual({ kind: 'lob', airtime: 0.45 });
    expect(Projectiles.get('p.bulkkot').motion).toEqual({ kind: 'lob', airtime: 0.7 });
    expect(Projectiles.get('p.go').radius).toBe(22);
    expect(Projectiles.get('p.go').ghost).toBe(true);
    const top = Allies.get('paengi');
    expect([top.rig, top.radius, top.life]).toEqual(['paengi', 12, 6]);
  });
});

describe('쥐불놀이', () => {
  it('1단계: 깡통 하나가 밤손님 둘레 62 를 돌며 닿는 닭을 태운다', () => {
    const { world, player } = setup('jwibulnori');
    const e = hen(world, 62, 0);
    let most = 0;
    let off = 0;
    watch(world, sec(4), () => {
      const cans = live(world, 'p.firecan');
      most = Math.max(most, cans.length);
      for (const c of cans) off = Math.max(off, Math.abs(Math.hypot(c.x - player.x, c.y - player.y) - 62));
    });
    expect(most).toBe(1);
    expect(off).toBeLessThan(1);
    expect(e.hp).toBeLessThan(e.maxHp);
  });

  it('단계마다 깡통이 늘고(2 · 2 · 2 · 3) 3단계부터 3.5초 동안 돈다', () => {
    const shape = (lv: number): [number, number] => {
      const { world } = setup('jwibulnori', lv);
      hen(world, 500, 0);
      const cans = collect(world, 'p.firecan', sec(1.5));
      return [cans.length, Math.round(Math.max(...cans.map((c) => c.life)) * 2) / 2];
    };
    expect([1, 2, 3, 4, 5].map(shape)).toEqual([
      [1, 3],
      [2, 3],
      [2, 3.5],
      [2, 3.5],
      [3, 3.5],
    ]);
  });

  it('4단계: 다 돈 깡통을 둘레 320 안의 가장 가까운 닭에게 던진다. 닿지 않던 닭이 불탄다', () => {
    const { world } = setup('jwibulnori', 4);
    const e = hen(world, 200, 0);
    const tosses = collect(world, 'p.firetoss', sec(5.5));
    expect(tosses.length).toBe(2);
    for (const t of tosses) expect(Math.hypot(t.tx - e.x, t.ty - e.y)).toBeLessThan(1);
    expect(e.hp).toBeLessThan(e.maxHp);
    expect(world.fx.some((f) => f.kind === 'explode' && Math.hypot(f.x - e.x, f.y - e.y) < 1)).toBe(true);
    expect(has(e, 'burn')).toBe(true);
    // 320 밖의 닭에게는 던지지 않는다
    const far = setup('jwibulnori', 4);
    hen(far.world, 450, 0);
    expect(collect(far.world, 'p.firetoss', sec(5.5)).length).toBe(0);
  });

  it('비기 달집태우기(들불): 던진 깡통이 떨어진 자리에 달집이 4초 탄다. 던질 닭이 없으면 다 돈 자리에 놓는다', () => {
    const { world } = setup('jwibulnori', 5, 'deulbul');
    const e = hen(world, 200, 0);
    let fire: Zone | undefined;
    watch(world, sec(6), () => {
      fire = zonesOf(world, 'fire').find((z) => Math.hypot(z.x - e.x, z.y - e.y) < 1);
      return fire !== undefined;
    });
    expect(fire).toBeDefined();
    expect(radius(fire!)).toBeCloseTo(84, 6);
    expect(fire!.duration).toBeCloseTo(4, 6);
    // 달집은 0.5초마다 피해 2
    world.fx.length = 0;
    runTicks(world, sec(1.6));
    expect(hitsOf(world, e, 2)).toBeGreaterThanOrEqual(3);
    // 던질 닭이 없을 때: 깡통이 다 돈 자리(밤손님 둘레 62)
    const far = setup('jwibulnori', 5, 'deulbul');
    hen(far.world, 600, 0);
    let near: Zone[] = [];
    watch(far.world, sec(6), () => {
      near = zonesOf(far.world, 'fire');
      return near.length >= 3;
    });
    expect(near.length).toBe(3);
    for (const z of near) expect(Math.hypot(z.x - far.player.x, z.y - far.player.y)).toBeCloseTo(62, 0);
  });
});

describe('불꽃놀이', () => {
  it('1단계: 0.15초 간격으로 세 발을 쏘아 올리고, 떨어진 자리 둘레 60 의 닭이 불탄다', () => {
    const { world, player } = setup('bulkkonnori');
    const es = [hen(world, 200, 60), hen(world, 250, 0), hen(world, 200, -60)];
    const shells = collect(world, 'p.bulkkot', sec(1.6));
    expect(shells.length).toBe(3);
    expect(shells.map((s) => s.tick - shells[0]!.tick)).toEqual([0, 9, 18]);
    for (const s of shells) {
      expect(s.args[0]).toBe(0);
      expect(es.some((e) => Math.hypot(s.tx - e.x, s.ty - e.y) <= 20 * Math.SQRT2 + 1e-6)).toBe(true);
      // 밤손님 발밑에서 떠난다(처음 본 것은 한 틱 날아간 뒤다)
      expect(Math.hypot(s.x - player.x, s.y - player.y)).toBeLessThan(12);
    }
    runTicks(world, sec(0.8));
    expect(es.some((e) => e.hp < e.maxHp && has(e, 'burn'))).toBe(true);
    expect(world.fx.filter((f) => f.kind === 'explode' && f.c === P.wisp).length).toBe(3);
  });

  it('380 안에 닭이 없으면 쏘지 않고 0.5초 뒤에 다시 본다', () => {
    const { world, player } = setup('bulkkonnori');
    hen(world, 600, 0);
    expect(retry(world, player, 'bulkkonnori')).toBeCloseTo(0.5, 1);
    expect(live(world, 'p.bulkkot').length).toBe(0);
  });

  it('2단계: 터진 자리에 둘레 46 의 불이 2.5초 남는다. 3단계: 불타는 닭 위에서 터지면 0.3초 뒤 한 번 더 터진다', () => {
    const two = setup('bulkkonnori', 2);
    hen(two.world, 220, 0);
    let fire: Zone[] = [];
    watch(two.world, sec(2), () => {
      fire = zonesOf(two.world, 'fire');
      return fire.length > 0;
    });
    expect(radius(fire[0]!)).toBeCloseTo(46, 6);
    expect(fire[0]!.duration).toBeCloseTo(2.5, 6);

    const again = (lv: number): number => {
      const { world, player } = setup('bulkkonnori', lv);
      const e = hen(world, 220, 0);
      playerCtx(player).applyStatus(e, { id: 'burn', power: 0.01, duration: 60 });
      world.fx.length = 0;
      runTicks(world, sec(2.4));
      // 두 번째 터짐은 0.8 배 크기로 보이고 피해 3 을 준다
      const shown = world.fx.filter((f) => f.kind === 'explode' && f.c === P.wisp && f.s !== undefined && Math.abs(f.s - 48) < 1e-6).length;
      expect(hitsOf(world, e, 3)).toBe(shown);
      return shown;
    };
    expect(again(2)).toBe(0);
    expect(again(3)).toBe(3);
  });

  it('4단계: 작은 것 네 발 뒤 0.6초에 큰 것 하나가 닭이 가장 많이 모인 데로 간다. 5단계: 큰 것이 불티 여섯으로 갈라진다', () => {
    const { world } = setup('bulkkonnori', 4);
    const crowd = [hen(world, 300, 120), hen(world, 320, 130), hen(world, 310, 100)];
    hen(world, 120, -150);
    const shells = collect(world, 'p.bulkkot', sec(1.6));
    const big = shells.filter((s) => s.args[0] === 1);
    expect(shells.length).toBe(5);
    expect(big.length).toBe(1);
    expect(big[0]!.tick - shells[0]!.tick).toBe(sec(0.6));
    expect(big[0]!.size).toBeCloseTo(1.6, 6);
    expect(crowd.some((e) => Math.hypot(big[0]!.tx - e.x, big[0]!.ty - e.y) < 1)).toBe(true);
    runTicks(world, sec(1));
    expect(world.fx.some((f) => f.kind === 'shake')).toBe(true);
    expect(live(world, 'p.bulti').length).toBe(0);

    const five = setup('bulkkonnori', 5);
    hen(five.world, 300, 120);
    hen(five.world, 320, 130);
    const sparks = collect(five.world, 'p.bulti', sec(2.4));
    expect(sparks.length).toBe(6);
  });

  it('비기 낙화놀이(화약 주머니): 큰 것이 떨어진 뒤 4초 동안 불티가 열 번 내린다', () => {
    const { world } = setup('bulkkonnori', 5, 'hwayak');
    const es = [hen(world, 150, 0), hen(world, 180, 40), hen(world, 200, -30)];
    world.fx.length = 0;
    runTicks(world, sec(7));
    const drops = world.fx.filter((f) => f.kind === 'snow' && f.c === P.wisp);
    expect(drops.length).toBe(10);
    // 불티마다 피해 3. 이미 불타던 닭 위에서는 톡 터져(둘레 40, 피해 3) 곁의 닭까지 맞는다
    const threes = es.reduce((n, e) => n + hitsOf(world, e, 3), 0);
    expect(threes).toBeGreaterThan(10);
  });
});

describe('고싸움', () => {
  /** 밤손님 → (250, 0) 방향에 수직인 축(±y)에 곁닭 둘, 가운데에 셋 */
  function field(world: World): { mid: Enemy[]; side: Enemy[] } {
    const mid = [hen(world, 250, 0), hen(world, 262, 12), hen(world, 240, -10)];
    const side = [hen(world, 250, 150), hen(world, 250, -150)];
    return { mid, side };
  }

  it('1단계: 고 둘이 양쪽 200 에서 달려와 닭을 가운데로 쓸어 오고, 맞부딪친 자리 둘레 80 이 터진다', () => {
    const { world } = setup('gossaum');
    const { mid, side } = field(world);
    const gos = collect(world, 'p.go', sec(1.2));
    expect(gos.length).toBe(2);
    expect(gos.filter((g) => g.args[0] === 1).length).toBe(1);
    const cx = gos[0]!.args[1]!;
    const cy = gos[0]!.args[2]!;
    for (const g of gos) {
      // 200 에서 떠나 처음 본 것은 한 틱(7) 달린 뒤다
      expect(Math.hypot(g.x - cx, g.y - cy)).toBeGreaterThan(190);
      expect(Math.hypot(g.x - cx, g.y - cy)).toBeLessThanOrEqual(200.001);
      // 밤손님 → 가운데 방향(오른쪽)에 수직으로 온다
      expect(Math.abs(g.x - cx)).toBeLessThan(25);
    }
    runTicks(world, sec(0.6));
    for (const e of side) expect(Math.abs(e.y)).toBeLessThan(95);
    for (const e of [...mid, ...side]) {
      expect(e.hp).toBeLessThan(e.maxHp);
      expect(has(e, 'burn')).toBe(true);
    }
    expect(world.fx.some((f) => f.kind === 'shake')).toBe(true);
  });

  it('340 안에 닭이 없으면 고를 보내지 않고 0.5초 뒤에 다시 본다', () => {
    const { world, player } = setup('gossaum');
    hen(world, 500, 0);
    expect(retry(world, player, 'gossaum')).toBeCloseTo(0.5, 1);
    expect(live(world, 'p.go').length).toBe(0);
  });

  it('2단계 내리찍기(기절) · 3단계 불티 여섯 · 4단계 밀고 나가는 고 · 5단계 고 넷', () => {
    const two = setup('gossaum', 2);
    const { mid } = field(two.world);
    let stunned = false;
    watch(two.world, sec(2), () => {
      stunned ||= mid.some((e) => has(e, 'stun'));
    });
    expect(stunned).toBe(true);

    const three = setup('gossaum', 3);
    const hot = field(three.world).mid;
    // 이미 불타던 닭은 불똥에 11 을 더 맞는다
    for (const e of hot) playerCtx(three.player).applyStatus(e, { id: 'burn', power: 0.01, duration: 60 });
    three.world.fx.length = 0;
    expect(collect(three.world, 'p.bulti', sec(2)).length).toBe(6);
    for (const e of hot) expect(hitsOf(three.world, e, 11)).toBe(1);
    // 불티는 가운데에서 튀어 곁의 닭을 4 로 친다 (4 는 불티만 준다)
    expect(hot.reduce((n, e) => n + hitsOf(three.world, e, 4), 0)).toBeGreaterThan(0);
    const reach3 = Math.max(...hot.map((e) => e.x));

    const four = setup('gossaum', 4);
    const mid4 = field(four.world).mid;
    const gos = collect(four.world, 'p.go', sec(2));
    const push = gos.filter((g) => g.args[0] === 0 && g.args[1] === 0 && g.args[2] === 0);
    expect(push.length).toBe(1);
    // 밤손님(왼쪽)에서 먼 쪽(오른쪽)으로 나간다. 남은 닭을 6 으로 치며 밤손님에게서 멀리 민다
    expect(Math.cos(push[0]!.angle)).toBeGreaterThan(0.9);
    expect(mid4.reduce((n, e) => n + hitsOf(four.world, e, 6), 0)).toBeGreaterThan(0);
    expect(Math.max(...mid4.map((e) => e.x))).toBeGreaterThan(reach3 + 40);

    const five = setup('gossaum', 5);
    field(five.world);
    const four5 = collect(five.world, 'p.go', sec(0.9)).filter((g) => g.args[1] !== 0);
    expect(four5.length).toBe(4);
  });

  it('비기 줄패장(봉화): 대장닭을 가운데 두고 320 밖에서 큰 고가 와서 무리째 쓸어 온다. 줄패장이 대장닭을 친다', () => {
    const { world } = setup('gossaum', 5, 'bonghwa');
    // 대장닭 무리는 가볍게, 더 빽빽한 무리를 다른 데 둔다: 비기는 대장닭 쪽을 고른다
    const flock = [...spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'byeongari', count: 3 }], 300, 0)];
    for (const e of flock) holdStill(e);
    const crowd = Array.from({ length: 5 }, (_, i) => hen(world, -200 + i * 8, 150 + i * 6));
    const lead = flock[0]!;
    expect(lead.leader).toBe(true);
    // 대장닭은 쓰러지지 않게 둔다: 줄패장의 한 방을 따로 센다
    lead.maxHp = lead.hp = 1e5;
    world.fx.length = 0;
    const gos = collect(world, 'p.go', sec(1.4));
    const first = gos.filter((g) => g.args[3] === lead.id);
    expect(first.length).toBe(4);
    for (const g of first) {
      expect(Math.hypot(g.x - lead.x, g.y - lead.y)).toBeGreaterThan(300);
      expect(g.size).toBeCloseTo(1.6, 6);
    }
    runTicks(world, sec(1));
    // 맞부딪친 불(5단계 26)에 줄패장이 뛰어내린 한 방(60)이 더해진다. 곁의 병아리는 불만 맞는다
    expect(hitsOf(world, lead, 26)).toBe(1);
    expect(hitsOf(world, lead, 60)).toBe(1);
    for (const e of flock.slice(1)) {
      expect(hitsOf(world, e, 26)).toBeLessThanOrEqual(1);
      expect(hitsOf(world, e, 60)).toBe(0);
    }
    for (const e of crowd) expect(e.hp).toBe(e.maxHp);
  });
});

describe('팽이치기', () => {
  it('1단계: 팽이 하나를 겨눈 쪽으로 쳐 낸다. 돌아다니며 닿은 닭을 갈아 서리를 쌓고, 6초 뒤에 쓰러진다', () => {
    const { world, player } = setup('paengichigi');
    const e = hen(world, 110, 0);
    firstCast(world, player, 'paengichigi');
    const tops = allies(world, 'paengi');
    expect(tops.length).toBe(1);
    const top = tops[0]!;
    expect(Math.hypot(top.x - player.x - 40, top.y - player.y)).toBeLessThan(5);
    let chill = 0;
    let moved = 0;
    const x0 = top.x;
    watch(world, sec(3), () => {
      chill = Math.max(chill, e.statuses.chill?.power ?? 0);
      moved = Math.max(moved, Math.abs(top.x - x0));
    });
    expect(moved).toBeGreaterThan(30);
    expect(e.hp).toBeLessThan(e.maxHp);
    expect(chill > 0 || has(e, 'freeze')).toBe(true);
    runTicks(world, sec(3.2));
    expect(allies(world, 'paengi').length).toBe(0);
  });

  it('한도만큼 돌고 있으면 새로 치지 않고 가장 오래된 팽이를 다시 돌린다. 4단계는 둘이 돈다', () => {
    const one = setup('paengichigi');
    hen(one.world, 300, 0);
    firstCast(one.world, one.player, 'paengichigi');
    runTicks(one.world, sec(3));
    const top = allies(one.world, 'paengi')[0]!;
    expect(top.life).toBeLessThan(3.1);
    one.player.skills[0]!.cd = 0;
    runTicks(one.world, 1);
    expect(allies(one.world, 'paengi').length).toBe(1);
    expect(top.life).toBeGreaterThan(5.9);

    const four = setup('paengichigi', 4);
    hen(four.world, 300, 0);
    firstCast(four.world, four.player, 'paengichigi');
    expect(allies(four.world, 'paengi')[0]!.life).toBeGreaterThan(6.9);
    four.player.skills[0]!.cd = 0;
    runTicks(four.world, 1);
    expect(allies(four.world, 'paengi').length).toBe(2);
  });

  it('2단계: 밤손님이 곁에 가면 채로 쳐서 수명을 되돌리고 겨눈 쪽으로 빠르게 보낸다', () => {
    const { world, player } = setup('paengichigi', 2);
    hen(world, 300, 200);
    firstCast(world, player, 'paengichigi');
    const top = allies(world, 'paengi')[0]!;
    // 손 곁에서 나온 팽이는 곧바로 채찍을 맞지 않는다(나올 때의 빠르기 110)
    runTicks(world, sec(0.5));
    expect(Math.hypot(top.x - player.x, top.y - player.y)).toBeLessThan(40 + 110 * 0.5 + 2);
    // 팽이에서 떨어져 기다리면 수명이 준다
    player.x = -420;
    player.y = -220;
    runTicks(world, sec(2));
    expect(top.life).toBeLessThan(4);
    // 팽이 곁으로 간다(겨눈 쪽은 위)
    player.x = top.x;
    player.y = top.y + 20;
    player.aim = -Math.PI / 2;
    world.fx.length = 0;
    runTicks(world, 1, { aim: -Math.PI / 2 });
    expect(top.life).toBeGreaterThan(5.9);
    expect(world.fx.some((f) => f.kind === 'slash' && f.c === P.ice)).toBe(true);
    const y0 = top.y;
    runTicks(world, 6, { aim: -Math.PI / 2 });
    // 빠르기 300 으로 위로 튄다 (0.1초에 25 넘게)
    expect(y0 - top.y).toBeGreaterThan(20);
  });

  it('3단계: 언 닭을 갈면 얼음 조각 셋이 그 닭 몸 밖에서 튄다', () => {
    const { world, player } = setup('paengichigi', 3);
    const e = hen(world, 52, 0);
    // 둘레 120 에 빙 둘러선 닭들: 팽이는 닿지 않고 조각만 닿는다
    const ring = Array.from({ length: 12 }, (_, i) => hen(world, 52 + Math.cos((i * Math.PI) / 6) * 120, Math.sin((i * Math.PI) / 6) * 120));
    playerCtx(player).applyStatus(e, { id: 'chill', power: 1, duration: 3 });
    expect(has(e, 'freeze')).toBe(true);
    world.fx.length = 0;
    const shards = collect(world, 'p.iceshard', sec(1.4));
    expect(shards.length).toBeGreaterThanOrEqual(3);
    for (const s of shards.slice(0, 3)) expect(Math.hypot(s.x - e.x, s.y - e.y)).toBeGreaterThan(e.radius);
    // 조각 하나에 피해 6 과 서리
    const struck = ring.filter((o) => hitsOf(world, o, 6, 'frost') > 0);
    expect(struck.length).toBeGreaterThan(0);
    for (const o of struck) expect(has(o, 'chill') || has(o, 'freeze')).toBe(true);
  });

  it('5단계: 쇠팽이는 둘레 42 를 갈고 닿은 닭을 밀어낸다', () => {
    const push = (lv: number): number => {
      const { world, player } = setup('paengichigi', lv);
      const e = hen(world, 70, 0);
      firstCast(world, player, 'paengichigi');
      const x0 = e.x;
      const y0 = e.y;
      // 팽이가 지나가며 앞뒤로 밀어내므로 가장 멀리 밀린 거리를 본다
      let most = 0;
      watch(world, sec(0.8), () => {
        most = Math.max(most, Math.hypot(e.x - x0, e.y - y0));
      });
      return most;
    };
    expect(push(5)).toBeGreaterThan(push(4) + 10);
  });

  it('비기 팽이 싸움(된서리): 팽이가 420 안의 대장닭을 찾아가 들이받는다(피해 24, 기절)', () => {
    const { world, player } = setup('paengichigi', 5, 'doenseori');
    const flock = [...spawnTestFlock(world, [{ enemy: 'jangdak', count: 1 }, { enemy: 'byeongari', count: 2 }], -260, 120)];
    for (const e of flock) holdStill(e);
    const lead = flock[0]!;
    expect(lead.leader).toBe(true);
    let rammed = false;
    let stunned = false;
    watch(world, sec(5), () => {
      rammed ||= world.fx.some((f) => f.kind === 'hit' && f.id === lead.id && (f.n ?? 0) >= 23.9);
      stunned ||= has(lead, 'stun');
      return rammed && stunned;
    });
    expect(rammed).toBe(true);
    expect(stunned).toBe(true);
    expect(world.fx.some((f) => f.kind === 'ring' && f.c === P.ice)).toBe(true);
    expect(player.alive).toBe(true);
  });
});

describe('썰매타기', () => {
  it('1단계: 달린 자리에 0.2초마다 얼음길(둘레 26, 2.5초)이 깔린다. 길 위의 닭은 느려지고 서리가 쌓인다', () => {
    const { world, player } = setup('sseolmae');
    player.x = -400;
    const e = hen(world, -250, 20);
    let slowed = false;
    let chilled = false;
    watch(
      world,
      sec(1.5),
      () => {
        slowed ||= has(e, 'slow');
        chilled ||= has(e, 'chill');
      },
      { mx: 1 },
    );
    const trail = zonesOf(world, 'frost');
    expect(trail.length).toBeGreaterThanOrEqual(6);
    expect(trail.length).toBeLessThanOrEqual(8);
    for (const z of trail) {
      expect(radius(z)).toBeCloseTo(26, 6);
      expect(z.duration).toBeCloseTo(2.5, 6);
    }
    expect(slowed).toBe(true);
    expect(chilled).toBe(true);
    // 서 있으면 길이 늘지 않는다
    const n = world.zones.filter((z) => !z.dead && z.visual === 'frost').length;
    runTicks(world, sec(0.4));
    runTicks(world, sec(1));
    expect(zonesOf(world, 'frost').length).toBeLessThan(n);
  });

  it('한쪽으로 달릴수록 20%까지 빨라지고, 크게 꺾거나 서거나 맞으면 처음부터 다시 민다', () => {
    const { world, player } = setup('sseolmae');
    player.x = -650;
    const base = player.stats.get('moveSpeed');
    runTicks(world, sec(3), { mx: 1 });
    expect(player.stats.get('moveSpeed') / base).toBeCloseTo(1.2, 6);
    // 크게 꺾는다
    runTicks(world, sec(0.3), { mx: -1 });
    expect(player.stats.get('moveSpeed') / base).toBeLessThan(1.06);
    // 다시 밀다가 맞는다
    runTicks(world, sec(1.5), { mx: -1, my: 0.2 });
    expect(player.stats.get('moveSpeed') / base).toBeGreaterThan(1.09);
    player.iframes = 0;
    enemyCtx(world).zone(null, { x: player.x, y: player.y, shape: { kind: 'circle', r: 300 }, visual: 'telegraph', duration: 0, damage: 5 });
    runTicks(world, sec(0.6), { mx: -1, my: 0.2 });
    expect(player.damageTaken).toBeGreaterThan(0);
    expect(player.stats.get('moveSpeed') / base).toBeLessThan(1.06);
  });

  it('2단계: 회피한 자리에 얼음이 솟는다(둘레 70 에 피해 10 · 서리 0.5, 둔화 장판 60)', () => {
    const { world, player } = setup('sseolmae', 2);
    const e = hen(world, 50, 0);
    runTicks(world, sec(0.3));
    const hp = e.hp;
    runTicks(world, 1, { dash: true, mx: -1 });
    expect(hp - e.hp).toBeCloseTo(10 * (e.def.resist?.frost ?? 1), 4);
    expect(e.statuses.chill?.power ?? 0).toBeGreaterThanOrEqual(0.5);
    const spike = zonesOf(world, 'frost').find((z) => radius(z) === 60);
    expect(spike).toBeDefined();
    expect(Math.hypot(spike!.x, spike!.y)).toBeLessThan(1);
    // 1단계에는 솟지 않는다
    const one = setup('sseolmae');
    runTicks(one.world, sec(0.3));
    runTicks(one.world, 1, { dash: true, mx: -1 });
    expect(zonesOf(one.world, 'frost').some((z) => radius(z) === 60)).toBe(false);
    expect(player.alive).toBe(true);
  });

  it('3단계: 얼음길이 둘레 36 으로 넓어진다. 4단계: 제 길(가장 새것 셋은 빼고) 위에 서면 회피가 빨리 찬다', () => {
    const three = setup('sseolmae', 3);
    runTicks(three.world, sec(0.6), { mx: 1 });
    expect(zonesOf(three.world, 'frost').every((z) => radius(z) === 36)).toBe(true);

    const { world, player } = setup('sseolmae', 4);
    player.x = -300;
    const base = player.stats.get('dashCooldown');
    runTicks(world, sec(1.4), { mx: 1 });
    expect(player.stats.get('dashCooldown')).toBeCloseTo(base, 6);
    // 왔던 길로 돌아간다
    let on = false;
    watch(
      world,
      sec(0.8),
      () => {
        on ||= Math.abs(player.stats.get('dashCooldown') - base * 0.6) < 1e-9;
      },
      { mx: -1 },
    );
    expect(on).toBe(true);
    // 길에서 멀리 벗어나면 걷힌다
    runTicks(world, sec(1.5), { my: 1 });
    expect(player.stats.get('dashCooldown')).toBeCloseTo(base, 6);
  });

  it('5단계: 얼음길 위로 달려들던 닭이 제 가던 쪽으로 미끄러진다', () => {
    const { world, player } = setup('sseolmae', 5);
    player.x = -300;
    player.y = 0;
    // 밤손님은 오른쪽으로 달리며 길을 깔고, 닭은 아래에서 위로 쫓아온다
    const e = spawnTestEnemy(world, 'amtak', -150, 160, { hpMul: 20 });
    let slid = false;
    watch(
      world,
      sec(3),
      () => {
        slid ||= Math.hypot(e.kx, e.ky) > 60;
      },
      { mx: 1, my: 0 },
    );
    expect(slid).toBe(true);
  });

  it('비기 얼음 지치기(서릿발): 얼음길로 닭을 에워싸면 그 안의 닭이 언다', () => {
    const { world, player } = setup('sseolmae', 5, 'seoritbal');
    const e = hen(world, 0, 0);
    const R = 85;
    player.x = R;
    player.y = 0;
    let frozen = false;
    const hp0 = e.hp;
    runTicks(
      world,
      sec(4),
      () => {
        const dx = player.x - e.x;
        const dy = player.y - e.y;
        const r = Math.hypot(dx, dy) || 1;
        // 반시계로 돈다. 반지름이 벗어나면 안팎으로 바로잡는다
        const k = (R - r) / R;
        return [input({ mx: -dy / r + (dx / r) * k * 2, my: dx / r + (dy / r) * k * 2 })];
      },
      () => {
        frozen ||= has(e, 'freeze');
        return frozen;
      },
    );
    expect(frozen).toBe(true);
    expect(hp0 - e.hp).toBeGreaterThanOrEqual(18 * (e.def.resist?.frost ?? 1) - 1e-6);
    expect(world.fx.some((f) => f.kind === 'text' && f.str === '가뒀다.')).toBe(true);
  });
});

describe('고누', () => {
  it('1단계: 닭이 모인 데 발밑에 고누판(둘레 110, 5초)을 그린다. 판이 닭을 끌고 느리게 하고, 걷힐 때 남은 닭에 피해 12', () => {
    const { world, player } = setup('gonu');
    const mid = [hen(world, 200, 0), hen(world, 215, 15), hen(world, 190, -12)];
    const edge = hen(world, 290, 40);
    firstCast(world, player, 'gonu');
    const board = zonesOf(world, 'gonu');
    expect(board.length).toBe(1);
    expect(radius(board[0]!)).toBeCloseTo(110, 6);
    expect(board[0]!.color).toBe(P.ice);
    const d0 = Math.hypot(edge.x - board[0]!.x, edge.y - board[0]!.y);
    runTicks(world, sec(1));
    expect(Math.hypot(edge.x - board[0]!.x, edge.y - board[0]!.y)).toBeLessThan(d0 - 30);
    expect(has(mid[0]!, 'slow')).toBe(true);
    expect(has(mid[0]!, 'chill') || has(mid[0]!, 'freeze')).toBe(true);
    world.fx.length = 0;
    runTicks(world, sec(4.2));
    const want = 12 * (mid[0]!.def.resist?.frost ?? 1);
    for (const e of [...mid, edge]) expect(world.fx.some((f) => f.kind === 'hit' && f.id === e.id && Math.abs((f.n ?? 0) - want) < 1e-6)).toBe(true);
    expect(world.fx.some((f) => f.kind === 'ring' && f.c === P.ice && Math.abs((f.s ?? 0) - 110) < 1e-6)).toBe(true);
  });

  it('360 안에 닭이 없으면 그리지 않고 0.5초 뒤에 다시 본다', () => {
    const { world, player } = setup('gonu');
    hen(world, 500, 0);
    expect(retry(world, player, 'gonu')).toBeCloseTo(0.5, 1);
    expect(zonesOf(world, 'gonu').length).toBe(0);
  });

  it('2단계: 판이 걷힐 때 얼어 있는 닭은 깨진다(피해 30)', () => {
    const { world, player } = setup('gonu', 2);
    const e = hen(world, 200, 0);
    firstCast(world, player, 'gonu');
    runTicks(world, sec(4.6));
    playerCtx(player).applyStatus(e, { id: 'freeze', power: 1, duration: 1.6 });
    world.fx.length = 0;
    runTicks(world, sec(0.6));
    const want = 30 * (e.def.resist?.frost ?? 1);
    expect(world.fx.some((f) => f.kind === 'hit' && f.id === e.id && Math.abs((f.n ?? 0) - want) < 1e-6)).toBe(true);
    expect(world.fx.some((f) => f.kind === 'shell' && f.c === P.ice)).toBe(true);
  });

  it('3단계: 판 위의 말이 1초마다 뛰며 닭을 친다. 4단계: 판이 둘레 130 으로 넓어지고 세게 끈다. 5단계: 판을 둘 그린다', () => {
    const three = setup('gonu', 3);
    const piece = hen(three.world, 200, 0);
    firstCast(three.world, three.player, 'gonu');
    three.world.fx.length = 0;
    runTicks(three.world, sec(4.9));
    expect(three.world.fx.filter((f) => f.kind === 'spark' && f.c === P.ice).length).toBe(4);
    // 뛸 때마다 피해 8 과 서리 0.25
    expect(hitsOf(three.world, piece, 8, 'frost')).toBe(4);

    const pullOf = (lv: number): [number, number] => {
      const { world, player } = setup('gonu', lv);
      hen(world, 200, 0);
      hen(world, 210, 10);
      const edge = hen(world, 315, 0);
      firstCast(world, player, 'gonu');
      const z = zonesOf(world, 'gonu')[0]!;
      const d0 = Math.hypot(edge.x - z.x, edge.y - z.y);
      runTicks(world, sec(0.6));
      return [radius(z), d0 - Math.hypot(edge.x - z.x, edge.y - z.y)];
    };
    const [r3, p3] = pullOf(3);
    const [r4, p4] = pullOf(4);
    expect(r3).toBeCloseTo(110, 6);
    expect(r4).toBeCloseTo(130, 6);
    expect(p4).toBeGreaterThan(p3 * 1.8);

    const five = setup('gonu', 5);
    hen(five.world, 200, 0);
    hen(five.world, 210, 10);
    hen(five.world, -200, 0);
    firstCast(five.world, five.player, 'gonu');
    expect(zonesOf(five.world, 'gonu').length).toBe(2);
    const lone = setup('gonu', 5);
    hen(lone.world, 200, 0);
    hen(lone.world, 260, 0);
    firstCast(lone.world, lone.player, 'gonu');
    expect(zonesOf(lone.world, 'gonu').length).toBe(1);
  });

  it('비기 참고누(얼음끌): 말이 세 번 뛰면 판에서 가장 지친 닭 하나를 뺀다. 「꼰.」', () => {
    const { world, player, log } = setup('gonu', 5, 'eoreumkkeul');
    hen(world, 200, 0);
    hen(world, 215, 12);
    const weak = hen(world, 190, -14);
    weak.hp = weak.maxHp * 0.2;
    firstCast(world, player, 'gonu');
    runTicks(world, sec(3.2));
    expect(weak.dead).toBe(true);
    expect(log.kills.some((k) => k.enemyId === weak.id && k.source.kind === 'skill' && k.source.id === 'gonu')).toBe(true);
    expect(world.fx.some((f) => f.kind === 'text' && f.str === '꼰.')).toBe(true);
  });
});

/** 진짜 싸움 한 판: 연출가가 무리를 내고, 봇이 기준 연장(족제비의 새총)으로 싸운다. 재주는 다 5단계, 열쇠를 주면 그 패를 쥐어 비기를 연다 */
interface Brawl {
  kills: Record<string, number>;
  seen: Set<string>;
  /** 낙화놀이의 불티 수, 그 가운데 같은 틱 같은 자리에서 닭이 맞은 수 */
  rain: number;
  rainHits: number;
  frozen: number;
  says: string[];
  digest: string;
}

function brawl(skills: Array<[string, string | null]>, cards: string[], seconds: number, seed = 11): Brawl {
  const { world, player, log } = makeTestWorld({ seed, idle: false, props: true, spec: { objective: 'survive', budget: 40, hpMul: 1.5 } });
  for (const s of [...player.skills]) removeSkill(player, s.defId);
  // 오래 싸우게 맞지 않는다. 회피 · 걸음 · 겨눔은 봇이 한다
  player.iframes = 1e9;
  for (const [id, key] of skills) {
    expect(giveSkill(player, id)).toBe(true);
    for (let i = 1; i < 5; i++) upgradeSkill(player, id);
    if (key === null) continue;
    giveCard(player, key);
    expect(awakenSkill(player, id)).toBe(true);
  }
  for (const c of cards) giveCard(player, c);
  const out: Brawl = { kills: {}, seen: new Set(), rain: 0, rainHits: 0, frozen: 0, says: [], digest: '' };
  const frames: Array<InputFrame | null> = [];
  const wasFrozen = new Set<number>();
  for (let i = 0; i < sec(seconds); i++) {
    botInputs(world, frames, 1);
    world.step(frames);
    for (const p of world.projectiles) if (!p.dead && p.team === 0) out.seen.add(p.defId);
    for (const z of world.zones) if (!z.dead && z.team === 0) out.seen.add(`zone:${z.visual}`);
    for (const a of world.allies) if (!a.dead) out.seen.add(`ally:${a.defId}`);
    for (const e of world.enemies) {
      expect(Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.hp)).toBe(true);
      if (e.dead || !has(e, 'freeze') || wasFrozen.has(e.id)) continue;
      wasFrozen.add(e.id);
      out.frozen++;
    }
    for (const f of world.fx) {
      if (f.kind === 'text' && f.str !== undefined) out.says.push(f.str);
      if (f.kind !== 'snow' || f.c !== P.wisp) continue;
      out.rain++;
      if (world.fx.some((h) => (h.kind === 'hit' || h.kind === 'crit') && (h.n ?? 0) > 0 && Math.hypot(h.x - f.x, h.y - f.y) < 1)) out.rainHits++;
    }
    world.fx.length = 0;
  }
  for (const k of log.kills) {
    const id = k.source.kind === 'skill' ? k.source.id : k.source.kind;
    out.kills[id] = (out.kills[id] ?? 0) + 1;
  }
  expect(Number.isFinite(player.x) && Number.isFinite(player.y)).toBe(true);
  out.digest = [world.tick, log.kills.length, Math.round(player.x), Math.round(player.y), world.enemies.filter((e) => !e.dead).length].join('/');
  return out;
}

describe('함께 들기: 진짜 싸움에서', () => {
  const FIRE: Array<[string, string]> = [
    ['jwibulnori', 'deulbul'],
    ['bulkkonnori', 'hwayak'],
    ['gossaum', 'bonghwa'],
  ];

  it('불 셋(쥐불놀이 · 불꽃놀이 · 고싸움, 비기)이 기준 연장 · 불 패와 함께 닭을 잡는다. 같은 씨앗이면 같은 판이다', () => {
    const a = brawl(FIRE, ['bulttong'], 40);
    for (const id of ['jwibulnori', 'bulkkonnori', 'gossaum']) expect(a.kills[id] ?? 0, id).toBeGreaterThan(0);
    for (const id of ['p.firecan', 'p.firetoss', 'p.bulkkot', 'p.bulti', 'p.go', 'zone:fire']) expect(a.seen.has(id), id).toBe(true);
    // 낙화놀이: 불티가 떨어진 자리마다 닭이 맞는다(밤손님 둘레 300 안의 닭에만 내려서, 물러나며 싸우면 드물다)
    expect(a.rain).toBeGreaterThan(2);
    expect(a.rainHits).toBe(a.rain);
    expect(brawl(FIRE, ['bulttong'], 40).digest).toBe(a.digest);
  });

  it('서리 셋(팽이치기 · 썰매타기 · 고누, 5단계)이면 서리 패 없이도 닭이 얼고, 언 닭을 팽이가 갈아 조각을 낸다', () => {
    const bare = brawl(
      [
        ['paengichigi', null],
        ['sseolmae', null],
        ['gonu', null],
      ],
      [],
      40,
      5,
    );
    for (const id of ['paengichigi', 'sseolmae', 'gonu']) expect(bare.kills[id] ?? 0, id).toBeGreaterThan(0);
    for (const id of ['ally:paengi', 'p.iceshard', 'zone:frost', 'zone:gonu']) expect(bare.seen.has(id), id).toBe(true);
    expect(bare.frozen).toBeGreaterThan(5);
    // 비기와 서리 패를 더하면 고누판이 닭을 뺀다
    const keyed = brawl(
      [
        ['paengichigi', 'doenseori'],
        ['sseolmae', 'seoritbal'],
        ['gonu', 'eoreumkkeul'],
      ],
      ['gwansol'],
      40,
      5,
    );
    expect(keyed.says).toContain('꼰.');
    expect(keyed.kills.gonu ?? 0).toBeGreaterThan(0);
  });
});
