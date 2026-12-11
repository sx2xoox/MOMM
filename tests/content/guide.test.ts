/**
 * docs/CONTENT_GUIDE.md 가 참인지 본다.
 *  1. 안내서의 코드는 이 폴더의 _guide 파일(콘텐츠 예시)이나 이 파일(시험 방법)에서 그대로 옮긴 것이다.
 *     안내서에는 id 앞의 'guide-' 만 빼고 싣는다. 하나라도 어긋나면 실패한다.
 *  2. 예시마다 엔진 위에서 실제로 돈다: 연장은 쏘아 맞히고, 닭은 전조를 보인 뒤 찧고, 우두머리는 경계에서 단계를 바꾼다.
 * 게임 콘텐츠(@/content)는 싣지 않는다. 예시만 등록된 세상에서 돌아야 예시가 다른 것에 기대지 않는다.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { icons } from '@/render/icons';
import type { IconSpec } from '@/render/look';
import { MIN_WINDUP } from '@/sim';
import {
  Achievements,
  Affixes,
  Allies,
  Biomes,
  Bosses,
  Cards,
  Characters,
  Enemies,
  Events,
  Lores,
  MetaUpgrades,
  Mutators,
  Projectiles,
  Props,
  Sets,
  Skills,
  Stories,
  Weapons,
} from '@/sim/registry';
import type { Described } from '@/sim/types';
import { describe, expect, it } from 'vitest';
import { Rng } from '@/core/rng';
import { enemyEvery } from '@/content/_lib/clock';
import { freshSave } from '@/meta/defaults';
import { settle } from '@/meta/progress';
import { upgradeMods, upgradePerks } from '@/meta/upgrades';
import { composeFlock } from '@/sim/director';
import { buildRunMods, isOpen, rollOutcomes, Run, storyDue } from '@/sim/run';
import {
  chargeShot,
  countFx,
  enemyCtx,
  giveCard,
  giveSkill,
  holdStill,
  makeTestWorld,
  openEventNode,
  playerCtx,
  runTicks,
  spawnTestEnemy,
  upgradeWeapon,
} from '@/sim/testkit';
import type { TestWorldOpts } from '@/sim/testkit';
import type { RunConfig } from '@/sim/types';

// 예시를 전부 등록한다 (파일을 두면 실리는 src/content 와 같은 방식)
import.meta.glob('./_guide/**/*.ts', { eager: true });
const FIXTURES = import.meta.glob('./_guide/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const GUIDE = read('../../docs/CONTENT_GUIDE.md');
const SELF = read('./guide.test.ts');
const shown = (src: string): string => src.replaceAll('guide-', '');

/** 안내서 안의 ```ts 덩어리. path 는 바로 위 줄에 `src/content/…` 로 적힌 파일 이름(없으면 null) */
function codeBlocks(md: string): Array<{ path: string | null; code: string; line: number }> {
  const out: Array<{ path: string | null; code: string; line: number }> = [];
  const lines = md.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] !== '```ts') continue;
    let j = i + 1;
    while (j < lines.length && lines[j] !== '```') j++;
    let k = i - 1;
    while (k >= 0 && lines[k].trim() === '') k--;
    const m = k >= 0 ? /^`src\/content\/([\w./-]+\.ts)`$/.exec(lines[k].trim()) : null;
    out.push({ path: m ? m[1] : null, code: lines.slice(i + 1, j).join('\n'), line: i + 1 });
    i = j;
  }
  return out;
}

/** 덩어리의 줄들이 (앞뒤 빈칸을 떼고 보면) 이 파일 안에 차례대로 붙어 있는가 */
function excerptOf(code: string, src: string): boolean {
  const want = code.split('\n').map((l) => l.trim()).filter((l) => l !== '');
  const have = src.split('\n').map((l) => l.trim()).filter((l) => l !== '');
  if (want.length === 0) return false;
  for (let i = 0; i + want.length <= have.length; i++) {
    let ok = true;
    for (let k = 0; k < want.length && ok; k++) ok = have[i + k] === want[k];
    if (ok) return true;
  }
  return false;
}

/** 시험 세상: 예시 밤손님이 예시 무대에 선다 */
function guideWorld(over: TestWorldOpts = {}): ReturnType<typeof makeTestWorld> {
  return makeTestWorld({ charId: 'guide-gosumdochi', ...over, spec: { biomeId: 'guide-jangteo', ...over.spec } });
}

describe('안내서와 예시 파일', () => {
  it('안내서의 콘텐츠 파일은 _guide 의 예시와 글자 하나까지 같다', () => {
    const blocks = codeBlocks(GUIDE).filter((b) => b.path !== null);
    const byPath = new Map(blocks.map((b) => [b.path!, b]));
    const problems: string[] = [];
    for (const [file, raw] of Object.entries(FIXTURES)) {
      const path = file.replace('./_guide/', '');
      const b = byPath.get(path);
      if (b === undefined) problems.push(`안내서에 src/content/${path} 가 없다`);
      else if (b.code.trimEnd() !== shown(raw).trimEnd()) problems.push(`안내서 ${b.line}줄의 src/content/${path} 가 예시 파일과 다르다`);
    }
    for (const b of blocks) {
      if (FIXTURES[`./_guide/${b.path}`] === undefined) problems.push(`안내서 ${b.line}줄의 src/content/${b.path} 에 해당하는 예시 파일이 없다`);
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });

  it('안내서의 나머지 코드는 이 시험 파일에서 그대로 옮긴 것이다', () => {
    const loose = codeBlocks(GUIDE).filter((b) => b.path === null);
    expect(loose.length).toBeGreaterThan(0);
    const bad = loose.filter((b) => !excerptOf(b.code, shown(SELF))).map((b) => `안내서 ${b.line}줄의 코드가 guide.test.ts 에 없다`);
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('등록된 것은 예시뿐이고, id 는 전부 guide- 로 시작한다', () => {
    const all = [
      Projectiles, Weapons, Skills, Cards, Sets, Allies, Characters, Enemies, Affixes, Bosses,
      Props, Biomes, Events, Stories, Lores, Mutators, MetaUpgrades, Achievements,
    ].flatMap((r) => r.ids());
    expect(all.length).toBe(Object.keys(FIXTURES).length);
    for (const id of all) expect(id.startsWith('guide-'), id).toBe(true);
  });

  it('예시는 글 길이·도안·전조 규칙을 지킨다 (전부는 tests/content/rules.test.ts 가 본다)', () => {
    const problems: string[] = [];
    const len = (s: string): number => [...s].length;
    const described = (id: string, d: Described): void => {
      if (len(d.name.ko) > 10) problems.push(`${id} name`);
      if (len(d.desc.ko) > 34) problems.push(`${id} desc`);
      if ((d.detail ?? []).length > 3 || (d.detail ?? []).some((t) => len(t.ko) > 34)) problems.push(`${id} detail`);
    };
    const icon = (id: string, i: IconSpec): void => {
      if (!icons.has(i.motif)) problems.push(`${id} icon.motif ${i.motif}`);
    };
    const texts: Array<[string, Described]> = [
      ...[...Weapons.all(), ...Skills.all(), ...Cards.all(), ...Sets.all(), ...Mutators.all(), ...MetaUpgrades.all(), ...Achievements.all()].map(
        (d): [string, Described] => [d.id, d],
      ),
      ...Characters.all().flatMap((d): Array<[string, Described]> => [
        [d.id, d.passive],
        [d.id, d.active],
      ]),
    ];
    for (const [id, d] of texts) described(id, d);
    const pictures: Array<[string, IconSpec]> = [
      ...[...Weapons.all(), ...Skills.all(), ...Cards.all(), ...Events.all(), ...MetaUpgrades.all()].map((d): [string, IconSpec] => [d.id, d.icon]),
      ...Characters.all().map((d): [string, IconSpec] => [d.id, d.active.icon]),
    ];
    for (const [id, i] of pictures) icon(id, i);
    for (const d of Enemies.all()) {
      for (const a of d.attacks ?? []) if (a.windup < MIN_WINDUP) problems.push(`${d.id} windup ${a.windup}`);
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });
});

describe('밤손님 쪽', () => {
  it('연장: 돌팔매가 돌을 던져 닭을 맞힌다', () => {
    const { world, player } = guideWorld();
    const e = spawnTestEnemy(world, 'guide-bangadak', 200, 0);
    holdStill(e);
    runTicks(world, 60, { fire: true, aim: 0 });
    expect(player.weapon.shots).toBeGreaterThanOrEqual(2);
    expect(e.hp).toBeLessThan(e.maxHp);
  });

  it('연장: 4단계부터 두 알, 각성하면 꿰뚫는다', () => {
    const { world, player } = guideWorld();
    for (let i = 0; i < 3; i++) upgradeWeapon(player);
    expect(player.weapon.level).toBe(4);
    runTicks(world, 60, { fire: true, aim: 0 }, () => player.weapon.shots > 0);
    const stones = world.projectiles.filter((p) => p.defId === 'guide-p.dol');
    expect(stones.length).toBe(2);
    expect(stones.every((p) => p.pierce === 0)).toBe(true);
    player.weapon.awakened = true;
    runTicks(world, 60, { fire: true, aim: 0 }, () => player.weapon.shots > 1);
    expect(world.projectiles.filter((p) => p.defId === 'guide-p.dol' && p.pierce === 2).length).toBe(2);
  });

  it('연장: 각궁은 당긴 만큼 세고, 쏜 뒤 0.4초는 당겨지지 않는다', () => {
    const { world, player } = guideWorld({ weaponId: 'guide-gakgung' });
    // 살짝 눌렀다 떼도 0.15 만큼은 당긴 것으로 친다
    const [tap] = chargeShot(world, player, 0);
    expect(tap.damage).toBeCloseTo(8 + 22 * 0.15);
    expect(tap.pierce).toBe(0);
    const [full] = chargeShot(world, player, 0.8);
    expect(full.damage).toBeCloseTo(30);
    expect(full.pierce).toBe(2);
    expect(player.weapon.shots).toBe(2);
    // 쏜 뒤 0.4초(1 / rate) 동안은 눌러도 당겨지지 않는다
    runTicks(world, 20, { fire: true, aim: 0 });
    expect(player.weapon.charge).toBe(0);
    runTicks(world, 10, { fire: true, aim: 0 });
    expect(player.weapon.charge).toBeGreaterThan(0);
    // 다 당긴 채 쥐고 있어도 저절로 나가지 않는다
    runTicks(world, 120, { fire: true, aim: 0 });
    expect(player.weapon.charge).toBe(1);
    expect(player.weapon.shots).toBe(2);
  });

  it('재주: 석전은 닭이 있어야 나가고, 떨어진 돌이 둘레를 친다', () => {
    const { world, player } = guideWorld();
    giveSkill(player, 'guide-seokjeon');
    runTicks(world, 120);
    expect(world.projectiles.length).toBe(0);
    const e = spawnTestEnemy(world, 'guide-bangadak', 250, 0);
    holdStill(e);
    let thrown = 0;
    runTicks(world, 180, {}, () => {
      thrown = Math.max(thrown, world.projectiles.filter((p) => p.defId === 'guide-p.seokjeon').length);
      return e.hp < e.maxHp;
    });
    expect(thrown).toBe(2);
    expect(e.hp).toBeLessThan(e.maxHp);
  });

  it('재주: 닿을 닭이 없으면 석전은 제 재사용만 4초 돌려받는다', () => {
    const { world, player } = guideWorld();
    giveSkill(player, 'guide-seokjeon');
    const e = spawnTestEnemy(world, 'guide-bangadak', 600, 0);
    holdStill(e);
    // 고유 재주를 먼저 써 둔다(재사용 10초). refund 에 id 를 주었으니 이쪽은 줄지 않는다
    runTicks(world, 1, { skill: true });
    let top = 0;
    runTicks(world, 120, {}, () => {
      top = Math.max(top, player.skills[0].cd);
      return false;
    });
    expect(top).toBeCloseTo(1, 1);
    expect(world.projectiles.length).toBe(0);
    expect(player.activeCd).toBeGreaterThan(7);
  });

  it('패: 모를 쥐면 연장의 다섯 번째 타격이 치명타다', () => {
    const { world, player } = guideWorld();
    giveCard(player, 'guide-mo');
    expect(player.stats.get('critMult')).toBeCloseTo(1.6);
    // 운에 맡기는 치명타를 끄고 패가 낸 것만 센다
    player.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
    const e = spawnTestEnemy(world, 'guide-bangadak', 100, 0, { hpMul: 100 });
    const ctx = playerCtx(player);
    for (let i = 0; i < 4; i++) ctx.hit(e, { damage: 1 });
    expect(countFx(world, 'crit')).toBe(0);
    ctx.hit(e, { damage: 1 });
    expect(countFx(world, 'crit')).toBe(1);
  });

  it('족보: 복 기운 3장이면 윷판이 서고, 치명타마다 엽전이 든다', () => {
    const { world, player, log } = guideWorld();
    for (let i = 0; i < 3; i++) giveCard(player, 'guide-mo');
    expect(player.sets).toContain('guide-yutpan');
    expect(log.counters['set:guide-yutpan']).toBe(1);
    expect(player.stats.get('critChance')).toBeCloseTo(0.1);
    const e = spawnTestEnemy(world, 'guide-bangadak', 100, 0, { hpMul: 100 });
    playerCtx(player).hit(e, { damage: 1, critAdd: 1 });
    expect(player.coins).toBe(1);
    expect(log.coins).toBe(1);
  });

  it('밤손님: 고슴도치의 고유 재주와 바늘방석', () => {
    const { world, player } = guideWorld();
    expect(player.maxHp).toBe(120);
    expect(player.dashMax).toBe(1);
    expect(player.stats.get('thorns')).toBe(4);
    const e = spawnTestEnemy(world, 'guide-bangadak', 60, 0);
    holdStill(e);
    runTicks(world, 1, { skill: true });
    expect(e.hp).toBeLessThan(e.maxHp);
    expect(player.iframes).toBeGreaterThan(0.9);
    expect(player.activeCd).toBeGreaterThan(9);
    // 맞으면 2초 동안 단단해진다
    player.iframes = 0;
    enemyCtx(world).hurtPlayersIn(null, player.x, player.y, 30, 10);
    expect(player.damageTaken).toBeGreaterThan(0);
    expect(player.stats.get('armor')).toBe(3);
    runTicks(world, 130);
    expect(player.stats.get('armor')).toBe(0);
  });

  it('아군: 달토끼가 닭에게 뛰어가 찧고, 수명이 다하면 물러난다', () => {
    const { world, player } = guideWorld();
    const e = spawnTestEnemy(world, 'guide-bangadak', 150, 0);
    holdStill(e);
    const ally = playerCtx(player).summon('guide-dalttokki', 0, 0);
    expect(ally).not.toBeNull();
    runTicks(world, 120);
    expect(ally!.x).toBeGreaterThan(100);
    expect(e.hp).toBeLessThan(e.maxHp);
    runTicks(world, 8 * 60);
    expect(world.allies.length).toBe(0);
  });
});

describe('닭 쪽', () => {
  it('닭: 방아닭은 전조 원을 깔고, 전조가 끝난 뒤에 찧는다', () => {
    const { world, player } = guideWorld();
    player.iframes = 0;
    const e = spawnTestEnemy(world, 'guide-bangadak', 45, 0);
    const start = runTicks(world, 300, {}, () => e.anim === 'windup');
    expect(e.anim).toBe('windup');
    const tele = world.zones.find((z) => z.team === 1 && z.visual === 'telegraph');
    expect(tele?.shape).toEqual({ kind: 'circle', r: 70 });
    expect(player.damageTaken).toBe(0);
    const wait = runTicks(world, 120, {}, () => player.damageTaken > 0);
    expect(wait).toBeGreaterThanOrEqual(Math.floor(0.6 * 60));
    expect(player.damageTaken).toBeCloseTo(12);
    expect(start).toBeGreaterThan(0);
  });

  it('탄: 감씨는 휘고, args[0] 을 주면 그 쪽으로 휜다', () => {
    const { world } = guideWorld();
    const e = spawnTestEnemy(world, 'guide-bangadak', 0, -300);
    holdStill(e);
    const ectx = enemyCtx(world);
    ectx.shoot(e, { proj: 'guide-eb.gamssi', angle: 0, speed: 200, damage: 8 });
    ectx.shoot(e, { proj: 'guide-eb.gamssi', angle: 0, speed: 200, damage: 8, args: [-0.9] });
    runTicks(world, 30);
    const [a, b] = world.projectiles.filter((p) => p.defId === 'guide-eb.gamssi');
    expect(a.angle).toBeGreaterThan(0.3);
    expect(b.angle).toBeLessThan(-0.3);
  });

  it('수식어: 배부른 닭은 체력과 몸집이 커진다', () => {
    const { world } = guideWorld();
    const e = spawnTestEnemy(world, 'guide-bangadak', 300, 0, { affixes: ['guide-baebureun'] });
    expect(e.affixes).toEqual(['guide-baebureun']);
    expect(e.maxHp).toBeCloseTo(40 * 1.6);
    expect(e.scale).toBeCloseTo(1.15);
  });

  it('우두머리: 꼬꼬대감은 체력 절반에서 멈췄다가 2단계로 넘어가 방아닭을 부른다', () => {
    const { world, player } = guideWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 'guide-kkokkodaegam' } });
    player.iframes = 1e9;
    const boss = world.getEnemy(world.combat.bossId)!;
    expect(boss.defId).toBe('guide-kkokkodaegam');
    runTicks(world, 600, {}, () => !boss.boss!.invuln);
    // 한 방에 단계를 건너뛰지 못한다: 경계(50%)에서 멈춘다
    playerCtx(player).hit(boss, { damage: 1e7, raw: true });
    expect(boss.hp).toBeCloseTo(boss.maxHp * 0.5);
    runTicks(world, 1);
    expect(boss.boss!.phase).toBe(1);
    expect(countFx(world, 'bossPhase')).toBe(1);
    // enter 는 다음 틱부터 돈다: 단계가 바뀐 틱에는 아직 대사가 없다
    expect(boss.boss!.bark).toBeNull();
    runTicks(world, 1);
    expect(boss.boss!.bark?.ko).toBe('어허, 예가 어디라고.');
    runTicks(world, 120);
    expect(world.enemies.filter((x) => x.defId === 'guide-bangadak').length).toBe(3);
  });

  it('우두머리: 꼬꼬대감의 돌진은 몸보다 먼저 닿는다', () => {
    const { world, player } = guideWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 'guide-kkokkodaegam' } });
    const boss = world.getEnemy(world.combat.bossId)!;
    // 맞을 때마다 받은 피해를 그대로 적으려고 바늘방석의 단단해지기를 끈다
    player.stats.setMods('test', [{ stat: 'armor', mult: 0 }]);
    runTicks(world, 600, {}, () => !boss.boss!.invuln);
    const hits: number[] = [];
    let seen = 0;
    runTicks(world, 20 * 60, {}, () => {
      if (player.damageTaken > seen) hits.push(Math.round(player.damageTaken - seen));
      seen = player.damageTaken;
      player.hp = player.maxHp;
      return false;
    });
    expect(hits).toContain(16);
    expect(hits).not.toContain(12);
  });
});

describe('닭 쪽 도우미', () => {
  it('시계: enemyEvery 는 닭마다, key 마다 따로 돈다', () => {
    const { world } = guideWorld();
    const a = spawnTestEnemy(world, 'guide-bangadak', 300, 0);
    const b = spawnTestEnemy(world, 'guide-bangadak', -300, 0);
    const ectx = enemyCtx(world);
    let na = 0;
    let nb = 0;
    // 닭의 onTick 에서 쓰는 꼴: if (enemyEvery(e, ctx, 'peck', 1)) { … }
    runTicks(world, 125, {}, () => {
      if (enemyEvery(a, ectx, 'peck', 1)) na++;
      if (enemyEvery(b, ectx, 'peck', 0.5)) nb++;
      return false;
    });
    expect(na).toBe(2);
    expect(nb).toBe(4);
    expect(a.data['every:peck']).toBeCloseTo(3, 1);
  });
});

describe('싸움터', () => {
  it('경·소품: 장터에는 장작더미가 놓이고, 장작더미는 부서진다', () => {
    const { world } = guideWorld({ props: true });
    expect(world.arena.biomeId).toBe('guide-jangteo');
    expect(world.arena.ground).toBe('alley');
    expect(world.props.length).toBeGreaterThan(0);
    expect(world.props.every((p) => p.defId === 'guide-jangjakdeomi' && p.hp === 24)).toBe(true);
    const prop = world.props[0];
    const side = prop.x > 0 ? -1 : 1;
    const ctx = playerCtx(world.players[0]);
    ctx.shoot({ proj: 'guide-p.dol', x: prop.x + side * 70, y: prop.y, angle: side > 0 ? Math.PI : 0, speed: 600, damage: 30, raw: true });
    runTicks(world, 60, {}, () => prop.dead);
    expect(prop.dead).toBe(true);
    expect(countFx(world, 'propBreak')).toBe(1);
  });

  it('경: 무리는 장터의 spawns 에서 짠다', () => {
    const { world } = guideWorld();
    const flock = composeFlock(world, 12);
    expect(flock.length).toBeGreaterThan(0);
    expect(flock.every((m) => m.enemy === 'guide-bangadak')).toBe(true);
  });
});

describe('판과 굴', () => {
  const config: RunConfig = {
    seed: 'guide',
    mode: 'story',
    depth: 0,
    whims: [],
    players: [{ slot: 0, name: '시험', charId: 'guide-gosumdochi', local: true }],
    metaMods: [[]],
    perks: [[]],
    unlocked: [],
  };

  it('사건: 돌탑의 말을 고르면 결과가 밤손님에게 든다', () => {
    const run = Run.create(config, { seenStory: () => true });
    expect(run.phase).toBe('map');
    // 경이 장터 하나뿐이라 가장 가까운 경으로 고른다
    expect(run.biomeId).toBe('guide-jangteo');
    // 다음 길목 하나를 사건으로 바꿔 들어간다. 등록된 사건이 돌탑 하나라 돌탑이 나온다
    expect(openEventNode(run)).toBe('guide-doltap');
    const p = run.world.players[0];
    p.hp = p.maxHp;
    // 엽전이 10닢 없으면 첫 말은 고를 수 없다
    expect(run.eventChoose(0)).toBe(false);
    expect(run.eventChoose(1)).toBe(true);
    expect(p.coins).toBe(15);
    expect(p.hp).toBe(p.maxHp - 12);
    const done = run.offer;
    expect(done?.kind === 'event' && done.gains).toEqual([
      { type: 'coins', n: 15 },
      { type: 'hurt', n: 12 },
    ]);
    // 결과를 읽고 넘어간다. 결과에 fight 가 있었다면 여기서 싸움이 선다
    expect(run.eventDone()).toBe(true);
    expect(run.phase).toBe('map');
  });

  it('사건: 확률이 걸린 말은 굴려서 한쪽만 남는다', () => {
    const choice = Events.get('guide-doltap').choices[0];
    // 판 안의 굴림은 판의 씨앗 · 경 · 길목 · 말 번호로 정해진다. 양쪽을 다 보려면 씨앗을 바꿔 가며 직접 굴린다
    const seen = new Set<string>();
    for (let s = 0; s < 40; s++) for (const o of rollOutcomes(choice.outcome, new Rng(s))) seen.add(o.type);
    expect([...seen].sort()).toEqual(['card', 'heal']);
  });

  it('이야기: 이경에 들어설 때 장터 토막이 나온다', () => {
    expect(storyDue('act:2', () => false)).toBe('guide-st.jangteo');
    expect(storyDue('act:2', (id) => id === 'guide-st.jangteo')).toBeNull();
  });

  it('도감·업적: 카운터가 차면 열리고, 업적이 고슴도치를 푼다', () => {
    const d = freshSave(0);
    d.counters['kill:guide-bangadak'] = 30;
    // settle 의 둘째 값은 업적을 이룬 때로 적힐 시각(ms)이다. 시험에서는 아무 수나 준다
    expect(settle(d, 1).lore).toEqual(['guide-lo.bangadak']);
    expect(isOpen(Characters.get('guide-gosumdochi'), new Set())).toBe(false);
    d.counters['kill:guide-bangadak'] = 100;
    const gains = settle(d, 2);
    expect(gains.achievements).toEqual(['guide-ach.bangadak']);
    expect(gains.unlocks).toEqual(['guide-gosumdochi']);
    expect(gains.feathers).toBe(30);
    expect(isOpen(Characters.get('guide-gosumdochi'), new Set(gains.unlocks))).toBe(true);
  });

  it('변덕: 배고픈 밤을 켜면 닭이 빨라지고 깃털 배율이 붙는다', () => {
    expect(buildRunMods(0, []).mods.enemySpeed).toBe(1);
    const { mods, bounty } = buildRunMods(0, ['guide-baegopeun']);
    expect(mods.enemySpeed).toBeCloseTo(1.15);
    expect(bounty).toBeCloseTo(0.15);
  });

  it('살림: 장독대 2단계면 최대 체력 +10', () => {
    expect(upgradeMods({ 'guide-jangdokdae': 2 })).toEqual([{ stat: 'maxHp', add: 10 }]);
    expect(upgradePerks({ 'guide-jangdokdae': 2 })).toEqual([]);
    expect(MetaUpgrades.get('guide-jangdokdae').cost(0)).toBe(20);
  });
});
