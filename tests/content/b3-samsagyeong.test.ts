/**
 * 묶음 B3 — 삼경 · 사경 우두머리 셋 (docs/plan/bosses.md 6 · 7 · 8장): 달걀귀신 · 무정란 · 흰닭,
 * 곁닭 헛것 · 곁알, 탄 eb.gust.
 * 무늬를 하나씩 끼워 돌려(force) 전조가 먼저 서는지, 고유 규칙(숨바꼭질 · 틈 · 깃보라 띠)이 설계서대로 도는지 본다.
 * 마지막에 세 싸움을 처음부터 끝까지 돌려 본다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/content';
import { allProblems, checkContent, registeredContent } from '@/content/_lib/gate';
import type { ContentSet } from '@/content/_lib/gate';
import { DG, MODE, slotKey } from '@/content/enemies/heotgeot';
import { GA, SHELL_R, SLOT_ARC, phiOf, shellOf } from '@/content/enemies/gyeotal';
import { P } from '@/render/palette';
import { Bosses, Enemies, Projectiles } from '@/sim/registry';
import type { SimEnemy, SimPlayer, SimZone } from '@/sim/internal';
import { enemyCtx, input, makeTestWorld, playerCtx, removeSkill, runTicks, spawnTestEnemy } from '@/sim/testkit';
import type { BossCtx, BossDef, Enemy, Player, Projectile } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';
import { HUINDAK } from '@/content/bosses/huindak';
import { BOSS_LOOKS as LOOKS_A } from '../../tools/gallery/sections/boss-art-a';
import { BOSS_LOOKS as LOOKS_B } from '../../tools/gallery/sections/boss-art-b';
import { gateEnv } from './_gate';

const BOSS_IDS = ['dalgyalgwisin', 'mujeongran', 'huindak'];
const ENEMY_IDS = ['heotgeot', 'gyeotal'];
const PROJ_IDS = ['eb.gust'];
const SOURCES = import.meta.glob(
  [
    '/src/content/bosses/dalgyalgwisin.ts',
    '/src/content/bosses/mujeongran.ts',
    '/src/content/bosses/huindak.ts',
    '/src/content/enemies/heotgeot.ts',
    '/src/content/enemies/gyeotal.ts',
    '/src/content/projectiles/eb-gust.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

// ── 시험 손잡이 ─────────────────────────────────────────────────────────────

const M_REST = 2;
const M_PATTERN = 3;

interface Run {
  def: BossDef;
  ctx: BossCtx;
  mode: number;
  script: Generator<number, unknown, void> | null;
  scriptWait: number;
  scriptT: number;
  current: number;
  cds: number[];
}

const runOf = (boss: Enemy): Run => (boss as SimEnemy).bossRun as unknown as Run;
const sec = (s: number): number => Math.round(s / DT);
const alive = (world: World, id: string): Enemy[] => world.enemies.filter((e) => !e.dead && e.defId === id);
const shots = (world: World, id: string): Projectile[] => world.projectiles.filter((p) => !p.dead && p.defId === id);
const zonesOf = (world: World, visual: string, kind?: string): SimZone[] =>
  world.zones.filter((z) => !z.dead && z.team === 1 && z.visual === visual && (kind === undefined || z.shape.kind === kind)) as SimZone[];
const barkOf = (boss: Enemy): string | null => boss.boss!.bark?.ko ?? null;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * 우두머리 싸움 한 판. 밤손님은 맞지 않고(iframes) 재주도 없다. 등장 연출이 끝나 쉬는 때까지 돌린다.
 * 탄 수를 세는 시험이라 지형지물은 걷는다(바위 안에서 난 탄은 곧바로 사라진다)
 */
function bossWorld(bossId: string, act: number, seed = 7): { world: World; player: Player; boss: Enemy } {
  const { world, player } = makeTestWorld({ seed, spec: { objective: 'boss', kind: 'boss', bossId, act } });
  world.props.length = 0;
  world.propGrid.build(world.arena, world.props);
  for (const s of [...player.skills]) removeSkill(player, s.defId);
  player.iframes = 1e9;
  const boss = world.getEnemy(world.combat.bossId)!;
  expect(boss.defId).toBe(bossId);
  // 들어서는 연출이 끝나고 첫 쉼에 들 때까지. 막기가 있는 우두머리는 그 쉼에도 무적일 수 있다(막기와 무적이 같은 것을 말한다)
  runTicks(world, sec(8), {}, () => runOf(boss).mode === M_REST);
  expect(runOf(boss).mode).toBe(M_REST);
  return { world, player, boss };
}

/** 그 단계의 무늬 하나를 지금 돌린다(감싼 것 그대로). 다른 무늬는 재사용을 걸어 둔다 */
function force(boss: Enemy, id: string): void {
  const r = runOf(boss);
  const ph = r.def.phases[boss.boss!.phase]!;
  const k = ph.patterns.findIndex((p) => p.id === id);
  expect(k, `무늬 ${id}`).toBeGreaterThanOrEqual(0);
  r.cds.fill(999);
  r.current = k;
  r.script = ph.patterns[k]!.run(r.ctx);
  r.scriptWait = 0;
  r.scriptT = 0;
  r.mode = M_PATTERN;
}

/** 단계 경계 바로 아래까지 깎고, 들어서는 연출(enter)이 끝날 때까지 돌린다. 지나간 몸짓을 돌려준다 */
function toPhase(world: World, boss: Enemy, phase: number, each?: () => void): string[] {
  const until = runOf(boss).def.phases[phase - 1]!.until;
  const b = boss as SimEnemy;
  b.boss!.invuln = false;
  b.hp = boss.maxHp * until - 5;
  const anims: string[] = [];
  runTicks(world, sec(8), {}, () => {
    if (anims[anims.length - 1] !== boss.anim) anims.push(boss.anim);
    each?.();
    return boss.boss!.phase === phase && runOf(boss).mode === M_REST;
  });
  expect(boss.boss!.phase).toBe(phase);
  expect(runOf(boss).mode).toBe(M_REST);
  return anims;
}

/** 닭 하나를 엔진 길로 쓰러뜨린다(onDeath 가 돈다) */
function smash(player: Player, e: Enemy): void {
  playerCtx(player).hit(e, { damage: e.hp * 10 + 1000, raw: true });
}

/** 밤손님을 한 자리에 붙들어 둔다 */
function pin(player: Player, x: number, y: number): void {
  player.x = x;
  player.y = y;
  player.vx = 0;
  player.vy = 0;
}

/** 밤손님을 붙든 채 n 틱 돌린다. until 이 참이면 멈춘다 */
function hold(world: World, player: Player, x: number, y: number, n: number, until?: () => boolean): number {
  return runTicks(world, n, {}, () => {
    pin(player, x, y);
    return until?.() ?? false;
  });
}

/** 밤손님의 탄 한 발을 (x, y) 에서 (tx, ty) 쪽으로 쏜다. 엔진의 탄 길(부딪힘 · 막기 · 무적)을 그대로 탄다 */
function fireAt(player: Player, x: number, y: number, tx: number, ty: number, damage: number, pierce = 0): Projectile {
  const p = playerCtx(player).shoot({ proj: 'p.pebble', x, y, angle: Math.atan2(ty - y, tx - x), speed: 900, damage, range: 900, pierce, raw: true });
  expect(p).not.toBeNull();
  return p!;
}

/** 이번 틱의 다른 위험(탄 · 전조 칸)을 걷는다. 띠 같은 한 가지만 밤손님을 치게 할 때 */
function quiet(world: World, keepZone: string, keepProj = ''): void {
  for (const p of world.projectiles) if (p.team === 1 && p.defId !== keepProj) p.dead = true;
  for (const z of world.zones) if (z.team === 1 && z.visual !== keepZone) z.dead = true;
}

// ── 문지기 ─────────────────────────────────────────────────────────────────

describe('B3 삼경 · 사경 우두머리: 문지기', () => {
  it('여섯이 다 등록되고 검사를 지난다', () => {
    const all = registeredContent();
    const bosses = all.bosses.filter((d) => BOSS_IDS.includes(d.id));
    const enemies = all.enemies.filter((d) => ENEMY_IDS.includes(d.id));
    const projectiles = all.projectiles.filter((d) => PROJ_IDS.includes(d.id));
    expect(bosses.map((d) => d.id).sort()).toEqual([...BOSS_IDS].sort());
    expect(enemies.map((d) => d.id).sort()).toEqual([...ENEMY_IDS].sort());
    expect(projectiles.map((d) => d.id).sort()).toEqual([...PROJ_IDS].sort());
    const report = checkContent({ bosses, enemies, projectiles } as Partial<ContentSet>, gateEnv({ sources: SOURCES }));
    const problems = allProblems(report);
    expect(problems, problems.join('\n')).toEqual([]);
  });

  it('모습은 갤러리의 BOSS_LOOKS 그대로이고, 덧그림 · 띠 · 단계 경계 · 수치가 설계서대로다', () => {
    expect(Bosses.get('dalgyalgwisin').look).toEqual(LOOKS_A.dalgyalgwisin);
    expect(Bosses.get('mujeongran').look).toEqual(LOOKS_A.mujeongran);
    expect(Bosses.get('huindak').look).toEqual(LOOKS_B.huindak);
    for (const id of BOSS_IDS) expect(Bosses.get(id).overlay).toBe(id);
    expect(Bosses.get('dalgyalgwisin').bar).toEqual({ paper: P.paper, ink: P.inkSoft, seal: '낯', edge: 'shadow' });
    expect(Bosses.get('mujeongran').bar).toEqual({ paper: P.bone, ink: P.ashDark, seal: '빈', edge: 'frost' });
    expect(Bosses.get('huindak').bar).toEqual({ paper: P.white, ink: P.ashDark, seal: '흰', edge: 'feather' });
    expect(Bosses.get('dalgyalgwisin').phases.map((p) => p.until)).toEqual([0.66, 0.33, 0]);
    expect(Bosses.get('mujeongran').phases.map((p) => p.until)).toEqual([0.66, 0.33, 0]);
    expect(Bosses.get('huindak').phases.map((p) => p.until)).toEqual([0.6, 0.25, 0]);
    expect(Bosses.get('dalgyalgwisin')).toMatchObject({ act: 3, hp: 3200, speed: 110, radius: 40, touch: 12, resist: { shadow: 0.5, moon: 1.3 }, theme: 2 });
    expect(Bosses.get('mujeongran')).toMatchObject({ act: 3, hp: 3800, speed: 0, radius: 70, touch: 12, resist: { phys: 0.9 }, theme: 3 });
    expect(Bosses.get('huindak')).toMatchObject({ act: 4, hp: 4600, speed: 96, radius: 46, touch: 12, resist: { wind: 0.5, fire: 1.25 }, theme: 0 });
    expect(Bosses.get('dalgyalgwisin').phases.map((p) => p.rest)).toEqual([
      [1.1, 1.6],
      [1.0, 1.4],
      [0.8, 1.2],
    ]);
    expect(Bosses.get('dalgyalgwisin').phases[2]!.speedMul).toBe(1.15);
    for (const id of ['mujeongran', 'huindak']) for (const p of Bosses.get(id).phases) expect(p.rest).toEqual([0.05, 0.05]);
  });

  it('헛것은 이름 · 한 줄 · 생김새 · 저항이 우두머리와 같고, 곁닭은 낟알이 없다', () => {
    const boss = Bosses.get('dalgyalgwisin');
    const h = Enemies.get('heotgeot');
    expect(h.name).toEqual(boss.name);
    expect(h.blurb).toEqual(boss.blurb);
    expect(h.look).toEqual(boss.look);
    expect(h.resist).toEqual(boss.resist);
    expect(h.radius).toBe(boss.radius);
    expect(h).toMatchObject({ tier: 'grunt', hp: 46, speed: 300, radius: 40, mass: 4, touch: 12, xp: 0 });
    expect(h.noLeader).not.toBe(true);
    const g = Enemies.get('gyeotal');
    expect(g).toMatchObject({ tier: 'grunt', hp: 68, speed: 60, radius: 44, mass: 100000, touch: 8, xp: 0, noLeader: true });
    expect(g.look).toEqual({ body: 'egg', size: 76, palette: { body: P.bone, mark: P.ash }, pattern: 'speckled', extras: [{ kind: 'crack', amount: 0.5 }] });
    const gust = Projectiles.get('eb.gust');
    expect(gust.radius).toBe(34);
    expect(gust.motion).toEqual({ kind: 'sine', amp: 70, freq: 0.45 });
    expect(gust.look).toEqual({ shape: 'smoke', color: P.henCream, core: P.paperLit, glow: 0.2, spin: 4, scale: 2.2 });
  });
});

// ── 탄 ─────────────────────────────────────────────────────────────────────

describe('eb.gust', () => {
  it('기준선을 따라 120 으로 오며 좌우로 70 씩 흔든다(0.45 번/초). args[0] 이 흔들림의 위상이다', () => {
    const { world } = makeTestWorld({ seed: 3 });
    const e = spawnTestEnemy(world, 'gyeotal', -600, -300);
    const ctx = enemyCtx(world);
    ctx.shoot(e, { proj: 'eb.gust', x: -400, y: 0, angle: 0, speed: 120, damage: 10, life: 7 });
    ctx.shoot(e, { proj: 'eb.gust', x: -400, y: 100, angle: 0, speed: 120, damage: 10, life: 7, args: [Math.PI] });
    const [a, b] = shots(world, 'eb.gust');
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    // 4분의 1 주기 = 1 / (4 × 0.45) 초
    runTicks(world, sec(1 / (4 * 0.45)));
    expect(a!.x).toBeCloseTo(-400 + 120 / (4 * 0.45), -1);
    expect(a!.y).toBeCloseTo(70, -1);
    expect(b!.y - 100).toBeCloseTo(-70, -1);
    runTicks(world, sec(1 / (2 * 0.45)));
    expect(a!.y).toBeCloseTo(-70, -1);
  });
});

// ── 달걀귀신 ───────────────────────────────────────────────────────────────

describe('달걀귀신: 숨바꼭질', () => {
  /** 숨바꼭질을 바로 돌린다(단계 0 의 둘째 무늬 자리로 친다) */
  function hide(seed = 11): { world: World; player: Player; boss: Enemy; px: number; py: number } {
    const { world, player, boss } = bossWorld('dalgyalgwisin', 3, seed);
    const px = boss.x;
    const py = boss.y + 320;
    pin(player, px, py);
    boss.data.dg_np0 = 2;
    force(boss, 'sumbakkokjil');
    return { world, player, boss, px, py };
  }

  it('단계 0 은 둘째 무늬로, 단계 1 · 2 는 첫 무늬로 숨는다', () => {
    const { world, player, boss } = bossWorld('dalgyalgwisin', 3, 5);
    // 숨바꼭질이 처음 판 번호를 올릴 때, 단계 0 에서 고른 무늬 수가 둘이어야 한다
    hold(world, player, boss.x, boss.y + 300, sec(40), () => (boss.data[DG.sid] ?? 0) >= 1);
    expect(boss.data[DG.sid]).toBe(1);
    expect(boss.data.dg_np0).toBe(2);
    // 단계 1: 들어서자마자 숨바꼭질
    toPhase(world, boss, 1);
    hold(world, player, boss.x, boss.y + 300, sec(3), () => boss.data[DG.sid] === 2 && boss.data[DG.mode] === MODE.GATHER);
    expect(boss.data[DG.sid]).toBe(2);
    expect(boss.data[DG.n]).toBe(6);
  });

  it('소매로 가리고(0.6초) 가라앉아 섞인 뒤 같은 틱에 솟는다. 섞는 동안은 모두 무적이고, 진짜는 맞바꿈에 낀다', () => {
    const { world, player, boss, px, py } = hide();
    runTicks(world, 1);
    expect(barkOf(boss)).toBe('어느 쪽이게.');
    expect(boss.anim).toBe('windup');
    expect(boss.boss!.invuln).toBe(false);
    hold(world, player, px, py, sec(0.6) + 1);
    expect(boss.boss!.invuln).toBe(true);
    expect(boss.data[DG.mode]).toBe(MODE.GATHER);
    expect(boss.data[DG.n]).toBe(4);
    expect(boss.anim).toBe('burrow');
    // 헛것 셋이 빈 자리에 선다. 첫 헛것이 맏헛것이다
    const decoys = alive(world, 'heotgeot');
    expect(decoys.length).toBe(3);
    expect(decoys.filter((e) => e.leader).length).toBe(1);
    const all = [boss, ...decoys];
    const slots0 = all.map((e) => boss.data[slotKey(e.id)]);
    expect(new Set(slots0).size).toBe(4);
    // 섞기까지
    hold(world, player, px, py, sec(3), () => boss.data[DG.mode] === MODE.SHUFFLE);
    expect(boss.data[DG.mode]).toBe(MODE.SHUFFLE);
    const bossSlots = new Set<number>([boss.data[slotKey(boss.id)]!]);
    let allBurrowed = true;
    let hitDecoy = -1;
    hold(world, player, px, py, sec(4), () => {
      // 판이 끝나는 틱에 자리 칸이 바뀐다: 모드를 보기 전에 적어 둔다
      bossSlots.add(boss.data[slotKey(boss.id)]!);
      if (boss.data[DG.mode] !== MODE.SHUFFLE) return true;
      for (const e of all) if (!e.dead && e.anim !== 'burrow') allBurrowed = false;
      if (hitDecoy < 0) {
        const e = decoys[0]!;
        const hp = e.hp;
        playerCtx(player).hit(e, { damage: 50, raw: true });
        hitDecoy = hp - e.hp;
      }
      expect(boss.boss!.invuln).toBe(true);
      return false;
    });
    expect(allBurrowed).toBe(true);
    // 흙무덤인 헛것은 맞지 않는다(진짜가 무적인 동안 헛것만 닳으면 가려진다)
    expect(hitDecoy).toBe(0);
    // 진짜는 적어도 한 번 자리를 바꾼다
    expect(bossSlots.size).toBeGreaterThan(1);
    // 솟기: 같은 틱에 모두 spawn 동작
    expect(boss.data[DG.mode]).toBe(MODE.RISE);
    for (const e of all) expect(e.anim, `${e.defId} ${e.id}`).toBe('spawn');
    expect(boss.boss!.invuln).toBe(true);
    hold(world, player, px, py, sec(0.7), () => boss.data[DG.mode] === MODE.SEARCH);
    expect(boss.data[DG.mode]).toBe(MODE.SEARCH);
    expect(boss.boss!.invuln).toBe(false);
  });

  it('갓 솟은 헛것도 모이는 동안 곧장 흙무덤이 된다. 힘 모으는 꼴(가짜 전조)로 서 있지 않는다', () => {
    for (const seed of [29, 30]) {
      const { world, player, boss, px, py } = hide(seed);
      let tells = 0;
      hold(world, player, px, py, sec(8), () => {
        for (const e of alive(world, 'heotgeot')) if (e.anim === 'windup') tells++;
        return boss.data[DG.mode] === MODE.SHUFFLE;
      });
      expect(boss.data[DG.mode]).toBe(MODE.SHUFFLE);
      expect(tells, `seed ${seed}`).toBe(0);
      for (const e of alive(world, 'heotgeot')) expect(e.anim).toBe('burrow');
    }
  });

  it('단계 0 첫 무늬로 맞는 것이 없으면(표적이 멀다) 숨바꼭질이 먼저 돌고, 둘째에 또 숨지 않는다', () => {
    const { world, player, boss } = bossWorld('dalgyalgwisin', 3, 5);
    // 귀신에게서 820(머리채 560 · 없는 얼굴 460 · 뒷덜미 700 밖). 판 안에 드는 쪽을 고른다
    const hw = world.arena.w / 2 - 60;
    const hh = world.arena.h / 2 - 60;
    let fx = NaN;
    let fy = NaN;
    for (let k = 0; k < 16 && Number.isNaN(fx); k++) {
      const x = boss.x + Math.cos((k / 16) * Math.PI * 2) * 820;
      const y = boss.y + Math.sin((k / 16) * Math.PI * 2) * 820;
      if (Math.abs(x) <= hw && Math.abs(y) <= hh) [fx, fy] = [x, y];
    }
    expect(Number.isNaN(fx)).toBe(false);
    const sidAt = new Map<number, number>();
    hold(world, player, fx, fy, sec(40), () => {
      const k = boss.data.dg_np0 ?? 0;
      sidAt.set(k, Math.max(sidAt.get(k) ?? 0, boss.data[DG.sid] ?? 0));
      return k >= 3;
    });
    expect(sidAt.get(1)).toBe(1);
    expect(sidAt.get(2)).toBe(1);
  });

  it('진짜 탄: 찾을 때 헛것은 한 발에 터져 원한 둘을 뱉고, 진짜를 2.5% 넘게 맞히면 들킨다', () => {
    const { world, player, boss, px, py } = hide(31);
    hold(world, player, px, py, sec(8), () => boss.data[DG.mode] === MODE.SEARCH);
    const decoy = alive(world, 'heotgeot').find((e) => !e.leader)!;
    const w0 = shots(world, 'eb.wisp').length;
    fireAt(player, decoy.x, decoy.y + 80, decoy.x, decoy.y, 60);
    hold(world, player, px, py, sec(0.3), () => decoy.dead);
    expect(decoy.dead).toBe(true);
    expect(shots(world, 'eb.wisp').length).toBe(w0 + 2);
    expect(boss.data[DG.mode]).toBe(MODE.SEARCH);
    const hp0 = boss.hp;
    fireAt(player, boss.x, boss.y + 80, boss.x, boss.y, boss.maxHp * 0.03);
    hold(world, player, px, py, sec(0.5), () => barkOf(boss) === '들켰네.');
    expect(boss.hp).toBeLessThan(hp0);
    expect(barkOf(boss)).toBe('들켰네.');
    expect(boss.data[DG.mode]).toBe(MODE.COLD);
  });

  it('찾는 동안 모두가 자리 번호 순으로 차례 쏘기를 한다. 진짜도 제 차례에 똑같이 쏜다. 모두 표적 쪽을 본다', () => {
    const { world, player, boss, px, py } = hide(13);
    hold(world, player, px, py, sec(8), () => boss.data[DG.mode] === MODE.SEARCH);
    const decoys = alive(world, 'heotgeot');
    const all = [boss, ...decoys];
    const fired = new Map<number, number>();
    const order: number[] = [];
    const seen = new Set<number>();
    let sameFacing = true;
    let sameAnim = true;
    // 한 바퀴: 첫 차례(0.5초 뒤) + 넷 × 0.5 + 0.6
    hold(world, player, px, py, sec(0.5 + 4 * 0.5 + 0.6 + 0.2), () => {
      for (const p of shots(world, 'eb.shard')) {
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        fired.set(p.ownerId, (fired.get(p.ownerId) ?? 0) + 1);
        if (order[order.length - 1] !== p.ownerId) order.push(p.ownerId);
      }
      // 모두 표적 쪽을 본다. 전조 밖의 동작은 진짜와 헛것이 같다
      const free = all.filter((e) => e.anim === 'idle' || e.anim === 'walk');
      for (const e of all) if (e.facing !== (px >= e.x ? 1 : -1)) sameFacing = false;
      for (const e of free) if (e.anim !== free[0]!.anim) sameAnim = false;
      return false;
    });
    for (const e of all) expect(fired.get(e.id), `${e.defId} ${e.id}`).toBe(3);
    const bySlot = all.slice().sort((a, b) => boss.data[slotKey(a.id)]! - boss.data[slotKey(b.id)]!);
    expect(order).toEqual(bySlot.map((e) => e.id));
    expect(sameFacing).toBe(true);
    expect(sameAnim).toBe(true);
  });

  it('들켰다: 진짜가 2.5% 를 잃으면 헛것이 식고(움찔) 틈 3.2초 + 「들켰네.」. 식은 헛것은 터져도 조용하다', () => {
    const { world, player, boss, px, py } = hide(17);
    hold(world, player, px, py, sec(8), () => boss.data[DG.mode] === MODE.SEARCH);
    playerCtx(player).hit(boss, { damage: boss.maxHp * 0.03, raw: true });
    hold(world, player, px, py, 2);
    expect(barkOf(boss)).toBe('들켰네.');
    expect(boss.anim).toBe('stun');
    expect(boss.data[DG.mode]).toBe(MODE.COLD);
    const decoys = alive(world, 'heotgeot');
    expect(decoys.every((e) => e.anim === 'hurt')).toBe(true);
    hold(world, player, px, py, sec(0.5));
    expect(decoys.every((e) => e.anim === 'idle')).toBe(true);
    const w0 = shots(world, 'eb.wisp').length;
    const nonLeader = decoys.find((e) => !e.leader)!;
    smash(player, nonLeader);
    expect(shots(world, 'eb.wisp').length).toBe(w0);
    hold(world, player, px, py, sec(2.6));
    expect(boss.anim).toBe('stun');
    hold(world, player, px, py, sec(0.3));
    expect(boss.anim).not.toBe('stun');
  });

  it('쏘면 헛것은 터지며 원한 둘을 뱉는다. 맏헛것은 조용히 꺼지고, 나머지는 굳은 뒤 2.4초 쏘지 않는다', () => {
    const { world, player, boss, px, py } = hide(19);
    hold(world, player, px, py, sec(8), () => boss.data[DG.mode] === MODE.SEARCH);
    const decoys = alive(world, 'heotgeot');
    const leader = decoys.find((e) => e.leader)!;
    const others = decoys.filter((e) => !e.leader);
    expect(others.length).toBe(2);
    const w0 = shots(world, 'eb.wisp').length;
    smash(player, others[0]!);
    expect(shots(world, 'eb.wisp').length).toBe(w0 + 2);
    smash(player, leader);
    expect(shots(world, 'eb.wisp').length).toBe(w0 + 2);
    // 남은 헛것 하나는 맏이를 잃고 쏘지 않는다. 진짜는 쏜다
    const last = others[1]!;
    const seen = new Set<number>();
    let lastShots = 0;
    let bossShots = 0;
    hold(world, player, px, py, sec(2.2), () => {
      for (const p of shots(world, 'eb.shard')) {
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        if (p.ownerId === last.id) lastShots++;
        if (p.ownerId === boss.id) bossShots++;
      }
      return boss.data[DG.mode] !== MODE.SEARCH;
    });
    expect(lastShots).toBe(0);
    expect(bossShots).toBeGreaterThan(0);
  });

  it('못 찾았다: 「틀렸어.」 → 귀신은 열넷, 헛것은 0.25초씩 어긋나게 여섯 고리로 통곡하고 식는다', () => {
    const { world, player, boss, px, py } = hide(23);
    hold(world, player, px, py, sec(20), () => boss.data[DG.mode] === MODE.WAIL);
    expect(boss.data[DG.mode]).toBe(MODE.WAIL);
    expect(barkOf(boss)).toBe('틀렸어.');
    expect(boss.anim).toBe('windup');
    const decoys = alive(world, 'heotgeot');
    expect(decoys.every((e) => e.anim === 'windup')).toBe(true);
    const seen = new Set<number>(shots(world, 'eb.shard').map((p) => p.id));
    const count = new Map<number, number>();
    const when = new Map<number, number>();
    hold(world, player, px, py, sec(3), () => {
      for (const p of shots(world, 'eb.shard')) {
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        count.set(p.ownerId, (count.get(p.ownerId) ?? 0) + 1);
        if (!when.has(p.ownerId)) when.set(p.ownerId, world.time);
      }
      return boss.data[DG.mode] === MODE.COLD;
    });
    expect(count.get(boss.id)).toBe(14);
    for (const e of decoys) expect(count.get(e.id), `헛것 ${e.id}`).toBe(6);
    const times = decoys.map((e) => when.get(e.id)!).sort((a, b) => a - b);
    for (let k = 1; k < times.length; k++) expect(times[k]! - times[k - 1]!).toBeCloseTo(0.25, 1);
    expect(boss.data[DG.mode]).toBe(MODE.COLD);
  });
});

describe('달걀귀신: 무늬 · 단계 · 쓰러짐', () => {
  function ready(seed = 31): { world: World; player: Player; boss: Enemy } {
    const r = bossWorld('dalgyalgwisin', 3, seed);
    r.boss.data.dg_np0 = 2;
    return r;
  }

  it('머리채: 표적 각에 0 · +0.5 · −0.5 줄(520 × 46)이 0.35초 간격으로, 각각 0.7초 전조 뒤 친다. 단계 1 은 다섯 줄', () => {
    const { world, player, boss } = ready();
    const px = boss.x;
    const py = boss.y + 300;
    pin(player, px, py);
    force(boss, 'meorichae');
    const a0 = Math.atan2(py - boss.y, px - boss.x);
    hold(world, player, px, py, sec(0.75));
    const lines = zonesOf(world, 'ink', 'line');
    expect(lines.length).toBe(3);
    for (const z of lines) {
      expect(z.shape).toEqual({ kind: 'line', len: 520, width: 46 });
      expect(z.delay).toBeCloseTo(0.7, 5);
    }
    const offs = lines.map((z) => wrap(z.angle - a0)).sort((a, b) => a - b);
    expect(offs[0]).toBeCloseTo(-0.5, 2);
    expect(offs[1]).toBeCloseTo(0, 2);
    expect(offs[2]).toBeCloseTo(0.5, 2);
    toPhase(world, boss, 1);
    // 단계 1 첫 무늬(숨바꼭질)는 건너뛴다
    boss.data.kit_first = 1;
    for (const k of Object.keys(boss.data)) if (k.startsWith('kit_cd')) delete boss.data[k];
    for (const z of world.zones) z.dead = true;
    force(boss, 'meorichae');
    const laid = new Set<number>();
    hold(world, player, boss.x, boss.y + 300, sec(4 * 0.28 + 0.05), () => {
      for (const z of zonesOf(world, 'ink', 'line')) laid.add(z.id);
      return false;
    });
    expect(laid.size).toBe(5);
  });

  it('없는 얼굴: 부채(440 · 1.2) · 전조 0.9 · 둔화 0.4 2.5초. 그 뒤 1.5초 등을 내준 채 돌아서지 못한다', () => {
    const { world, player, boss } = ready();
    pin(player, boss.x + 200, boss.y);
    force(boss, 'eomneuneolgul');
    hold(world, player, boss.x + 200, boss.y, 2);
    const cone = zonesOf(world, 'shadow', 'cone')[0]!;
    expect(cone.shape).toEqual({ kind: 'cone', r: 440, arc: 1.2 });
    expect(cone.delay).toBeCloseTo(0.9, 5);
    expect(cone.status).toEqual([{ id: 'slow', power: 0.4, duration: 2.5 }]);
    expect(Math.abs(wrap(cone.angle))).toBeLessThan(0.05);
    hold(world, player, boss.x + 200, boss.y, sec(1.3));
    // 등 뒤로 돌아가도 바라보는 쪽이 그대로다
    const facing = boss.facing;
    expect(facing).toBe(1);
    hold(world, player, boss.x - 200, boss.y, sec(1.2));
    expect(boss.facing).toBe(facing);
    expect(runOf(boss).mode).toBe(M_PATTERN);
  });

  it('뒷덜미: 흙무덤으로 표적 등 뒤 110 에 가서 솟으며 반지름 130 을 친다(전조 0.6)', () => {
    const { world, player, boss } = ready();
    const px = boss.x;
    const py = boss.y + 420;
    pin(player, px, py);
    force(boss, 'dwitdeolmi');
    hold(world, player, px, py, sec(0.3));
    expect(boss.anim).toBe('burrow');
    expect(boss.boss!.invuln).toBe(false);
    hold(world, player, px, py, sec(3), () => zonesOf(world, 'slam', 'circle').length > 0);
    const z = zonesOf(world, 'slam', 'circle')[0]!;
    expect(z.shape).toEqual({ kind: 'circle', r: 130 });
    expect(z.delay).toBeCloseTo(0.6, 5);
    expect(boss.anim).toBe('spawn');
    // 서 있는 표적의 등 뒤 = 귀신이 있던 쪽의 맞은편
    expect(Math.hypot(z.x - px, z.y - py)).toBeLessThan(130);
    expect(z.y).toBeGreaterThan(py);
  });

  it('넋 띄우기(단계 1): 혼불 넷을 십자로, 단계 2 는 여섯', () => {
    const { world, player, boss } = ready();
    toPhase(world, boss, 1);
    boss.data.kit_first = 1;
    pin(player, boss.x, boss.y + 400);
    force(boss, 'neoktteugi');
    hold(world, player, boss.x, boss.y + 400, sec(0.65));
    expect(shots(world, 'eb.wisp').length).toBe(0);
    expect(boss.anim).toBe('windup');
    hold(world, player, boss.x, boss.y + 400, sec(0.1));
    expect(shots(world, 'eb.wisp').length).toBe(4);
    toPhase(world, boss, 2);
    boss.data.kit_first = 2;
    for (const p of world.projectiles) p.dead = true;
    for (const k of Object.keys(boss.data)) if (k.startsWith('kit_cd')) delete boss.data[k];
    force(boss, 'neoktteugi');
    hold(world, player, boss.x, boss.y + 400, sec(0.8));
    expect(shots(world, 'eb.wisp').length).toBe(6);
  });

  it('단계가 바뀌면 얼굴을 쓸어내리고(hurt) 헛것이 모두 식어 함께 움찔한다', () => {
    const { world, player, boss } = ready(37);
    pin(player, boss.x, boss.y + 320);
    boss.data.dg_np0 = 1;
    force(boss, 'sumbakkokjil');
    hold(world, player, boss.x, boss.y + 320, sec(8), () => boss.data[DG.mode] === MODE.SEARCH);
    const decoys = alive(world, 'heotgeot');
    let decoyHurt = false;
    const anims = toPhase(world, boss, 1, () => {
      if (decoys.some((e) => !e.dead && e.anim === 'hurt')) decoyHurt = true;
    });
    expect(anims).toContain('hurt');
    expect(decoyHurt).toBe(true);
    expect(boss.data[DG.mode]).not.toBe(MODE.SEARCH);
  });

  it('쓰러지면 금이 벌어지고(stun) 갈라져 눕는다. 남은 헛것은 함께 꺼진다', () => {
    const { world, player, boss } = ready(41);
    pin(player, boss.x, boss.y + 320);
    toPhase(world, boss, 1);
    toPhase(world, boss, 2);
    // 단계 2 의 첫 무늬가 숨바꼭질이다(헛것 일곱)
    hold(world, player, player.x, player.y, sec(8), () => boss.data[DG.mode] === MODE.SEARCH);
    expect(alive(world, 'heotgeot').length).toBe(7);
    const b = boss as SimEnemy;
    b.boss!.invuln = false;
    playerCtx(player).hit(boss, { damage: boss.hp + 10, raw: true });
    runTicks(world, 2);
    expect(boss.anim).toBe('stun');
    runTicks(world, sec(3));
    expect(boss.dead).toBe(true);
    expect(alive(world, 'heotgeot').length).toBe(0);
  });
});

// ── 무정란 ─────────────────────────────────────────────────────────────────

describe('무정란: 틈', () => {
  function egg(seed = 7): { world: World; player: Player; boss: Enemy; px: number; py: number } {
    const r = bossWorld('mujeongran', 3, seed);
    const px = r.boss.x;
    const py = r.boss.y + 360;
    pin(r.player, px, py);
    return { ...r, px, py };
  }

  /** 지금 칸 i 의 가운데 각 */
  const slotAngle = (boss: Enemy, world: World, i: number): number => i * SLOT_ARC + phiOf(boss.data, 0, world.time);

  /** 밤손님 쪽 칸을 깬다. 깬 칸 번호 */
  function breakToward(world: World, player: Player, boss: Enemy): number {
    const a = Math.atan2(player.y - boss.y, player.x - boss.x);
    const shell = shellOf(world, 0);
    let best = -1;
    let bd = Infinity;
    shell.forEach((g, i) => {
      if (g === null) return;
      const d = Math.abs(wrap(slotAngle(boss, world, i) - a));
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    smash(player, shell[best]!);
    return best;
  }

  it('곁알 여덟이 115 고리에 서고, 다 서 있으면 알은 무적이다. 하나를 깨면 그 칸이 열려 맞는다', () => {
    const { world, player, boss, px, py } = egg();
    const shell = shellOf(world, 0);
    expect(shell.every((g) => g !== null)).toBe(true);
    for (const g of shell) expect(Math.hypot(g!.x - boss.x, g!.y - boss.y)).toBeCloseTo(SHELL_R, -1);
    // 들어서는 연출 뒤의 쉼(0.6초): 막기가 막으면 무적도 켜 둔다. 체력 띠가 거짓 틈을 보이지 않는다
    expect(runOf(boss).mode).toBe(M_REST);
    expect(boss.boss!.invuln).toBe(true);
    expect(runOf(boss).def.guard!(boss, 100, null, 'phys', world)).toBe(0);
    const hp0 = boss.hp;
    playerCtx(player).hit(boss, { damage: 100, raw: true });
    expect(boss.hp).toBe(hp0);
    hold(world, player, px, py, sec(1), () => runOf(boss).mode === M_PATTERN);
    hold(world, player, px, py, 2);
    expect(boss.boss!.invuln).toBe(true);
    playerCtx(player).hit(boss, { damage: 100, raw: true });
    expect(boss.hp).toBe(hp0);
    const i = breakToward(world, player, boss);
    expect(boss.data[GA.open(0, i)]).toBeCloseTo(world.time, 5);
    hold(world, player, px, py, 3, () => !boss.boss!.invuln);
    expect(boss.boss!.invuln).toBe(false);
  });

  it('진짜 탄: 다 닫혀 있으면 곁알을 꿰뚫은 탄도 알을 못 깎는다. 그 곁알을 탄으로 깨면 열린 칸으로 든 탄이 알을 깎는다', () => {
    const { world, player, boss, px, py } = egg(13);
    // 들어선 뒤의 쉼: 다 닫혀 있어 무적이다. 꿰뚫는 탄이 곁알을 지나 알에 닿아도 깎이지 않는다
    expect(boss.boss!.invuln).toBe(true);
    const hp0 = boss.hp;
    const out = (a: number, r: number): [number, number] => [boss.x + Math.cos(a) * r, boss.y + Math.sin(a) * r];
    const a0 = Math.atan2(py - boss.y, px - boss.x) + 0.2;
    fireAt(player, ...out(a0, 260), boss.x, boss.y, 20, 3);
    hold(world, player, px, py, sec(0.4));
    expect(runOf(boss).mode).toBe(M_REST);
    expect(boss.hp).toBe(hp0);
    const g = shellOf(world, 0).find((q) => q !== null && q.hp < q.maxHp);
    expect(g, '탄을 받은 곁알').toBeDefined();
    const i = g!.data.ga_i!;
    for (let k = 0; k < 6 && !g!.dead; k++) {
      fireAt(player, ...out(slotAngle(boss, world, i), 260), g!.x, g!.y, 20);
      hold(world, player, px, py, sec(0.4));
    }
    expect(g!.dead).toBe(true);
    expect(boss.data[GA.open(0, i)]).toBeDefined();
    hold(world, player, px, py, sec(1), () => !boss.boss!.invuln);
    fireAt(player, ...out(slotAngle(boss, world, i), 300), boss.x, boss.y, 20);
    hold(world, player, px, py, sec(0.5));
    expect(boss.hp).toBeLessThan(hp0);
  });

  it('틈새 쏘기: 열린 칸에 쏠 길을 0.6초 보이고, 칸 하나면 부채 일곱 발을 세 번. 탄은 그 칸으로만 나간다', () => {
    const { world, player, boss, px, py } = egg(9);
    const i = breakToward(world, player, boss);
    for (const z of world.zones) z.dead = true;
    force(boss, 'teumsaessogi');
    hold(world, player, px, py, 2);
    const cones = zonesOf(world, 'telegraph', 'cone');
    expect(cones.length).toBe(1);
    expect(cones[0]!.shape).toEqual({ kind: 'cone', r: 520, arc: 0.6 });
    hold(world, player, px, py, sec(0.55));
    expect(shots(world, 'eb.shard').length).toBe(0);
    const seen = new Set<number>();
    hold(world, player, px, py, sec(1.0), () => {
      for (const p of shots(world, 'eb.shard')) {
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        const a = Math.atan2(p.y - boss.y, p.x - boss.x);
        expect(Math.abs(wrap(a - slotAngle(boss, world, i)))).toBeLessThanOrEqual(SLOT_ARC / 2 + 0.02);
      }
      return false;
    });
    expect(seen.size).toBe(21);
  });

  it('칸을 셋 열면 엷게 온다(칸마다 넷). 빈 바람은 밤손님 가까운 두 칸에 바람 줄(900 × 64)', () => {
    const { world, player, boss, px, py } = egg(13);
    const shell = shellOf(world, 0);
    // 밤손님 쪽 칸과 그 양옆을 연다
    const near = breakToward(world, player, boss);
    smash(player, shell[(near + 1) % 8]!);
    smash(player, shell[(near + 7) % 8]!);
    for (const z of world.zones) z.dead = true;
    force(boss, 'teumsaessogi');
    const seen = new Set<number>();
    hold(world, player, px, py, sec(1.7), () => {
      for (const p of shots(world, 'eb.shard')) seen.add(p.id);
      return false;
    });
    expect(seen.size).toBe(3 * 3 * 4);
    for (const z of world.zones) z.dead = true;
    for (const k of Object.keys(boss.data)) if (k.startsWith('mj_cd')) delete boss.data[k];
    force(boss, 'binbaram');
    hold(world, player, px, py, 2);
    const winds = zonesOf(world, 'wind', 'line');
    expect(winds.length).toBe(2);
    for (const z of winds) {
      expect(z.shape).toEqual({ kind: 'line', len: 900, width: 64 });
      expect(z.color).toBe(P.bone);
      expect(z.delay).toBeCloseTo(0.9, 5);
      expect(z.duration).toBeCloseTo(1.4, 5);
      expect(z.slow).toBeCloseTo(0.3, 5);
    }
  });

  it('껍질 털기: 다 닫혀 있어도 쓴다. 곁알마다 바깥으로 두 발, 땅 울림 두 겹(300 · 420)', () => {
    const { world, player, boss, px, py } = egg(15);
    force(boss, 'kkeopjilteolgi');
    hold(world, player, px, py, 2);
    expect(boss.anim).toBe('windup');
    hold(world, player, px, py, sec(0.7));
    expect(shots(world, 'eb.shard').length).toBe(16);
    hold(world, player, px, py, sec(0.6));
    const rings = zonesOf(world, 'slam', 'ring').map((z) => z.shape);
    expect(rings).toContainEqual({ kind: 'ring', r: 300, width: 60 });
    expect(rings).toContainEqual({ kind: 'ring', r: 420, width: 60 });
  });

  it('열린 칸은 16초 뒤 전조 원(44, 1.5초)을 깔고 다시 굳는다', () => {
    const { world, player, boss, px, py } = egg(17);
    const i = breakToward(world, player, boss);
    const t0 = world.time;
    let tele: SimZone | null = null;
    let teleT = 0;
    hold(world, player, px, py, sec(18.5), () => {
      if (tele === null) {
        const z = zonesOf(world, 'slam', 'circle').find((q) => q.color === P.bone);
        if (z !== undefined) {
          tele = z;
          teleT = world.time;
        }
      }
      return shellOf(world, 0)[i] !== null && shellOf(world, 0)[i]!.spawnT <= 0;
    });
    expect(tele).not.toBeNull();
    expect(teleT - t0).toBeGreaterThan(15.9);
    expect(tele!.shape).toEqual({ kind: 'circle', r: 44 });
    expect(tele!.delay).toBeCloseTo(1.5, 5);
    const g = shellOf(world, 0)[i];
    expect(g).not.toBeNull();
    expect(world.time - teleT).toBeCloseTo(1.5, 1);
  });

  it('단계 1: 빈 칸이 다 다시 돋고 고리가 0.22 로 돈다. 첫 무늬 빈 울림 — 다 울면 다시 굳는다', () => {
    const { world, player, boss, px, py } = egg(19);
    breakToward(world, player, boss);
    toPhase(world, boss, 1);
    hold(world, player, px, py, sec(1));
    expect(shellOf(world, 0).every((g) => g !== null)).toBe(true);
    expect(boss.data[GA.w(0)]).toBeCloseTo(0.22, 5);
    hold(world, player, px, py, sec(1), () => boss.anim === 'crow');
    expect(boss.anim).toBe('crow');
    expect(barkOf(boss)).toBe('속이 울린다.');
    // 틈을 하나 내 두고 울게 둔다
    breakToward(world, player, boss);
    hold(world, player, px, py, sec(8), () => barkOf(boss) === '다시 굳는다.');
    expect(barkOf(boss)).toBe('다시 굳는다.');
    hold(world, player, px, py, 1);
    expect(shellOf(world, 0).every((g) => g !== null)).toBe(true);
  });

  it('빈 울림을 끊으면 틈 2.2초(쏘지 않는다)', () => {
    const { world, player, boss, px, py } = egg(21);
    toPhase(world, boss, 1);
    hold(world, player, px, py, sec(1), () => boss.anim === 'crow');
    breakToward(world, player, boss);
    hold(world, player, px, py, 3, () => !boss.boss!.invuln);
    playerCtx(player).hit(boss, { damage: boss.maxHp * 0.05, raw: true });
    hold(world, player, px, py, sec(1.6));
    expect(boss.anim).toBe('stun');
    const n0 = shots(world, 'eb.shard').length;
    hold(world, player, px, py, sec(1.8));
    expect(boss.anim).toBe('stun');
    expect(shots(world, 'eb.shard').length).toBeLessThanOrEqual(n0);
  });

  it('단계 2: 0.4 로 돌다 8초 뒤 0.8초 멈추고 거꾸로 돈다. 다시 굳지 않는다. 쏟아지기는 열린 칸으로만', () => {
    const { world, player, boss, px, py } = egg(23);
    toPhase(world, boss, 1);
    toPhase(world, boss, 2);
    const w0 = boss.data[GA.w(0)]!;
    expect(Math.abs(w0)).toBeCloseTo(0.4, 5);
    const shell = shellOf(world, 0);
    const a = breakToward(world, player, boss);
    smash(player, shell[(a + 4) % 8]!);
    let paused = false;
    let flipped = false;
    let resealTele = false;
    hold(world, player, px, py, sec(9.5), () => {
      const w = boss.data[GA.w(0)]!;
      if (w === 0) paused = true;
      if (paused && w * w0 < 0) flipped = true;
      if (zonesOf(world, 'slam', 'circle').some((z) => z.color === P.bone)) resealTele = true;
      return false;
    });
    expect(paused).toBe(true);
    expect(flipped).toBe(true);
    expect(resealTele).toBe(false);
    // 쏟아지기: 갈래의 각이 열린 칸 안일 때만
    for (const p of world.projectiles) p.dead = true;
    const open = [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => shellOf(world, 0)[i] === null);
    expect(open.length).toBeGreaterThanOrEqual(2);
    for (const k of Object.keys(boss.data)) if (k.startsWith('mj_cd')) delete boss.data[k];
    boss.data.kit_first = 2;
    force(boss, 'ssodajigi');
    const seen = new Set<number>();
    hold(world, player, px, py, sec(3.4), () => {
      for (const p of shots(world, 'eb.shard')) {
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        const pa = Math.atan2(p.y - boss.y, p.x - boss.x);
        const inside = open.some((i) => Math.abs(wrap(pa - slotAngle(boss, world, i))) <= SLOT_ARC / 2 + 0.06);
        expect(inside).toBe(true);
      }
      return false;
    });
    expect(seen.size).toBeGreaterThan(0);
    expect(boss.anim).toBe('stun');
  });

  it('쓰러지면 spawn 동작으로 갈라지고(3.6초), 남은 곁알은 함께 걷힌다', () => {
    const { world, player, boss, px, py } = egg(25);
    toPhase(world, boss, 1);
    toPhase(world, boss, 2);
    breakToward(world, player, boss);
    hold(world, player, px, py, 3, () => !boss.boss!.invuln);
    (boss as SimEnemy).boss!.invuln = false;
    // 껍질이라 물리 피해를 0.9 만 받는다
    playerCtx(player).hit(boss, { damage: boss.hp * 2 + 10, raw: true });
    runTicks(world, 2);
    expect(boss.anim).toBe('spawn');
    runTicks(world, sec(3.4));
    expect(boss.dead).toBe(false);
    runTicks(world, sec(0.6));
    expect(boss.dead).toBe(true);
    expect(alive(world, 'gyeotal').length).toBe(0);
  });
});

// ── 흰닭 ───────────────────────────────────────────────────────────────────

describe('흰닭: 깃보라 띠', () => {
  /** 첫 깃보라가 끝나고 숨을 때까지 */
  function windy(seed = 7): { world: World; player: Player; boss: Enemy; px: number; py: number } {
    const r = bossWorld('huindak', 4, seed);
    const px = 0;
    const py = r.boss.y + 400;
    pin(r.player, px, py);
    return { ...r, px, py };
  }

  const bands = (world: World): SimZone[] => zonesOf(world, 'wind', 'rect');

  it('첫 무늬는 깃보라: 날개를 펴고 1.5초 선다(틈). 띠(3400 × 200)가 주기 500 으로 깔리고 전조는 1.5초', () => {
    const { world, player, boss, px, py } = windy();
    hold(world, player, px, py, sec(1), () => runOf(boss).mode === M_PATTERN);
    hold(world, player, px, py, 2);
    expect(barkOf(boss)).toBe('바람이 바뀐다.');
    expect(boss.anim).toBe('windup');
    expect(boss.boss!.invuln).toBe(false);
    const list = bands(world);
    expect(list.length).toBeGreaterThanOrEqual(4);
    const phi = list[0]!.angle;
    const nx = -Math.sin(phi);
    const ny = Math.cos(phi);
    const at = list.map((z) => z.x * nx + z.y * ny).sort((a, b) => a - b);
    for (let k = 1; k < at.length; k++) expect(at[k]! - at[k - 1]!).toBeCloseTo(500, 3);
    for (const z of list) {
      expect(z.angle).toBeCloseTo(phi, 6);
      expect(z.shape).toEqual({ kind: 'rect', w: 3400, h: 200 });
      expect(z.delay).toBeCloseTo(1.5, 5);
      expect(z.duration).toBeCloseTo(10.5, 5);
      expect(z.color).toBe(P.white);
      expect(z.slow).toBeCloseTo(0.3, 5);
      expect(z.tickEvery).toBeCloseTo(0.5, 5);
      expect(z.damage).toBeGreaterThan(0);
    }
  });

  it('무늬가 끝나면 가장 가까운 띠 한가운데로 들어가 숨고(무적), 다음 무늬를 시작하며 나온다', () => {
    const { world, player, boss, px, py } = windy(9);
    hold(world, player, px, py, sec(6), () => boss.boss!.invuln && boss.data.hd_hidden === 1);
    expect(boss.boss!.invuln).toBe(true);
    const z = bands(world).find((q) => {
      const c = Math.cos(q.angle);
      const s = Math.sin(q.angle);
      const ly = -(boss.x - q.x) * s + (boss.y - q.y) * c;
      return Math.abs(ly) <= 100;
    });
    expect(z, '숨은 자리가 띠 안이다').toBeDefined();
    hold(world, player, px, py, sec(3), () => runOf(boss).mode === M_PATTERN && boss.data.hd_hidden !== 1);
    expect(boss.boss!.invuln).toBe(false);
  });

  it('길 쓸기: 길 끝에서 띠 방향으로 돌진(폭 150 · 1300 · 전조 0.8) → 틈 1.0초', () => {
    const { world, player, boss, px, py } = windy(11);
    hold(world, player, px, py, sec(6), () => boss.data.hd_hidden === 1);
    const phi = bands(world)[0]!.angle;
    force(boss, 'gilsseulgi');
    hold(world, player, px, py, sec(2.5), () => zonesOf(world, 'telegraph', 'line').length > 0);
    const tele = zonesOf(world, 'telegraph', 'line')[0]!;
    expect(tele.shape).toEqual({ kind: 'line', len: 1300, width: 150 });
    expect(tele.delay).toBeCloseTo(0.8, 5);
    expect(Math.abs(Math.sin(tele.angle - phi))).toBeLessThan(1e-6);
    hold(world, player, px, py, sec(4), () => boss.anim === 'stun');
    expect(boss.anim).toBe('stun');
  });

  it('깃살(조율 4차): 세 줄, 줄마다 살깃을 20 간격으로 두 겹 세워 길과 띠 가장자리를 막고 빈 칸(64) 하나만 둔다', () => {
    const { world, player, boss, px, py } = windy(13);
    hold(world, player, px, py, sec(6), () => boss.data.hd_hidden === 1);
    force(boss, 'gitsal');
    hold(world, player, px, py, sec(2.2), () => shots(world, 'eb.quill').length > 0);
    const row = shots(world, 'eb.quill');
    const per = row.length;
    // 두 겹이 같은 수다
    expect(per % 2).toBe(0);
    const a = row[0]!.angle;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const along = (q: Projectile): number => q.x * ux + q.y * uy;
    const across = (q: Projectile): number => -q.x * uy + q.y * ux;
    const front = Math.max(...row.map(along));
    const layer = row.filter((q) => Math.abs(along(q) - front) < 1).map(across).sort((x, y) => x - y);
    expect(layer.length).toBe(per / 2);
    const gaps = layer.slice(1).map((v, i) => v - layer[i]!);
    // 살깃 사이는 20(맞는 둘레 6 + 밤손님 5 의 두 배보다 좁다): 빈 칸 하나 말고는 지날 틈이 없다
    expect(gaps.filter((g) => g > 2 * (6 + 5)).length).toBe(1);
    for (const g of gaps) if (g <= 22) expect(g).toBeCloseTo(HUINDAK.quill.step, 3);
    expect(Math.max(...gaps)).toBeGreaterThanOrEqual(HUINDAK.quill.gap);
    // 길 너비(300)와 양쪽 띠 80 까지 막는다
    expect(layer[layer.length - 1]! - layer[0]!).toBeGreaterThanOrEqual(300 + 2 * HUINDAK.quill.spill - HUINDAK.quill.step);
    const seen = new Set(row.map((q) => q.id));
    hold(world, player, px, py, sec(1.2), () => {
      for (const q of shots(world, 'eb.quill')) seen.add(q.id);
      return false;
    });
    // 줄 셋(싸움터 끝이나 소품에 걸린 살깃은 나오자마자 지워질 수 있다)
    expect(seen.size).toBeGreaterThan(2 * per + per / 2);
    expect(seen.size).toBeLessThanOrEqual(3 * per);
    for (const q of shots(world, 'eb.quill')) expect(q.damage).toBeGreaterThan(0);
  });

  it('회오리: 단계 0 은 둘, 길을 따라 굴린다', () => {
    const { world, player, boss, px, py } = windy(15);
    hold(world, player, px, py, sec(6), () => boss.data.hd_hidden === 1);
    force(boss, 'hoeori');
    hold(world, player, px, py, sec(4), () => shots(world, 'eb.gust').length >= 2);
    expect(shots(world, 'eb.gust').length).toBe(2);
    expect(shots(world, 'eb.gust')[0]!.speed).toBeCloseTo(120, 3);
  });

  it('진짜로 맞는다: 켜진 띠 안의 밤손님은 깎이고 0.3 느려진다. 띠 사이 길에서는 멀쩡하다', () => {
    const { world, player, boss, px, py } = windy(27);
    hold(world, player, px, py, sec(4), () => bands(world).some((z) => z.age >= z.delay));
    const live = bands(world).filter((z) => z.age >= z.delay);
    const phi = live[0]!.angle;
    const nx = -Math.sin(phi);
    const ny = Math.cos(phi);
    const hw = world.arena.w / 2 - 80;
    const hh = world.arena.h / 2 - 80;
    const inside = (s: number): boolean => Math.abs(s * nx) <= hw && Math.abs(s * ny) <= hh;
    // 흰닭이 숨으러 갈 띠에서 먼 띠 하나와 그 옆 길의 한가운데(판 가운데에 가장 가까운 점)
    const home = boss.x * nx + boss.y * ny;
    let band = NaN;
    let path = NaN;
    for (const z of live) {
      const s = z.x * nx + z.y * ny;
      if (!Number.isNaN(band) || Math.abs(s - home) < 300 || !inside(s)) continue;
      for (const side of [250, -250]) if (Number.isNaN(band) && inside(s + side) && Math.abs(s + side - home) >= 300) [band, path] = [s, s + side];
    }
    expect(Number.isNaN(band)).toBe(false);
    const stand = (s: number): { lost: number; slow: number } => {
      const hp0 = player.hp;
      let slow = 0;
      player.iframes = 0;
      hold(world, player, s * nx, s * ny, sec(1.1), () => {
        quiet(world, 'wind');
        player.iframes = 0;
        slow = Math.max(slow, (player as SimPlayer).zoneSlow);
        return false;
      });
      return { lost: hp0 - player.hp, slow };
    };
    const onPath = stand(path);
    expect(onPath.lost).toBe(0);
    expect(onPath.slow).toBe(0);
    const inBand = stand(band);
    expect(inBand.lost).toBeGreaterThan(0);
    expect(inBand.slow).toBeCloseTo(0.3, 5);
  });

  it('진짜 탄: 숨은 흰닭은 탄을 받지 않고, 나와 있으면 깎인다', () => {
    const { world, player, boss, px, py } = windy(29);
    hold(world, player, px, py, sec(6), () => boss.data.hd_hidden === 1 && boss.boss!.invuln);
    const hp0 = boss.hp;
    for (let k = 0; k < 3; k++) {
      fireAt(player, boss.x, boss.y + 80, boss.x, boss.y, 30);
      hold(world, player, px, py, sec(0.2));
    }
    expect(boss.data.hd_hidden).toBe(1);
    expect(boss.hp).toBe(hp0);
    hold(world, player, px, py, sec(4), () => boss.data.hd_hidden !== 1 && !boss.boss!.invuln);
    fireAt(player, boss.x, boss.y + 80, boss.x, boss.y, 30);
    hold(world, player, px, py, sec(0.2));
    expect(boss.hp).toBeLessThan(hp0);
  });

  it('회오리는 길 위의 밤손님을 친다', () => {
    const { world, player, boss, px, py } = windy(15);
    hold(world, player, px, py, sec(6), () => boss.data.hd_hidden === 1);
    force(boss, 'hoeori');
    hold(world, player, px, py, sec(4), () => shots(world, 'eb.gust').length >= 1);
    const g = shots(world, 'eb.gust')[0]!;
    expect(g.damage).toBeGreaterThan(0);
    for (const z of bands(world)) z.damage = 0;
    const hp0 = player.hp;
    // 회오리 속에 선다. 띠는 피해를 꺼 두고 다른 탄은 걷는다
    runTicks(
      world,
      sec(1.5),
      () => {
        quiet(world, 'wind', 'eb.gust');
        player.iframes = 0;
        pin(player, g.x, g.y);
        return [input()];
      },
      () => player.hp < hp0 || g.dead,
    );
    expect(player.hp).toBeLessThan(hp0);
  });

  it('단계 1: 꼬리깃을 털고 「거기는 내 길이다.」. 첫 무늬 눈울음(무적 아님) — 끊기면 틈 2.6초 + 「목이 얼었다.」', () => {
    const { world, player, boss, px, py } = windy(17);
    let said = false;
    const anims = toPhase(world, boss, 1, () => {
      if (barkOf(boss) === '거기는 내 길이다.') said = true;
    });
    expect(said).toBe(true);
    expect(anims).toContain('hurt');
    expect(bands(world)[0]!.shape).toEqual({ kind: 'rect', w: 3400, h: 240 });
    hold(world, player, px, py, sec(1), () => boss.anim === 'crow');
    expect(boss.anim).toBe('crow');
    expect(boss.boss!.invuln).toBe(false);
    playerCtx(player).hit(boss, { damage: boss.maxHp * 0.05, raw: true });
    hold(world, player, px, py, sec(2), () => barkOf(boss) === '목이 얼었다.');
    expect(barkOf(boss)).toBe('목이 얼었다.');
    expect(boss.anim).toBe('stun');
  });

  it('눈울음을 다 울면 홰치기 둘이 받아 운다. 옆 가지는 홰치기가 둘 아래일 때만', () => {
    const { world, player, boss, px, py } = windy(19);
    toPhase(world, boss, 1);
    hold(world, player, px, py, sec(9), () => alive(world, 'hwaechigi').length >= 2);
    expect(alive(world, 'hwaechigi').length).toBe(2);
    for (const k of Object.keys(boss.data)) if (k.startsWith('hd_cd')) delete boss.data[k];
    hold(world, player, px, py, sec(6), () => runOf(boss).mode === M_REST);
    force(boss, 'yeopgaji');
    hold(world, player, px, py, sec(1.2));
    // 이미 둘이라 옆 가지 대신 다른 무늬가 돈다
    expect(barkOf(boss)).not.toBe('옆 가지도 울어라.');
    expect(alive(world, 'hwaechigi').length).toBe(2);
  });

  it('단계 2: 깃이 한꺼번에 빠지고 두 방향 띠(180)가 바로 깔린다', () => {
    const { world, boss } = windy(21);
    toPhase(world, boss, 1);
    toPhase(world, boss, 2);
    const list = bands(world);
    const angles = [...new Set(list.map((z) => Math.round(wrap(z.angle) * 1000)))];
    expect(angles.length).toBe(2);
    expect(Math.abs(Math.cos((angles[0]! - angles[1]!) / 1000))).toBeLessThan(1e-3);
    for (const z of list) expect(z.shape).toEqual({ kind: 'rect', w: 3400, h: 180 });
  });

  it('띠는 끊기지 않는다: 깃보라가 띠가 꺼지기 전에 나와 옛 띠가 꺼지는 틱에 새 띠가 켜진다. 숨은 자리는 늘 켜진 띠 안이다', () => {
    for (const [seed, phase, secs] of [
      [23, 0, 60],
      [25, 2, 40],
    ] as const) {
      const { world, player, boss } = windy(seed);
      if (phase >= 1) toPhase(world, boss, 1);
      if (phase >= 2) toPhase(world, boss, 2);
      const live = (): SimZone[] => bands(world).filter((z) => z.age >= z.delay);
      const covered = (): boolean =>
        live().some((z) => {
          const c = Math.cos(z.angle);
          const s = Math.sin(z.angle);
          return Math.abs(-(boss.x - z.x) * s + (boss.y - z.y) * c) <= (z.shape as { h: number }).h / 2;
        });
      runTicks(world, sec(4), {}, () => live().length > 0);
      expect(live().length).toBeGreaterThan(0);
      let empty = 0;
      let exposed = 0;
      let lays = 0;
      const gust0 = boss.data.hd_gust ?? 0;
      const seen = new Set(bands(world).map((z) => z.id));
      runTicks(world, sec(secs), {}, () => {
        // 밤손님은 우두머리 둘레를 돈다
        const a = world.time * 0.3;
        const hw = world.arena.w / 2 - 40;
        const hh = world.arena.h / 2 - 40;
        pin(player, Math.max(-hw, Math.min(hw, boss.x + Math.cos(a) * 380)), Math.max(-hh, Math.min(hh, boss.y + Math.sin(a) * 380)));
        if (live().length === 0) empty++;
        if (boss.data.hd_hidden === 1 && !covered()) exposed++;
        const list = bands(world);
        if (list.some((z) => !seen.has(z.id))) {
          lays++;
          for (const z of list) seen.add(z.id);
        }
        return boss.boss!.phase !== phase;
      });
      expect(boss.boss!.phase, `seed ${seed}`).toBe(phase);
      expect(empty, `seed ${seed}: 띠가 빈 틱`).toBe(0);
      expect(exposed, `seed ${seed}: 띠 밖에 숨은 틱`).toBe(0);
      // 바람은 거의 늘 깃보라(틈 1.5초)가 바꾼다. 저절로 바뀌는 것은 무늬가 늦게 끝난 때(단계 첫 눈울음 뒤)뿐이다
      const gusts = (boss.data.hd_gust ?? 0) - gust0;
      expect(lays, `seed ${seed}`).toBeGreaterThanOrEqual(4);
      expect(gusts, `seed ${seed}`).toBeLessThanOrEqual(phase === 0 ? 0 : 1);
    }
  });
});

// ── 진짜 연장과 재주로 ─────────────────────────────────────────────────────

describe('B3: 진짜 연장과 재주로', () => {
  let warn: { mock: { calls: unknown[][] }; mockRestore(): void };
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {}) as unknown as typeof warn;
  });
  afterEach(() => {
    warn.mockRestore();
  });

  /** 막는 때: 귀신은 흙무덤 · 솟기, 무정란은 곁알 여덟이 다 섰을 때, 흰닭은 띠에 숨었을 때 */
  const sealedOf: Record<string, (w: World, b: Enemy) => boolean> = {
    dalgyalgwisin: (_w, b) => {
      const m = b.data[DG.mode];
      return m === MODE.GATHER || m === MODE.SHUFFLE || m === MODE.RISE;
    },
    mujeongran: (w, b) =>
      w.enemies.filter((e) => !e.dead && e.defId === 'gyeotal' && e.spawnT <= 0 && Math.hypot(e.x - b.x, e.y - b.y) <= SHELL_R + 50).length >= 8,
    huindak: (_w, b) => b.data.hd_hidden === 1,
  };

  for (const [bossId, act] of [
    ['dalgyalgwisin', 3],
    ['mujeongran', 3],
    ['huindak', 4],
  ] as const) {
    it(`${bossId}: 연장을 쏘고 재주가 돌아도 막는 때에는 한 점도 깎이지 않고, 여는 때에는 깎인다`, () => {
      const { world, player } = makeTestWorld({ seed: 3, spec: { objective: 'boss', kind: 'boss', bossId, act } });
      player.iframes = 1e9;
      expect(player.skills.length).toBeGreaterThan(0);
      const boss = world.getEnemy(world.combat.bossId)!;
      const sealed = (): boolean => sealedOf[bossId]!(world, boss);
      const hw = world.arena.w / 2 - 40;
      const hh = world.arena.h / 2 - 40;
      let prevHp = boss.hp;
      let prevSealed = sealed();
      let leaks = 0;
      let sealedTicks = 0;
      let bites = 0;
      let casts = 0;
      let cds = player.skills.map((s) => s.cd);
      runTicks(
        world,
        sec(50),
        (i) => {
          const a = world.time * 0.4;
          pin(player, Math.max(-hw, Math.min(hw, boss.x + Math.cos(a) * 300)), Math.max(-hh, Math.min(hh, boss.y + Math.sin(a) * 300)));
          const aim = Math.atan2(boss.y - player.y, boss.x - player.x);
          return [input({ fire: true, aim, aimDist: 300, skill: i % sec(1.5) === 0 })];
        },
        () => {
          const now = sealed();
          if (prevSealed && now) {
            sealedTicks++;
            if (boss.hp < prevHp) leaks++;
          }
          if (boss.hp < prevHp) bites++;
          player.skills.forEach((s, k) => {
            if (s.cd > cds[k]! + 1e-9) casts++;
          });
          cds = player.skills.map((s) => s.cd);
          prevHp = boss.hp;
          prevSealed = now;
          return boss.dead;
        },
      );
      expect(sealedTicks, '막는 때를 지났다').toBeGreaterThan(sec(1));
      expect(leaks, '막는 때에 깎인 틱').toBe(0);
      expect(bites, '여는 때에 깎인 틱').toBeGreaterThan(0);
      expect(casts, '재주가 돌았다').toBeGreaterThan(0);
      const mine = warn.mock.calls.map((c) => String(c[0])).filter((m) => [...BOSS_IDS, ...ENEMY_IDS].some((id) => m.includes(id)));
      expect(mine, mine.join('\n')).toEqual([]);
    });
  }
});

// ── 한 판 내내 ─────────────────────────────────────────────────────────────

describe('B3: 싸움을 처음부터 끝까지', () => {
  let warn: { mock: { calls: unknown[][] }; mockRestore(): void };
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {}) as unknown as typeof warn;
  });
  afterEach(() => {
    warn.mockRestore();
  });

  /**
   * 밤손님이 우두머리 둘레를 돌며 띠를 조금씩 깎고, 가끔 곁닭을 쓰러뜨린다. 우두머리가 쓰러질 때까지 돌린다.
   * 무늬가 던지거나 너무 길어 엔진이 끊으면(개발판 경고) 실패다.
   */
  function soak(bossId: string, act: number, seed: number, players = 1): { phases: Set<number>; patterns: Set<string> } {
    const { world } = makeTestWorld({ seed, players, spec: { objective: 'boss', kind: 'boss', bossId, act } });
    for (const p of world.players) p.iframes = 1e9;
    const boss = world.getEnemy(world.combat.bossId)!;
    const phases = new Set<number>();
    const patterns = new Set<string>();
    const ran = new Map<string, number>();
    let k = 0;
    runTicks(world, sec(600), {}, () => {
      k++;
      phases.add(boss.boss!.phase);
      // 엔진이 고른 무늬는 실마리일 뿐이다(감싼 쪽이 바꿔 돌린다). 실제로 돈 무늬는 끝날 때 적는 재사용 칸으로 센다
      for (const [key, v] of Object.entries(boss.data)) {
        const m = /^(?:kit|mj|hd)_cd:\d+:(.+)$/.exec(key);
        if (m !== null && ran.get(key) !== v) {
          ran.set(key, v);
          patterns.add(m[1]!);
        }
      }
      world.players.forEach((p, i) => {
        const a = world.time * 0.35 + i * 2.1;
        const R = 220 + 250 * (0.5 + 0.5 * Math.sin(world.time * 0.23 + i));
        const hw = world.arena.w / 2 - 40;
        const hh = world.arena.h / 2 - 40;
        pin(p, Math.max(-hw, Math.min(hw, boss.x + Math.cos(a) * R)), Math.max(-hh, Math.min(hh, boss.y + Math.sin(a) * R)));
      });
      const me = world.players[0]!;
      if (!boss.dead && !boss.boss!.invuln && k % 15 === 0) playerCtx(me).hit(boss, { damage: boss.maxHp / 300, raw: true });
      if (k % sec(4) === 0) {
        const c = alive(world, 'gyeotal').find((e) => e.spawnT <= 0) ?? alive(world, 'heotgeot').find((e) => e.spawnT <= 0 && e.anim !== 'burrow');
        if (c !== undefined) smash(me, c);
      }
      return boss.dead;
    });
    expect(boss.dead, `${bossId} seed ${seed}`).toBe(true);
    const mine = warn.mock.calls.map((c) => String(c[0])).filter((m) => [...BOSS_IDS, ...ENEMY_IDS].some((id) => m.includes(id)));
    expect(mine, mine.join('\n')).toEqual([]);
    return { phases, patterns };
  }

  it('달걀귀신: 세 단계를 지나 쓰러진다', () => {
    const seen = new Set<string>();
    for (const [seed, n] of [
      [1, 1],
      [2, 2],
    ] as const) {
      const r = soak('dalgyalgwisin', 3, seed, n);
      expect([...r.phases].sort()).toEqual([0, 1, 2]);
      for (const p of r.patterns) seen.add(p);
    }
    for (const id of ['sumbakkokjil', 'meorichae', 'eomneuneolgul', 'dwitdeolmi', 'neoktteugi']) expect(seen, id).toContain(id);
  });

  it('무정란: 세 단계를 지나 쓰러진다', () => {
    const seen = new Set<string>();
    for (const [seed, n] of [
      [1, 1],
      [2, 2],
    ] as const) {
      const r = soak('mujeongran', 3, seed, n);
      expect([...r.phases].sort()).toEqual([0, 1, 2]);
      for (const p of r.patterns) seen.add(p);
    }
    for (const id of ['teumsaessogi', 'binbaram', 'kkeopjilteolgi', 'binullim', 'huinja']) expect(seen, id).toContain(id);
  });

  it('흰닭: 세 단계를 지나 쓰러진다', () => {
    const seen = new Set<string>();
    for (const [seed, n] of [
      [1, 1],
      [2, 2],
    ] as const) {
      const r = soak('huindak', 4, seed, n);
      expect([...r.phases].sort()).toEqual([0, 1, 2]);
      for (const p of r.patterns) seen.add(p);
    }
    for (const id of ['gitbora', 'gilsseulgi', 'gitsal', 'hoeori', 'nunureum']) expect(seen, id).toContain(id);
  });
});
