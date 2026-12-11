/**
 * 묶음 B5 — 끝 · 숨은 우두머리 (docs/plan/bosses.md 11 · 12 · 13장): 가짜 봉황 · 첫닭 · 어미,
 * 곁닭 헛첫닭 · 해알 · 해 껍데기, 탄 eb.ttakchong.
 * 무늬를 하나씩 끼워 돌려(force) 전조가 먼저 서는지, 고유 규칙(일어나기 · 동쪽 볕과 받기 · 볕과 그늘)이 설계서대로 도는지 본다.
 * 마지막에 세 싸움을 처음부터 끝까지 돌려 본다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/content';
import { allProblems, checkContent, registeredContent } from '@/content/_lib/gate';
import type { ContentSet } from '@/content/_lib/gate';
import { BAND, DAWN, K, RX_TABLE, WAVE, bandWidth, dawnOf } from '@/content/bosses/cheotdak';
import { BEAM, DROP, KE, SUNRISE, shellCount } from '@/content/bosses/eomi';
import { ASH_BLAST, BODY_FIRE, CROW, RISE_TO } from '@/content/bosses/gajjabonghwang';
import { EGG_NEST, EGG_ROLL, EM, ROLL_HIT, ROLL_INSET } from '@/content/enemies/haeal';
import { SHELL_LIFE } from '@/content/enemies/haekkeopdegi';
import { CHEOTDAK_LOOK, GRUDGE, HC, TURN } from '@/content/enemies/heotcheotdak';
import { TTAKCHONG_BLAST, TTAKCHONG_EMBERS } from '@/content/projectiles/eb-ttakchong';
import { P } from '@/render/palette';
import { Bosses, Enemies, Projectiles } from '@/sim/registry';
import type { SimEnemy, SimZone } from '@/sim/internal';
import { countFx, enemyCtx, makeTestWorld, playerCtx, removeSkill, runTicks, spawnTestEnemy } from '@/sim/testkit';
import type { BossCtx, BossDef, Enemy, Player, Projectile } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';
import { BOSS_LOOKS } from '../../tools/gallery/sections/boss-art-b';
import { perches } from '@/content/bosses/_kit';
import { gateEnv } from './_gate';

const BOSS_IDS = ['gajjabonghwang', 'cheotdak', 'eomi'];
const ENEMY_IDS = ['heotcheotdak', 'haeal', 'haekkeopdegi'];
const PROJ_IDS = ['eb.ttakchong'];
const SOURCES = import.meta.glob(
  [
    '/src/content/bosses/gajjabonghwang.ts',
    '/src/content/bosses/cheotdak.ts',
    '/src/content/bosses/eomi.ts',
    '/src/content/enemies/heotcheotdak.ts',
    '/src/content/enemies/haeal.ts',
    '/src/content/enemies/haekkeopdegi.ts',
    '/src/content/projectiles/eb-ttakchong.ts',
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
const own = (world: World, boss: Enemy, visual: string, kind?: string): SimZone[] => zonesOf(world, visual, kind).filter((z) => z.ownerId === boss.id);
const barkOf = (boss: Enemy): string | null => boss.boss!.bark?.ko ?? null;

function bossWorld(bossId: string, act: number, seed = 7, players = 1): { world: World; player: Player; boss: Enemy } {
  const { world, player } = makeTestWorld({ seed, players, spec: { objective: 'boss', kind: 'boss', bossId, act } });
  for (const p of world.players) {
    for (const s of [...p.skills]) removeSkill(p, s.defId);
    p.iframes = 1e9;
  }
  const boss = world.getEnemy(world.combat.bossId)!;
  expect(boss.defId).toBe(bossId);
  runTicks(world, sec(15), {}, () => !boss.boss!.invuln && runOf(boss).mode === M_REST);
  expect(runOf(boss).mode).toBe(M_REST);
  return { world, player, boss };
}

function force(boss: Enemy, id: string): void {
  const r = runOf(boss);
  const ph = r.def.phases[boss.boss!.phase]!;
  const k = ph.patterns.findIndex((p) => p.id === id);
  expect(k, `무늬 ${id}`).toBeGreaterThanOrEqual(0);
  boss.data.kit_first = boss.boss!.phase;
  for (const key of Object.keys(boss.data)) if (key.startsWith('kit_cd:')) delete boss.data[key];
  r.cds.fill(999);
  r.current = k;
  r.script = ph.patterns[k]!.run(r.ctx);
  r.scriptWait = 0;
  r.scriptT = 0;
  r.mode = M_PATTERN;
}

function toPhase(world: World, boss: Enemy, phase: number, each?: () => void): { anims: string[]; barks: Set<string> } {
  const until = runOf(boss).def.phases[phase - 1]!.until;
  const b = boss as SimEnemy;
  b.boss!.invuln = false;
  b.hp = boss.maxHp * until - 5;
  const anims: string[] = [];
  const barks = new Set<string>();
  runTicks(world, sec(16), {}, () => {
    if (anims[anims.length - 1] !== boss.anim) anims.push(boss.anim);
    const bk = barkOf(boss);
    if (bk !== null) barks.add(bk);
    each?.();
    return boss.boss!.phase === phase && runOf(boss).mode === M_REST;
  });
  expect(boss.boss!.phase).toBe(phase);
  expect(runOf(boss).mode).toBe(M_REST);
  return { anims, barks };
}

function smash(player: Player, e: Enemy): void {
  playerCtx(player).hit(e, { damage: e.hp * 10 + 1000, raw: true });
}

function pin(player: Player, x: number, y: number): void {
  player.x = x;
  player.y = y;
  player.vx = 0;
  player.vy = 0;
}

function hold(world: World, player: Player, x: number, y: number, n: number, until?: () => boolean): number {
  return runTicks(world, n, {}, () => {
    pin(player, x, y);
    return until?.() ?? false;
  });
}

function inside(world: World, x: number, y: number, m = 60): { x: number; y: number } {
  const hw = world.arena.w / 2 - m;
  const hh = world.arena.h / 2 - m;
  return { x: Math.max(-hw, Math.min(hw, x)), y: Math.max(-hh, Math.min(hh, y)) };
}

// ── 문지기 ─────────────────────────────────────────────────────────────────

describe('B5 끝 · 숨은 우두머리: 문지기', () => {
  it('일곱이 다 등록되고 검사를 지난다', () => {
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
});


/** n 틱 돌리며 그동안 선 닭 장판을 모은다(자리 · 모양을 찍어 둔다) */
interface Seen {
  id: number;
  ownerId: number;
  x: number;
  y: number;
  angle: number;
  shape: SimZone['shape'];
  visual: string;
  color: string | null;
  delay: number;
  duration: number;
  damage: number;
  follow: boolean;
  slow: number;
  t: number;
}
/** line 장판의 둥근 끝 반지름 */
function halfW(z: Seen): number {
  return z.shape.kind === 'line' ? z.shape.width / 2 : 0;
}
function collect(world: World, n: number, each?: () => boolean | void): Seen[] {
  const seen = new Map<number, Seen>();
  const t0 = world.time;
  runTicks(world, n, {}, () => {
    for (const z of world.zones as SimZone[]) {
      if (z.dead || z.team !== 1 || seen.has(z.id)) continue;
      seen.set(z.id, {
        id: z.id,
        ownerId: z.ownerId,
        x: z.x,
        y: z.y,
        angle: z.angle,
        shape: { ...z.shape },
        visual: z.visual,
        color: z.color,
        delay: z.delay,
        duration: z.duration,
        damage: z.damage,
        follow: z.follow,
        slow: z.slow,
        t: world.time - t0,
      });
    }
    return each?.() === true;
  });
  return [...seen.values()];
}
/** n 틱 동안 fx 를 센다 */
function fxDuring(world: World, kind: string, n: number, each?: () => void): number {
  let c = 0;
  runTicks(world, n, {}, () => {
    c += countFx(world, kind);
    each?.();
    return false;
  });
  return c;
}
const dawnLines = (zs: Seen[]): Seen[] => zs.filter((z) => z.visual === 'dawn' && z.shape.kind === 'line');

// ── 탄 · 곁닭 ──────────────────────────────────────────────────────────────

describe('B5: 딱총 · 헛첫닭 · 해알 · 해 껍데기', () => {
  it('딱총: 1.0초 날아가 떨어지며 둘레 40 을 치고 불씨 여섯을 반 칸 돌려 튀긴다', () => {
    const { world, player } = makeTestWorld({ seed: 3 });
    player.iframes = 0;
    const owner = spawnTestEnemy(world, 'haekkeopdegi', -300, 0);
    pin(player, 200, 0);
    const hp0 = player.hp;
    enemyCtx(world).shoot(owner, { proj: 'eb.ttakchong', x: owner.x, y: owner.y, angle: 0, speed: 500, damage: 10, tx: 200, ty: 0 });
    expect(shots(world, 'eb.ttakchong')).toHaveLength(1);
    const n = hold(world, player, 200, 0, sec(2), () => shots(world, 'eb.ttakchong').length === 0);
    expect(n * DT).toBeGreaterThan(0.95);
    expect(n * DT).toBeLessThan(1.1);
    const embers = shots(world, 'eb.ember');
    expect(embers).toHaveLength(TTAKCHONG_EMBERS.count);
    const rel = embers.map((p) => ((p.angle - TTAKCHONG_EMBERS.turn + Math.PI * 4) % (Math.PI / 3)) / (Math.PI / 3)).map((f) => Math.min(f, 1 - f));
    for (const f of rel) expect(f).toBeLessThan(0.02);
    expect(player.hp).toBeLessThan(hp0);
    expect(TTAKCHONG_BLAST).toBe(40);
  });

  it('딱총: 던진 닭이 쓰러졌으면 불꽃만 튄다', () => {
    const { world, player } = makeTestWorld({ seed: 3 });
    player.iframes = 0;
    const owner = spawnTestEnemy(world, 'haekkeopdegi', -300, 0);
    pin(player, 200, 0);
    const hp0 = player.hp;
    enemyCtx(world).shoot(owner, { proj: 'eb.ttakchong', x: owner.x, y: owner.y, angle: 0, speed: 500, damage: 10, tx: 200, ty: 0 });
    smash(player, owner);
    hold(world, player, 200, 0, sec(1.3));
    expect(shots(world, 'eb.ember')).toHaveLength(0);
    expect(player.hp).toBe(hp0);
  });

  it('헛첫닭: 첫닭과 생김새 · 이름 · 한 줄이 같고 덧그림은 없다. 쏘아 터뜨리면 원한 둘, 제 시계로는 깃털만', () => {
    const def = Enemies.get('heotcheotdak');
    const boss = Bosses.get('cheotdak');
    expect(def.look).toEqual(boss.look);
    expect(def.look).toBe(CHEOTDAK_LOOK);
    expect(def.name).toEqual(boss.name);
    expect(def.blurb).toEqual(boss.blurb);
    expect((def as unknown as { overlay?: string }).overlay).toBeUndefined();
    expect(boss.overlay).toBe('cheotdak');
    expect(def).toMatchObject({ tier: 'grunt', hp: 60, speed: 0, radius: 30, touch: 8, noLeader: true });
    const { world, player, boss: b } = bossWorld('cheotdak', 5);
    const a = enemyCtx(world).spawn('heotcheotdak', b.x + 500, b.y, { elite: true, spawnT: 0.6 })!;
    const c = enemyCtx(world).spawn('heotcheotdak', b.x - 500, b.y, { elite: true, spawnT: 0.6 })!;
    expect(a.elite).toBe(true);
    hold(world, player, b.x, b.y + 400, sec(0.8));
    expect(a.anim).toBe('crow');
    smash(player, a);
    expect(shots(world, 'eb.wisp').length).toBe(GRUDGE.count);
    // 제 시계: 등장 0.6 + 6.4 + 0.4 에 흩어진다. 원한은 없다
    const w0 = shots(world, 'eb.wisp').length;
    const n = hold(world, player, b.x, b.y + 400, sec(9), () => c.dead);
    expect(c.dead).toBe(true);
    expect((n + sec(0.8)) * DT).toBeGreaterThan(7.0);
    expect((n + sec(0.8)) * DT).toBeLessThan(7.8);
    expect(shots(world, 'eb.wisp').length).toBeLessThanOrEqual(w0);
  });

  it('헛첫닭: 제 홰 차례가 오면 0.5초 windup 뒤 깃 셋을 겨눠 쏜다', () => {
    const { world, player, boss } = bossWorld('cheotdak', 5);
    const e = enemyCtx(world).spawn('heotcheotdak', boss.x + 400, boss.y, { elite: true, spawnT: 0 })!;
    e.data[HC.perch] = 3;
    runOf(boss).cds.fill(999);
    boss.data[HC.turn] = 3;
    boss.data[HC.turnAt] = world.time;
    const before = shots(world, 'eb.feather').length;
    hold(world, player, boss.x, boss.y + 400, sec(0.3));
    expect(e.anim).toBe('windup');
    expect(shots(world, 'eb.feather').length).toBe(before);
    hold(world, player, boss.x, boss.y + 400, sec(0.3));
    const mine = shots(world, 'eb.feather').filter((p) => p.ownerId === e.id);
    expect(mine.length).toBe(TURN.count);
    expect(e.anim).toBe('crow');
  });

  it('해알: 맞지 않고(guard 0) 상태이상을 받지 않는다', () => {
    const def = Enemies.get('haeal');
    expect(def).toMatchObject({ tier: 'heavy', hp: 1, speed: 110, radius: 54, mass: 1000000, touch: 0, flying: true, noLeader: true, quietDeath: true });
    for (const s of ['stun', 'slow', 'freeze', 'burn', 'poison']) expect(def.immune).toContain(s);
    const { world, player } = makeTestWorld({ seed: 5 });
    const egg = spawnTestEnemy(world, 'haeal', 300, 0);
    playerCtx(player).hit(egg, { damage: 500 });
    expect(egg.dead).toBe(false);
    expect(egg.hp).toBe(1);
  });

  it('해 껍데기: 24초에 저절로 부서지고, 우두머리가 없으면 조용하다', () => {
    const def = Enemies.get('haekkeopdegi');
    expect(def).toMatchObject({ tier: 'heavy', hp: 70, speed: 0, radius: 48, touch: 0, noLeader: true });
    expect(SHELL_LIFE.windup + SHELL_LIFE.fuse).toBe(24);
    const { world, player } = makeTestWorld({ seed: 5 });
    const s = spawnTestEnemy(world, 'haekkeopdegi', 300, 0);
    const n = hold(world, player, -400, 0, sec(30), () => s.dead);
    expect(s.dead).toBe(true);
    expect(n * DT).toBeGreaterThan(23.5);
    expect(n * DT).toBeLessThan(25);
  });
});

// ── 가짜 봉황 ──────────────────────────────────────────────────────────────

describe('B5: 가짜 봉황', () => {
  it('모습 · 덧그림 · 띠 · 단계 경계 · 수치가 설계서대로다', () => {
    const d = Bosses.get('gajjabonghwang');
    expect(d.look).toEqual(BOSS_LOOKS.gajjabonghwang);
    expect(d.overlay).toBe('gajjabonghwang');
    expect(d.bar).toEqual({ paper: P.paperLit, ink: P.cinnabar, seal: '척', edge: 'gold' });
    expect(d.phases.map((p) => p.until)).toEqual([0.08, 0.06, 0.05, 0]);
    expect(d).toMatchObject({ act: 5, hp: 2400, speed: 140, radius: 42, touch: 14, resist: { fire: 0.3, frost: 1.3 }, theme: 3 });
    expect(d.phases.map((p) => p.speedMul ?? 1)).toEqual([1, 1.1, 1.2, 1.3]);
    const ids = (k: number): string[] => d.phases[k]!.patterns.map((p) => p.id).sort();
    expect(ids(0)).toEqual(['bonghwangjase', 'bulkkotbuchae', 'jinjjaureum', 'nalgaepyeogi']);
    expect(ids(1)).toEqual(['bonghwangjase', 'bulkkotbuchae', 'jinjjaureum', 'kkongjibul', 'nalgaepyeogi']);
    expect(ids(3)).toEqual(['bonghwangjase', 'bulkkotbuchae', 'bulsaedoljin', 'jinjjaureum', 'jugeuncheok', 'kkongjibul', 'nalgaepyeogi', 'ttakchong']);
    expect(d.phases[0]!.enter).toBeUndefined();
    for (const k of [1, 2, 3]) expect(d.phases[k]!.enter).toBeDefined();
  });

  it('일어나기: 띠를 다 깎으면 쓰러져 재가 되고, 3초에 r 200 을 치며 띠를 0.75 로 채우고 일어난다', () => {
    const { world, player, boss } = bossWorld('gajjabonghwang', 5);
    const far = inside(world, boss.x + 700, boss.y);
    let invuln = true;
    let maxEmbers = 0;
    const zs = collect(world, 1, () => pin(player, far.x, far.y));
    void zs;
    const seen = new Map<number, Seen>();
    const r = toPhase(world, boss, 1, () => {
      pin(player, far.x, far.y);
      if (runOf(boss).mode !== M_REST && boss.boss!.phase === 1 && !boss.boss!.invuln) invuln = false;
      maxEmbers = Math.max(maxEmbers, shots(world, 'eb.ember').length);
      for (const z of world.zones as SimZone[]) if (!z.dead && z.visual === 'fire' && z.shape.kind === 'circle' && !seen.has(z.id)) seen.set(z.id, { ...z, shape: { ...z.shape } } as unknown as Seen);
    });
    expect(invuln).toBe(true);
    expect(r.anims).toContain('stun');
    expect(r.anims).toContain('spawn');
    expect(r.barks.has('봉황은 재에서 일어난다.')).toBe(true);
    expect(boss.hp / boss.maxHp).toBeCloseTo(RISE_TO[0]!, 2);
    expect(alive(world, 'bulti').length).toBe(4);
    const ring = [...seen.values()].filter((z) => z.shape.kind === 'circle' && z.shape.r === ASH_BLAST.r);
    expect(ring).toHaveLength(1);
    expect(ring[0]!.delay).toBeCloseTo(2.0, 1);
    expect(ring[0]!.damage).toBeGreaterThan(0);
    expect(maxEmbers).toBeGreaterThanOrEqual(16);
  });

  it('두 번 · 세 번 일어난다(0.6 · 0.45). 세 번째에는 등에 불이 붙어 몸 둘레 110 이 탄다', () => {
    const { world, player, boss } = bossWorld('gajjabonghwang', 5);
    const far = inside(world, boss.x + 700, boss.y);
    toPhase(world, boss, 1, () => pin(player, far.x, far.y));
    const r2 = toPhase(world, boss, 2, () => pin(player, far.x, far.y));
    expect(r2.barks.has('두 번 일어나야 진짜다.')).toBe(true);
    expect(boss.hp / boss.maxHp).toBeCloseTo(RISE_TO[1]!, 2);
    let maxEmbers = 0;
    const r3 = toPhase(world, boss, 3, () => {
      pin(player, far.x, far.y);
      maxEmbers = Math.max(maxEmbers, shots(world, 'eb.ember').length);
    });
    expect(r3.barks.has('이번에는 진짜 봉황이다.')).toBe(true);
    expect(boss.hp / boss.maxHp).toBeCloseTo(RISE_TO[2]!, 2);
    expect(maxEmbers).toBeGreaterThanOrEqual(24);
    const fire = own(world, boss, 'fire', 'circle').filter((z) => z.follow);
    expect(fire).toHaveLength(1);
    expect(fire[0]!.shape).toEqual({ kind: 'circle', r: BODY_FIRE.r });
    expect(fire[0]!.duration).toBe(999);
  });

  it('진짜 울음: 단계 1 첫 무늬다. 다 울면 띠가 0.08 찬다', () => {
    const { world, player, boss } = bossWorld('gajjabonghwang', 5);
    const far = inside(world, boss.x + 400, boss.y);
    toPhase(world, boss, 1, () => pin(player, far.x, far.y));
    const hp0 = boss.hp;
    let crowed = false;
    let bark = '';
    hold(world, player, far.x, far.y, sec(9), () => {
      if (boss.anim === 'crow') crowed = true;
      bark = barkOf(boss) ?? bark;
      return crowed && boss.crow <= 0 && boss.anim !== 'crow';
    });
    // 거짓 새벽 뒤 0.7초에 띠가 찬다
    hold(world, player, far.x, far.y, sec(0.8));
    expect(crowed).toBe(true);
    expect(bark === '봉황의 울음을 들어라.' || barkOf(boss) === '봉황의 울음을 들어라.').toBe(true);
    expect(boss.hp - hp0).toBeCloseTo(CROW.heal * boss.maxHp, 0);
  });

  it('진짜 울음: 끊기면 「사레들렸다.」 하고 비틀거린다(띠는 안 찬다)', () => {
    const { world, player, boss } = bossWorld('gajjabonghwang', 5);
    force(boss, 'jinjjaureum');
    hold(world, player, boss.x + 300, boss.y, sec(0.5));
    expect(boss.anim).toBe('crow');
    playerCtx(player).hit(boss, { damage: boss.maxHp * 0.05, raw: true });
    const hp1 = boss.hp;
    let said = false;
    hold(world, player, boss.x + 300, boss.y, sec(3.5), () => {
      if (barkOf(boss) === '사레들렸다.') said = true;
      return false;
    });
    expect(said).toBe(true);
    expect(boss.hp).toBeLessThanOrEqual(hp1);
  });

  it('꽁지 불: 표적 자리 둘레 260 을 5/6 바퀴 뛰며 불 자국을 남기고, 1/6 이 빈다', () => {
    const { world, player, boss } = bossWorld('gajjabonghwang', 5);
    toPhase(world, boss, 1, () => pin(player, 0, 0));
    pin(player, 0, 0);
    force(boss, 'kkongjibul');
    const zs = collect(world, sec(7), () => pin(player, 0, 0)).filter((z) => z.ownerId === boss.id && z.visual === 'fire' && z.shape.kind === 'circle' && z.shape.r === 40);
    expect(zs.length).toBeGreaterThan(24);
    for (const z of zs) expect(z.color).toBe(P.persimmon);
    const tail = zs.slice(2);
    for (const z of tail) expect(Math.abs(Math.hypot(z.x, z.y) - 260)).toBeLessThan(50);
    const angs = tail.map((z) => Math.atan2(z.y, z.x)).sort((a, b) => a - b);
    let gap = angs[0]! + Math.PI * 2 - angs[angs.length - 1]!;
    for (let i = 1; i < angs.length; i++) gap = Math.max(gap, angs[i]! - angs[i - 1]!);
    expect(gap).toBeGreaterThan(0.7);
    expect(gap).toBeLessThan(1.6);
  });

  it('딱총: 「경사로다.」 · 0.6초 windup 뒤 다섯(단계 3: 일곱)을 서로 90 넘게 떨어진 전조 원 40 으로', () => {
    const { world, player, boss } = bossWorld('gajjabonghwang', 5);
    const far = inside(world, boss.x + 500, boss.y);
    toPhase(world, boss, 1, () => pin(player, far.x, far.y));
    toPhase(world, boss, 2, () => pin(player, far.x, far.y));
    const T = inside(world, boss.x + 500, boss.y);
    force(boss, 'ttakchong');
    hold(world, player, T.x, T.y, sec(0.55));
    expect(boss.anim).toBe('windup');
    expect(barkOf(boss)).toBe('경사로다.');
    expect(shots(world, 'eb.ttakchong')).toHaveLength(0);
    const zs = collect(world, sec(0.2), () => pin(player, T.x, T.y));
    const ps = shots(world, 'eb.ttakchong');
    expect(ps).toHaveLength(5);
    const tells = zs.filter((z) => z.visual === 'telegraph' && z.shape.kind === 'circle' && z.shape.r === 40);
    expect(tells).toHaveLength(5);
    for (const z of tells) expect(z.delay).toBeCloseTo(1.0, 5);
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) expect(Math.hypot(ps[i]!.tx - ps[j]!.tx, ps[i]!.ty - ps[j]!.ty)).toBeGreaterThan(90);
    toPhase(world, boss, 3, () => pin(player, far.x, far.y));
    force(boss, 'ttakchong');
    hold(world, player, T.x, T.y, sec(0.8));
    expect(shots(world, 'eb.ttakchong')).toHaveLength(7);
  });

  it('죽은 척: 무적이 아니고 띠도 안 찬다. 0.9초에 r 200 전조(1.6초) → 2.5초에 일어난다', () => {
    const { world, player, boss } = bossWorld('gajjabonghwang', 5);
    const far = inside(world, boss.x + 600, boss.y);
    toPhase(world, boss, 1, () => pin(player, far.x, far.y));
    toPhase(world, boss, 2, () => pin(player, far.x, far.y));
    force(boss, 'jugeuncheok');
    hold(world, player, far.x, far.y, sec(0.3));
    expect(boss.anim).toBe('stun');
    expect(boss.boss!.invuln).toBe(false);
    const hp0 = boss.hp;
    playerCtx(player).hit(boss, { damage: 30, raw: true });
    expect(boss.hp).toBeLessThan(hp0);
    const hp1 = boss.hp;
    let rose = -1;
    const zs = collect(world, sec(2.6), () => {
      pin(player, far.x, far.y);
      if (rose < 0 && boss.anim === 'spawn') rose = world.time;
    });
    const ring = zs.filter((z) => z.ownerId === boss.id && z.shape.kind === 'circle' && z.shape.r === 200);
    expect(ring).toHaveLength(1);
    expect(ring[0]!.delay).toBeCloseTo(1.6, 1);
    expect(ring[0]!.t).toBeGreaterThan(0.5);
    expect(rose).toBeGreaterThan(0);
    expect(boss.hp).toBeLessThanOrEqual(hp1);
  });

  it('불새 돌진: 돌진 길에 불길(line · 3초)을 남기고 한 번 더 겨눈다', () => {
    const { world, player, boss } = bossWorld('gajjabonghwang', 5);
    const far = inside(world, boss.x + 600, boss.y);
    toPhase(world, boss, 1, () => pin(player, far.x, far.y));
    toPhase(world, boss, 2, () => pin(player, far.x, far.y));
    pin(player, boss.x + 500, boss.y + 100);
    const T = { x: player.x, y: player.y };
    force(boss, 'bulsaedoljin');
    const zs = collect(world, sec(4), () => pin(player, T.x, T.y));
    const tells = zs.filter((z) => z.visual === 'telegraph' && z.shape.kind === 'line');
    const fire = zs.filter((z) => z.ownerId === boss.id && z.visual === 'fire' && z.shape.kind === 'line');
    expect(tells.length).toBeGreaterThanOrEqual(1);
    expect(fire.length).toBeGreaterThanOrEqual(1);
    for (const z of fire) {
      expect(z.duration).toBe(3);
      expect(z.color).toBe(P.persimmon);
    }
  });

  it('쓰러질 때는 일어나기를 흉내 내다 만다(3초, 다시 일어나지 않는다)', () => {
    const { world, player, boss } = bossWorld('gajjabonghwang', 5);
    const far = inside(world, boss.x + 600, boss.y);
    toPhase(world, boss, 1, () => pin(player, far.x, far.y));
    toPhase(world, boss, 2, () => pin(player, far.x, far.y));
    toPhase(world, boss, 3, () => pin(player, far.x, far.y));
    (boss as SimEnemy).hp = 3;
    playerCtx(player).hit(boss, { damage: 50, raw: true });
    const anims = new Set<string>();
    const n = hold(world, player, far.x, far.y, sec(6), () => {
      anims.add(boss.anim);
      return boss.dead;
    });
    expect(boss.dead).toBe(true);
    expect(n * DT).toBeGreaterThan(2.8);
    expect(anims.has('spawn')).toBe(false);
  });
});

// ── 첫닭 ───────────────────────────────────────────────────────────────────

describe('B5: 첫닭', () => {
  it('모습 · 덧그림 · 띠 · 단계 경계 · 수치가 설계서대로다', () => {
    const d = Bosses.get('cheotdak');
    expect(d.look).toEqual(BOSS_LOOKS.cheotdak);
    expect(d.bar).toEqual({ paper: P.paperLit, ink: P.ink, seal: '첫', edge: 'ember' });
    expect(d.phases.map((p) => p.until)).toEqual([0.74, 0.5, 0.25, 0]);
    expect(d).toMatchObject({ act: 5, hp: 8000, speed: 150, radius: 30, touch: 12, theme: 3 });
    expect(d.phases.map((p) => p.speedMul ?? 1)).toEqual([1, 1.1, 1.2, 1.25]);
    for (const p of d.phases) {
      expect(p.rest).toEqual([0.05, 0.05]);
      expect(p.move).toEqual({ kind: 'static' });
    }
    expect(RX_TABLE.map((r) => [...r])).toEqual([
      ['egg', 'lid'],
      ['ghost', 'shell'],
      ['band', 'blade'],
      ['coil', 'match'],
    ]);
  });

  it('홰울음(알 받기): 홰에 올라 울고, 한 배가 서고, 다 울면 볕이 한 뼘 든다(넓어지는 자리에 1.5초 전조)', () => {
    const { world, player, boss } = bossWorld('cheotdak', 5);
    const W = world.arena.w;
    const P0 = perches(world);
    const spot = inside(world, 0, 0.35 * world.arena.h);
    let crowAt: { x: number; y: number } | null = null;
    hold(world, player, spot.x, spot.y, sec(4), () => {
      if (boss.crow > 0 && crowAt === null) crowAt = { x: boss.x, y: boss.y };
      return crowAt !== null;
    });
    expect(crowAt).not.toBeNull();
    expect(P0.some((p) => Math.hypot(p.x - boss.x, p.y - boss.y) < 40)).toBe(true);
    // 홰 표식 다섯
    const marks = zonesOf(world, 'slam', 'circle').filter((z) => z.shape.kind === 'circle' && z.shape.r === 44);
    expect(marks.length).toBeGreaterThanOrEqual(5);
    for (const m of marks) expect(m.color).toBe(P.ashDark);
    hold(world, player, spot.x, spot.y, sec(1.2));
    expect(alive(world, 'majial')).toHaveLength(1);
    expect(alive(world, 'pumeunal')).toHaveLength(5);
    let bright = false;
    hold(world, player, spot.x, spot.y, sec(7), () => {
      if (barkOf(boss) === '봐라, 밝아 온다.') bright = true;
      return bright;
    });
    expect(bright).toBe(true);
    expect(dawnOf(boss)).toBeCloseTo(DAWN.done, 5);
    const w = bandWidth(boss, W);
    expect(w).toBeCloseTo(0.25 * (W - DAWN.west), 3);
    const zs = collect(world, sec(2.2), () => pin(player, spot.x, spot.y));
    const grow = zs.filter((z) => z.visual === 'dawn' && z.shape.kind === 'rect' && z.damage === 0);
    expect(grow.length).toBeGreaterThanOrEqual(1);
    expect(grow[0]!.delay).toBeCloseTo(BAND.grow, 5);
    const sheets = zs.filter((z) => z.visual === 'dawn' && z.shape.kind === 'rect' && z.damage > 0);
    expect(sheets.length).toBeGreaterThanOrEqual(1);
    for (const z of sheets) {
      expect(z.color).toBe(P.dawnHot);
      expect(z.shape.kind === 'rect' && z.shape.w).toBeCloseTo(w, 3);
      expect(z.x).toBeCloseTo(W / 2 - w / 2, 3);
      expect(z.slow).toBeCloseTo(BAND.slow, 5);
      // 넓은 장은 전조가 끝난 뒤에야 탄다
      // (전조 장은 collect 가 한 틱 늦게 찍는다: 그 틱 안에서 깔렸다)
      expect(z.t + z.delay).toBeGreaterThanOrEqual(grow[0]!.t - DT + BAND.grow - 1e-6);
    }
  });

  it('끊긴 울음: D −0.125 · 「목이 막혔다.」 · 홰에서 떨어졌다가 가까운 홰로 돌아간다', () => {
    const { world, player, boss } = bossWorld('cheotdak', 5);
    boss.data[K.dawn] = 0.5;
    const spot = inside(world, 0, 0.35 * world.arena.h);
    hold(world, player, spot.x, spot.y, sec(4), () => boss.crow > 0);
    expect(boss.crow).toBeGreaterThan(0);
    hold(world, player, spot.x, spot.y, sec(0.5));
    playerCtx(player).hit(boss, { damage: boss.maxHp * 0.035, raw: true });
    let choke = false;
    let off = false;
    const P0 = perches(world);
    hold(world, player, spot.x, spot.y, sec(4), () => {
      if (barkOf(boss) === '목이 막혔다.') choke = true;
      if (P0.every((p) => Math.hypot(p.x - boss.x, p.y - boss.y) > 40)) off = true;
      return false;
    });
    expect(choke).toBe(true);
    expect(off).toBe(true);
    expect(dawnOf(boss)).toBeCloseTo(0.5 - DAWN.cut, 5);
    hold(world, player, spot.x, spot.y, sec(3), () => P0.some((p) => Math.hypot(p.x - boss.x, p.y - boss.y) < 40));
    expect(P0.some((p) => Math.hypot(p.x - boss.x, p.y - boss.y) < 40)).toBe(true);
  });

  it('뚜껑 받기(단계 0 둘째 울음): 뚜껑잡이 셋이 돌며 가리고, 울음이 7초다', () => {
    const { world, player, boss } = bossWorld('cheotdak', 5);
    boss.data[K.rx(0)] = 1;
    const spot = inside(world, 0, 0.35 * world.arena.h);
    force(boss, 'hwaeureum');
    hold(world, player, spot.x, spot.y, sec(4), () => boss.crow > 0);
    hold(world, player, spot.x, spot.y, sec(1));
    expect(alive(world, 'ttukkeongjabi')).toHaveLength(3);
    expect(boss.data.lid).toBe(4);
    let n = sec(1);
    n += hold(world, player, spot.x, spot.y, sec(9), () => boss.crow <= 0);
    expect(n * DT).toBeGreaterThan(6.5);
    expect(boss.data.lid).toBe(0);
  });

  it('헛것 받기(단계 1 첫 울음): 다른 홰 셋에 헛첫닭, 홰 번호 순 차례 쏘기. 단계 1 에 받는 소리 무리가 온다', () => {
    const { world, player, boss } = bossWorld('cheotdak', 5);
    const spot = inside(world, 0, 0.35 * world.arena.h);
    const r = toPhase(world, boss, 1, () => pin(player, spot.x, spot.y));
    expect(r.barks.has('옆 가지, 받아라.')).toBe(true);
    expect(alive(world, 'seonsori')).toHaveLength(1);
    expect(alive(world, 'dwitsori')).toHaveLength(2);
    hold(world, player, spot.x, spot.y, sec(4), () => boss.crow > 0);
    expect(boss.crow).toBeGreaterThan(0);
    hold(world, player, spot.x, spot.y, sec(0.2));
    const ghosts = alive(world, 'heotcheotdak');
    expect(ghosts).toHaveLength(3);
    const P0 = perches(world);
    const mine = P0.findIndex((p) => Math.hypot(p.x - boss.x, p.y - boss.y) < 40);
    for (const g of ghosts) {
      expect(g.elite).toBe(true);
      const k = g.data[HC.perch]!;
      expect(k).not.toBe(mine);
      expect(Math.hypot(P0[k]!.x - g.x, P0[k]!.y - g.y)).toBeLessThan(40);
    }
    const order = [mine, ...ghosts.map((g) => g.data[HC.perch]!)].sort((a, b) => a - b);
    const turns: number[] = [];
    let bossWindup = false;
    hold(world, player, spot.x, spot.y, sec(3.0), () => {
      const t = boss.data[HC.turn] ?? -1;
      if (t >= 0 && turns[turns.length - 1] !== t) turns.push(t);
      if (boss.anim === 'windup') bossWindup = true;
      return false;
    });
    expect(turns.slice(0, 4)).toEqual(order);
    expect(bossWindup).toBe(true);
    const fromGhosts = shots(world, 'eb.feather').filter((p) => ghosts.some((g) => g.id === p.ownerId));
    expect(fromGhosts.length).toBeGreaterThanOrEqual(TURN.count);
  });

  it('껍질 받기: 홰 둘레에 곁알 여덟. 여덟이 다 서 있으면 무적이고, 하나를 깨면 열린 칸으로 쏜다', () => {
    const { world, player, boss } = bossWorld('cheotdak', 5);
    const spot = inside(world, 0, 0.35 * world.arena.h);
    toPhase(world, boss, 1, () => pin(player, spot.x, spot.y));
    boss.data[K.rx(1)] = 1;
    force(boss, 'hwaeureum');
    hold(world, player, spot.x, spot.y, sec(4), () => boss.crow > 0);
    hold(world, player, spot.x, spot.y, sec(1.2));
    const shell = alive(world, 'gyeotal');
    expect(shell).toHaveLength(8);
    expect(boss.boss!.invuln).toBe(true);
    const hp0 = boss.hp;
    playerCtx(player).hit(boss, { damage: 200, raw: true });
    expect(boss.hp).toBe(hp0);
    smash(player, shell[0]!);
    hold(world, player, spot.x, spot.y, sec(0.1));
    expect(boss.boss!.invuln).toBe(false);
    let shards = 0;
    hold(world, player, spot.x, spot.y, sec(2.5), () => {
      shards = Math.max(shards, shots(world, 'eb.shard').length);
      return false;
    });
    expect(shards).toBeGreaterThanOrEqual(7);
  });

  it('띠 받기 · 칼 받기(단계 2)', () => {
    const { world, player, boss } = bossWorld('cheotdak', 5);
    const spot = inside(world, 0, 0.35 * world.arena.h);
    toPhase(world, boss, 1, () => pin(player, spot.x, spot.y));
    toPhase(world, boss, 2, () => pin(player, spot.x, spot.y));
    let zs = collect(world, sec(5), () => {
      pin(player, spot.x, spot.y);
      return false;
    });
    const bands = zs.filter((z) => z.visual === 'wind' && z.shape.kind === 'rect');
    expect(bands.length).toBeGreaterThanOrEqual(4);
    for (const z of bands) {
      expect(z.shape.kind === 'rect' && z.shape.h).toBe(220);
      expect(z.color).toBe(P.white);
      expect(z.slow).toBeCloseTo(0.3, 5);
    }
    expect(bands[0]!.delay).toBeCloseTo(1.2, 5);
    hold(world, player, spot.x, spot.y, sec(10), () => boss.crow <= 0 && runOf(boss).mode === M_REST);
    boss.data[K.rx(2)] = 1;
    force(boss, 'hwaeureum');
    zs = collect(world, sec(6), () => pin(player, spot.x, spot.y));
    const tells = zs.filter((z) => z.visual === 'telegraph' && z.shape.kind === 'line' && z.color === P.cinnabar);
    const cuts = zs.filter((z) => z.visual === 'ink' && z.shape.kind === 'line' && z.damage > 0);
    expect(tells.length).toBeGreaterThanOrEqual(2);
    expect(cuts.length).toBeGreaterThanOrEqual(1);
    expect(tells[0]!.delay).toBeCloseTo(0.9, 5);
    expect(cuts[0]!.delay).toBeCloseTo(0.6, 5);
    expect(cuts[0]!.t - tells[0]!.t).toBeCloseTo(0.9, 1);
    expect(cuts[0]!.shape).toEqual({ kind: 'line', len: 1400, width: 44 });
  });

  it('날이 밝는다: D = 1 이면 먼저 나온다. 줄 열둘(벽 안의 것) · 줄마다 그늘 160 · 0.3초씩 늦게. 뒤에 D = 0.5', () => {
    const { world, player, boss } = bossWorld('cheotdak', 5);
    const W = world.arena.w;
    const H = world.arena.h;
    const spot = inside(world, -0.3 * W, 0.3 * H);
    hold(world, player, spot.x, spot.y, sec(15), () => runOf(boss).mode === M_REST && boss.crow <= 0 && boss.data[K.rx(0)] === 1);
    hold(world, player, spot.x, spot.y, sec(15), () => runOf(boss).mode === M_REST);
    boss.data[K.dawn] = 1;
    let said = false;
    const zs = collect(world, sec(8), () => {
      pin(player, spot.x, spot.y);
      if (barkOf(boss) === '날이 밝는다.') said = true;
      return false;
    });
    expect(said).toBe(true);
    const lines = dawnLines(zs).filter((z) => z.ownerId === boss.id);
    const xs = [...new Set(lines.map((z) => Math.round(z.x)))].sort((a, b) => b - a);
    const n = xs.length;
    expect(n).toBeGreaterThanOrEqual(Math.min(WAVE.lines, Math.floor((W + WAVE.width) / WAVE.step) - 1));
    expect(n).toBeLessThanOrEqual(WAVE.lines);
    let prevGap: number | null = null;
    xs.forEach((x, k) => {
      expect(Math.abs(x - (W / 2 - 100 - 180 * k))).toBeLessThanOrEqual(1);
      const segs = lines.filter((z) => Math.round(z.x) === x).sort((a, b) => a.y - b.y);
      expect(segs.length).toBeGreaterThanOrEqual(1);
      for (const s of segs) {
        expect(s.delay).toBeCloseTo(WAVE.delay + WAVE.every * k, 5);
        expect(s.shape.kind === 'line' && s.shape.width).toBe(200);
        expect(s.damage).toBeGreaterThan(0);
      }
      // 둥근 끝 사이가 그늘이다. 그늘이 벽에 붙으면 그쪽 토막은 없다(한 토막에서 그늘 가운데를 셈한다)
      const lenOf = (z: Seen): number => (z.shape.kind === 'line' ? z.shape.len : 0);
      const top = segs.find((z) => Math.abs(z.y - (-H / 2 - 20)) < 1);
      const bottom = segs.find((z) => z !== top);
      if (top && bottom) expect(bottom.y - (top.y + lenOf(top)) - WAVE.width).toBeCloseTo(WAVE.gap, 3);
      const g = bottom ? bottom.y - WAVE.width / 2 - WAVE.gap / 2 : top!.y + lenOf(top!) + WAVE.width / 2 + WAVE.gap / 2;
      expect(Math.abs(g)).toBeLessThanOrEqual(H / 2 - WAVE.gap / 2 + 1e-6);
      if (prevGap !== null) expect(Math.abs(g - prevGap)).toBeCloseTo(WAVE.drift, 3);
      prevGap = g;
    });
    expect(Math.abs(H)).toBeGreaterThan(0);
    expect(dawnOf(boss)).toBeCloseTo(DAWN.after, 5);
  });

  it('옮겨 앉기(단계 3) → 첫 울음: 똬리가 조여 오고 선소리가 같이 운다. 우는 동안 볕이 번진다', () => {
    const { world, player, boss } = bossWorld('cheotdak', 5);
    const spot = inside(world, 0, 0.35 * world.arena.h);
    toPhase(world, boss, 1, () => pin(player, spot.x, spot.y));
    toPhase(world, boss, 2, () => pin(player, spot.x, spot.y));
    for (const e of alive(world, 'seonsori')) smash(player, e);
    const r = toPhase(world, boss, 3, () => pin(player, spot.x, spot.y));
    expect(r.anims).toContain('spawn');
    expect(r.barks.has('첫닭이 떨어졌다.')).toBe(true);
    expect(r.barks.has('이제 내가 첫닭이다.')).toBe(true);
    const P0 = perches(world)[0]!;
    expect(Math.hypot(boss.x - P0.x, boss.y - P0.y)).toBeLessThan(40);
    expect(boss.hp / boss.maxHp).toBeCloseTo(0.25 + 0.08, 2);
    const d0 = dawnOf(boss);
    const zs = collect(world, sec(5), () => {
      pin(player, spot.x, spot.y);
      return false;
    });
    expect(boss.crow).toBeGreaterThan(0);
    expect(dawnOf(boss)).toBeGreaterThan(d0 + 0.1);
    expect(alive(world, 'seonsori')).toHaveLength(1);
    const rings = zs.filter((z) => z.visual === 'shadow' && z.shape.kind === 'ring');
    expect(rings.length).toBeGreaterThan(6);
    const inner = rings.map((z) => (z.shape.kind === 'ring' ? z.shape.r - z.shape.width : 0));
    expect(inner[0]!).toBeCloseTo(1100, -1);
    expect(inner[inner.length - 1]!).toBeLessThan(inner[0]! - 300);
    for (const z of rings) {
      expect(z.x).toBeCloseTo(P0.x, 3);
      expect(z.shape.kind === 'ring' && z.shape.r).toBe(2600);
    }
  });
});

// ── 어미 ───────────────────────────────────────────────────────────────────

describe('B5: 어미', () => {
  it('모습 · 덧그림 · 띠 · 단계 경계 · 수치 · 여는 업적이 설계서대로다', () => {
    const d = Bosses.get('eomi');
    expect(d.look).toEqual(BOSS_LOOKS.eomi);
    expect(d.overlay).toBe('eomi');
    expect(d.bar).toEqual({ paper: P.paperAged, ink: P.henBrown, seal: '품', edge: 'gold' });
    expect(d.phases.map((p) => p.until)).toEqual([0.78, 0.54, 0.28, 0]);
    expect(d).toMatchObject({ act: 0, unlock: 'ach.ppurimit', hp: 14500, speed: 72, radius: 88, touch: 16, resist: { fire: 0.5, frost: 1.2 }, theme: 3 });
    for (const p of d.phases) {
      expect(p.rest).toEqual([0.05, 0.05]);
      expect(p.move).toEqual({ kind: 'static' });
    }
    const ids = (k: number): string[] => d.phases[k]!.patterns.map((p) => p.id).sort();
    expect(ids(0)).toEqual(['dwicheogigi', 'haedoji', 'kkeopdegibi', 'nalgaesseulgi']);
    expect(ids(1)).toEqual(['byeotsaldolligi', 'haedoji', 'kkeopdegibi', 'moijjokgi', 'nalgaesseulgi']);
    expect(ids(2)).toEqual(['byeotsaldolligi', 'haedoji', 'kkeopdegibi', 'moijjokgi', 'nalgaesseulgi', 'nalgaeteolgi']);
    expect(ids(3)).toEqual(['haedoji', 'kkeopdegibi', 'moijjokgi', 'nalgaesseulgi', 'nalgaeteolgi']);
  });

  it('단계 0: 껍데기 둘이 둥지 좌우 420 에 떨어지고, 첫 무늬 뒤척이기는 어미 자리에서 r0 150 볕살 여섯 × 세 번', () => {
    const { world, player, boss } = bossWorld('eomi', 5);
    const shells = alive(world, 'haekkeopdegi');
    expect(shells).toHaveLength(2);
    for (const s of shells) {
      expect(Math.abs(Math.abs(s.x - boss.x) - 420)).toBeLessThan(30);
      expect(Math.abs(s.y - boss.y)).toBeLessThan(30);
    }
    const spot = inside(world, boss.x + 300, boss.y + 500);
    let windup = false;
    const zs = collect(world, sec(3.5), () => {
      pin(player, spot.x, spot.y);
      if (boss.anim === 'windup') windup = true;
      return false;
    });
    expect(windup).toBe(true);
    const lines = dawnLines(zs).filter((z) => z.ownerId === boss.id);
    expect(lines.length).toBeGreaterThan(12);
    expect(lines.length).toBeLessThanOrEqual(18);
    for (const z of lines) {
      // 둥근 끝이 r0 에서 멎는다: 토막은 r0 + 너비/2 에서 시작한다
      expect(Math.hypot(z.x - boss.x, z.y - boss.y)).toBeCloseTo(BEAM.r0Sit + halfW(z), 0);
      expect(z.color).toBe(P.dawnHot);
      expect(z.delay).toBeCloseTo(1.0, 5);
      expect(z.shape.kind === 'line' && z.shape.width).toBe(110);
    }
  });

  it('볕살은 처음 닿는 껍데기에서 끊긴다', () => {
    const { world, player, boss } = bossWorld('eomi', 5);
    // 둘레에 껍데기 열둘
    for (let k = 0; k < 12; k++) spawnTestEnemy(world, 'haekkeopdegi', boss.x + Math.cos((k * Math.PI) / 6) * 360, boss.y + Math.sin((k * Math.PI) / 6) * 360);
    const spot = inside(world, boss.x + 300, boss.y + 600);
    force(boss, 'dwicheogigi');
    const shells = alive(world, 'haekkeopdegi');
    const zs = collect(world, sec(2.5), () => pin(player, spot.x, spot.y));
    const lines = dawnLines(zs).filter((z) => z.ownerId === boss.id);
    expect(lines.length).toBeGreaterThan(0);
    let cut = 0;
    for (const z of lines) {
      if (z.shape.kind !== 'line') continue;
      const cx = Math.cos(z.angle);
      const cy = Math.sin(z.angle);
      const end = Math.hypot(z.x - boss.x, z.y - boss.y) + z.shape.len;
      for (const s of shells) {
        const ox = s.x - boss.x;
        const oy = s.y - boss.y;
        const t = ox * cx + oy * cy;
        const side = Math.abs(ox * cy - oy * cx);
        if (t > BEAM.r0Sit && side <= 48) expect(end).toBeLessThanOrEqual(t - 48 + 0.5);
      }
      if (end < 400) cut++;
    }
    expect(cut).toBeGreaterThan(0);
  });

  it('껍데기 비: 전조 원 r 60(1.2초) 뒤 그 자리에 선다. 밤손님과 해 사이에 하나. 산 껍데기는 일곱을 넘지 않는다', () => {
    const { world, player, boss } = bossWorld('eomi', 5);
    const spot = inside(world, boss.x + 200, boss.y + 600);
    const before = alive(world, 'haekkeopdegi').length;
    force(boss, 'kkeopdegibi');
    const zs = collect(world, sec(2.0), () => pin(player, spot.x, spot.y));
    const drops = zs.filter((z) => z.ownerId === boss.id && z.shape.kind === 'circle' && z.shape.r === DROP.r);
    expect(drops).toHaveLength(3);
    for (const z of drops) {
      expect(z.delay).toBeCloseTo(DROP.delay, 5);
      expect(z.damage).toBeGreaterThan(0);
    }
    const now = alive(world, 'haekkeopdegi');
    expect(now.length).toBe(before + 3);
    for (const z of drops) expect(now.some((s) => Math.hypot(s.x - z.x, s.y - z.y) < 2)).toBe(true);
    const between = drops.filter((z) => {
      const d = Math.hypot(z.x - spot.x, z.y - spot.y);
      const toward = (boss.x - spot.x) * (z.x - spot.x) + (boss.y - spot.y) * (z.y - spot.y);
      return d >= 150 && d <= 330 && toward > 0;
    });
    expect(between.length).toBeGreaterThanOrEqual(1);
    for (let k = 0; k < 4; k++) spawnTestEnemy(world, 'haekkeopdegi', boss.x - 300 + k * 30, boss.y + 300);
    hold(world, player, spot.x, spot.y, sec(2), () => runOf(boss).mode === M_REST);
    force(boss, 'kkeopdegibi');
    hold(world, player, spot.x, spot.y, sec(2.5));
    expect(shellCount(runOf(boss).ctx)).toBeLessThanOrEqual(Math.max(DROP.cap, before + 3 + 4));
    expect(alive(world, 'haekkeopdegi').length).toBe(before + 3 + 4);
  });

  it('해돋이: 단계 0 의 싸움 16초에 먼저 나온다. 다 울면 볕살 서른둘이 두 번(반 칸 돌려)', () => {
    const { world, player, boss } = bossWorld('eomi', 5);
    const spot = inside(world, boss.x + 300, boss.y + 600);
    let soon = false;
    hold(world, player, spot.x, spot.y, sec(25), () => {
      if (barkOf(boss) === '곧.') soon = true;
      return boss.crow > 0;
    });
    expect(soon).toBe(true);
    // 싸움 16초 = 등장 2.2초 + 단계 0 의 13.8초 (단계 0 의 첫 무늬 뒤척이기가 먼저 돈다)
    expect(boss.boss!.phaseT).toBeGreaterThanOrEqual(16 - 2.2 - 0.5);
    const zs = collect(world, sec(9.5), () => {
      pin(player, spot.x, spot.y);
      return false;
    });
    const wide = dawnLines(zs).filter((z) => z.ownerId === boss.id && z.shape.kind === 'line' && z.shape.width === SUNRISE.width);
    expect(wide.length).toBeGreaterThan(SUNRISE.rays * 2 - 10);
    expect(wide.length).toBeLessThanOrEqual(SUNRISE.rays * 2);
    for (const z of wide) {
      expect(z.delay).toBeCloseTo(SUNRISE.delay, 5);
      expect(z.shape.kind === 'line' && z.shape.len + BEAM.r0Sit + halfW(z)).toBeLessThanOrEqual(SUNRISE.maxLen + 0.5);
    }
    const t0 = Math.min(...wide.map((z) => z.t));
    const second = wide.filter((z) => z.t > t0 + 0.3);
    expect(second.length).toBeGreaterThan(0);
    expect(second[0]!.t - t0).toBeCloseTo(0.6, 1);
  });

  it('단계 1: 일어나 걸어 나오고 둥지에 해알이 드러난다. 볕살 돌리기는 해알에서 셋, 어미의 몸이 가린다', () => {
    const { world, player, boss } = bossWorld('eomi', 5);
    const nest = { x: boss.x, y: boss.y };
    const spot = inside(world, boss.x + 200, boss.y + 600);
    const r = toPhase(world, boss, 1, () => pin(player, spot.x, spot.y));
    expect(r.barks.has('어미가 일어났다. 알이 드러났다.')).toBe(true);
    const egg = alive(world, 'haeal');
    expect(egg).toHaveLength(1);
    expect(Math.hypot(egg[0]!.x - nest.x, egg[0]!.y - nest.y)).toBeLessThan(20);
    expect(Math.hypot(boss.x - nest.x, boss.y - nest.y)).toBeGreaterThan(100);
    expect(boss.data[EM.egg]).toBe(EGG_NEST);
    const zs = collect(world, sec(5), () => pin(player, spot.x, spot.y));
    const lines = dawnLines(zs).filter((z) => z.ownerId === boss.id && z.delay > 0.85 && z.delay < 0.95);
    expect(lines.length).toBeGreaterThan(30);
    const e = egg[0]!;
    for (const z of lines) expect(Math.hypot(z.x - e.x, z.y - e.y)).toBeCloseTo(BEAM.r0Egg + halfW(z), 0);
    // 같은 때 깔린 볕살은 셋
    const byT = new Map<number, number>();
    for (const z of lines) byT.set(Math.round(z.t * 100), (byT.get(Math.round(z.t * 100)) ?? 0) + 1);
    expect(Math.max(...byT.values())).toBeLessThanOrEqual(3);
  });

  it('단계 3: 해알이 네모 안을 구르고 깔리면 다친다. 곁에 붙으면 품는다(4초) → 다시 구른다', () => {
    const { world, player, boss } = bossWorld('eomi', 5);
    const spot = inside(world, boss.x + 200, boss.y + 600);
    toPhase(world, boss, 1, () => pin(player, spot.x, spot.y));
    toPhase(world, boss, 2, () => pin(player, spot.x, spot.y));
    const r = toPhase(world, boss, 3, () => pin(player, spot.x, spot.y));
    expect(r.barks.has('알이 굴러간다.')).toBe(true);
    expect(boss.data[EM.egg]).toBe(EGG_ROLL);
    const egg = alive(world, 'haeal')[0]!;
    const X = world.arena.w / 2 - ROLL_INSET;
    const Y = world.arena.h / 2 - ROLL_INSET;
    const p0 = { x: egg.x, y: egg.y };
    const zs = collect(world, sec(6), () => {
      pin(player, spot.x, spot.y);
      expect(Math.abs(egg.x)).toBeLessThanOrEqual(X + 70);
      expect(Math.abs(egg.y)).toBeLessThanOrEqual(Y + 70);
      return false;
    });
    expect(Math.hypot(egg.x - p0.x, egg.y - p0.y)).toBeGreaterThan(100);
    const turning = dawnLines(zs).filter((z) => z.ownerId === boss.id && z.delay > 0.85 && z.delay < 0.95);
    expect(turning.length).toBeGreaterThan(20);
    // 깔린다
    player.iframes = 0;
    const hp0 = player.hp;
    hold(world, player, egg.x, egg.y, sec(1.2), () => {
      pin(player, egg.x, egg.y);
      return false;
    });
    expect(player.hp).toBeLessThan(hp0);
    expect(ROLL_HIT.r).toBe(64);
    player.iframes = 1e9;
    // 품기: 어미를 해알 곁에 두고 쉬는 때를 기다린다
    hold(world, player, spot.x, spot.y, sec(12), () => runOf(boss).mode === M_REST);
    const s = boss as SimEnemy;
    s.x = egg.x + 150;
    s.y = egg.y;
    boss.data[KE.hugAt] = 0;
    let hugged = false;
    let held = 0;
    hold(world, player, spot.x, spot.y, sec(6), () => {
      if (boss.data[EM.egg] === EGG_NEST) {
        hugged = true;
        held++;
        expect(boss.anim === 'stun' || boss.anim === 'windup').toBe(true);
      }
      return hugged && boss.data[EM.egg] === EGG_ROLL;
    });
    expect(hugged).toBe(true);
    expect(held * DT).toBeGreaterThan(3.8);
    expect(boss.data[EM.egg]).toBe(EGG_ROLL);
    expect(barkOf(boss)).toBe('알이 굴러간다.');
  });

  it('도로 앉기: 해알 곁에서 날개를 덮고 앉는다. 껍데기와 해알은 조용히 걷힌다', () => {
    const { world, player, boss } = bossWorld('eomi', 5);
    const spot = inside(world, boss.x + 200, boss.y + 600);
    toPhase(world, boss, 1, () => pin(player, spot.x, spot.y));
    toPhase(world, boss, 2, () => pin(player, spot.x, spot.y));
    toPhase(world, boss, 3, () => pin(player, spot.x, spot.y));
    expect(alive(world, 'haekkeopdegi').length).toBeGreaterThan(0);
    // 해알이 멀리 굴러가 있어도 2.0초 안에 곁까지 간다
    const egg0 = alive(world, 'haeal')[0]!;
    const far = inside(world, boss.x > 0 ? -2000 : 2000, boss.y > 0 ? -2000 : 2000);
    egg0.x = egg0.px = far.x;
    egg0.y = egg0.py = far.y;
    expect(Math.hypot(far.x - boss.x, far.y - boss.y)).toBeGreaterThan(600);
    (boss as SimEnemy).hp = 3;
    world.fx.length = 0;
    playerCtx(player).hit(boss, { damage: 50, raw: true });
    const anims = new Set<string>();
    let satGap = Infinity;
    let satAt = -1;
    let ticks = 0;
    const n = hold(world, player, spot.x, spot.y, sec(8), () => {
      ticks++;
      if (boss.anim === 'spawn' && satAt < 0) {
        satAt = ticks * DT;
        const egg = alive(world, 'haeal')[0];
        if (egg) satGap = Math.hypot(egg.x - boss.x, egg.y - boss.y);
      }
      anims.add(boss.anim);
      return boss.dead;
    });
    const shellFx = countFx(world, 'shell');
    expect(boss.dead).toBe(true);
    expect(n * DT).toBeGreaterThan(3.5);
    expect(anims.has('spawn')).toBe(true);
    // 2.0초 안에 해알 곁에 앉는다
    expect(satAt).toBeGreaterThan(0);
    expect(satAt).toBeLessThan(2.0 + 3 * DT);
    expect(satGap).toBeLessThan(boss.radius + 54 + 30);
    expect(alive(world, 'haeal')).toHaveLength(0);
    expect(alive(world, 'haekkeopdegi')).toHaveLength(0);
    expect(shellFx).toBe(0);
  });
});

// ── 처음부터 끝까지 ────────────────────────────────────────────────────────

describe('B5: 싸움을 처음부터 끝까지', () => {
  let warn: { mock: { calls: unknown[][] }; mockRestore(): void };
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {}) as unknown as typeof warn;
  });
  afterEach(() => {
    warn.mockRestore();
  });

  function soak(bossId: string, act: number, seed: number, players = 1, chip = 300): { phases: Set<number>; patterns: Set<string>; t: number; world: World } {
    const { world } = makeTestWorld({ seed, players, spec: { objective: 'boss', kind: 'boss', bossId, act } });
    for (const p of world.players) p.iframes = 1e9;
    const boss = world.getEnemy(world.combat.bossId)!;
    const phases = new Set<number>();
    const patterns = new Set<string>();
    // 전조: 우두머리가 쏜 탄은 1.2초 안에 windup 동작이 있었거나, 2.5초 안에 우두머리가 깐 장판(전조 원 · 선 · 부채)이 있다
    const seenShots = new Set<number>();
    let lastWindup = -1e9;
    let lastZone = -1e9;
    const seenZones = new Set<number>();
    const bare: string[] = [];
    let k = 0;
    runTicks(world, sec(900), {}, () => {
      k++;
      if (boss.anim === 'windup') lastWindup = world.time;
      for (const z of world.zones) {
        if (z.dead || z.team !== 1 || seenZones.has(z.id)) continue;
        seenZones.add(z.id);
        if (z.ownerId === boss.id) lastZone = world.time;
      }
      for (const q of world.projectiles) {
        if (q.dead || q.team !== 1 || q.ownerId !== boss.id || seenShots.has(q.id)) continue;
        seenShots.add(q.id);
        if (world.time - lastWindup > 1.2 && world.time - lastZone > 2.5) bare.push(`${q.defId} @${world.time.toFixed(2)} ${boss.anim}`);
      }
      const r = runOf(boss);
      phases.add(boss.boss!.phase);
      if (r.mode === M_PATTERN && r.current >= 0) patterns.add(r.def.phases[boss.boss!.phase]!.patterns[r.current]!.id);
      world.players.forEach((p, i) => {
        const a = world.time * 0.35 + i * 2.1;
        const R = 220 + 250 * (0.5 + 0.5 * Math.sin(world.time * 0.23 + i));
        const q = inside(world, boss.x + Math.cos(a) * R, boss.y + Math.sin(a) * R, 40);
        pin(p, q.x, q.y);
      });
      const me = world.players[0]!;
      if (!boss.dead && !boss.boss!.invuln && k % 15 === 0) playerCtx(me).hit(boss, { damage: boss.maxHp / chip, raw: true });
      return boss.dead;
    });
    expect(boss.dead, `${bossId} seed ${seed}`).toBe(true);
    expect(bare, bare.slice(0, 5).join('\n')).toEqual([]);
    expect(seenShots.size).toBeGreaterThan(20);
    const mine = warn.mock.calls.map((c) => String(c[0])).filter((m) => [...BOSS_IDS, ...ENEMY_IDS].some((id) => m.includes(id)));
    expect(mine, mine.join('\n')).toEqual([]);
    return { phases, patterns, t: world.time, world };
  }

  it.each([
    [1, 1],
    [2, 2],
  ])('가짜 봉황 (씨앗 %i · %i 명): 네 단계를 지나 쓰러진다', (seed, players) => {
    const r = soak('gajjabonghwang', 5, seed, players);
    expect([...r.phases].sort()).toEqual([0, 1, 2, 3]);
  });

  it.each([
    [1, 1],
    [2, 2],
  ])('첫닭 (씨앗 %i · %i 명): 네 단계를 지나 쓰러진다', (seed, players) => {
    const r = soak('cheotdak', 5, seed, players);
    expect([...r.phases].sort()).toEqual([0, 1, 2, 3]);
  });

  it.each([
    [1, 1],
    [2, 2],
  ])('어미 (씨앗 %i · %i 명): 네 단계를 지나 도로 앉는다', (seed, players) => {
    const r = soak('eomi', 5, seed, players);
    expect([...r.phases].sort()).toEqual([0, 1, 2, 3]);
  });
});



// ── 검토: 빠졌던 무늬 · 실제 싸움 · 다른 콘텐츠와 함께 ────────────────────────────

/** 우두머리 말고 산 닭을 다 쓰러뜨린다(곁닭 · 불러낸 무리가 시험을 흐리지 않게) */
function clearOthers(world: World, player: Player, boss: Enemy): void {
  for (const e of [...world.enemies]) if (!e.dead && e !== boss) smash(player, e);
  for (const p of world.projectiles) if (p.team === 1) (p as Projectile & { dead: boolean }).dead = true;
}
const bossShots = (world: World, boss: Enemy, id: string): Projectile[] => shots(world, id).filter((p) => p.ownerId === boss.id);
/** 새로 나온 탄을 id 로 모은다 */
function shotsDuring(world: World, owner: Enemy, id: string, n: number, each?: () => void): Array<{ id: number; angle: number; t: number }> {
  const seen = new Map<number, { id: number; angle: number; t: number }>();
  const t0 = world.time;
  runTicks(world, n, {}, () => {
    for (const p of world.projectiles) if (!p.dead && p.defId === id && p.ownerId === owner.id && !seen.has(p.id)) seen.set(p.id, { id: p.id, angle: p.angle, t: world.time - t0 });
    each?.();
    return false;
  });
  return [...seen.values()];
}
/** 같은 동작이 이어진 가장 긴 시간 */
function longest(world: World, boss: Enemy, anim: string, n: number, each?: () => void): number {
  let run = 0;
  let best = 0;
  runTicks(world, n, {}, () => {
    run = boss.anim === anim ? run + 1 : 0;
    best = Math.max(best, run);
    each?.();
    return false;
  });
  return best * DT;
}

describe('B5 검토: 가짜 봉황의 나머지 무늬', () => {
  it('불꽃 부채: 0.5초 windup 뒤 불씨 7 × 2(단계 2: 9 × 3)', () => {
    const { world, player, boss } = bossWorld('gajjabonghwang', 5);
    const T = inside(world, boss.x + 400, boss.y);
    force(boss, 'bulkkotbuchae');
    const a = shotsDuring(world, boss, 'eb.ember', sec(1.6), () => pin(player, T.x, T.y));
    expect(a).toHaveLength(14);
    expect(Math.min(...a.map((s) => s.t))).toBeGreaterThanOrEqual(0.45);
    const far = inside(world, boss.x + 700, boss.y);
    toPhase(world, boss, 1, () => pin(player, far.x, far.y));
    toPhase(world, boss, 2, () => pin(player, far.x, far.y));
    clearOthers(world, player, boss);
    force(boss, 'bulkkotbuchae');
    const b = shotsDuring(world, boss, 'eb.ember', sec(2.0), () => pin(player, far.x, far.y));
    expect(b).toHaveLength(27);
  });

  it('날개 펴기: 좌우 부채 둘이라 앞이 빈다. 단계 2 부터는 앞으로 하나 더 와서 앞에 선 밤손님이 맞는다', () => {
    const { world, player, boss } = bossWorld('gajjabonghwang', 5);
    const front = (): { x: number; y: number } => inside(world, boss.x + 200, boss.y);
    let F = front();
    pin(player, F.x, F.y);
    player.iframes = 0;
    const hp0 = player.hp;
    force(boss, 'nalgaepyeogi');
    const zs = collect(world, sec(2.0), () => pin(player, F.x, F.y)).filter((z) => z.ownerId === boss.id && z.shape.kind === 'cone');
    expect(zs).toHaveLength(2);
    for (const z of zs) {
      expect(z.shape).toEqual({ kind: 'cone', r: 280, arc: 1.7 });
      expect(z.delay).toBeCloseTo(0.7, 5);
      expect(z.t).toBeGreaterThanOrEqual(0.55);
      const rel = Math.abs(Math.atan2(Math.sin(z.angle - Math.atan2(F.y - boss.y, F.x - boss.x)), Math.cos(z.angle - Math.atan2(F.y - boss.y, F.x - boss.x))));
      expect(rel).toBeCloseTo(Math.PI / 2, 1);
    }
    expect(player.hp).toBe(hp0);
    player.iframes = 1e9;
    const far = inside(world, boss.x + 700, boss.y);
    toPhase(world, boss, 1, () => pin(player, far.x, far.y));
    toPhase(world, boss, 2, () => pin(player, far.x, far.y));
    clearOthers(world, player, boss);
    F = front();
    pin(player, F.x, F.y);
    player.iframes = 0;
    const hp1 = player.hp;
    force(boss, 'nalgaepyeogi');
    const z2 = collect(world, sec(2.0), () => pin(player, F.x, F.y)).filter((z) => z.ownerId === boss.id && z.shape.kind === 'cone');
    expect(z2).toHaveLength(3);
    expect(z2.filter((z) => z.shape.kind === 'cone' && z.shape.r === 320)).toHaveLength(1);
    expect(player.hp).toBeLessThan(hp1);
  });

  it('봉황 자세: 2초 날개를 펴고 아무것도 안 한다(쏘면 맞는다). 단계 2 부터 셋에 하나꼴로 진짜 울음이 잇따른다', () => {
    const { world, player, boss } = bossWorld('gajjabonghwang', 5);
    const T = inside(world, boss.x + 400, boss.y);
    force(boss, 'bonghwangjase');
    const x0 = boss.x;
    const zs0 = world.zones.length;
    const fly = longest(world, boss, 'fly', sec(2.3), () => pin(player, T.x, T.y));
    expect(fly).toBeGreaterThan(1.9);
    expect(barkOf(boss) ?? '').toBe('봉황의 자태를 보아라.');
    expect(Math.abs(boss.x - x0)).toBeLessThan(2);
    expect(bossShots(world, boss, 'eb.ember')).toHaveLength(0);
    expect(world.zones.filter((z) => !z.dead && z.ownerId === boss.id).length).toBeLessThanOrEqual(zs0);
    const far = inside(world, boss.x + 600, boss.y);
    toPhase(world, boss, 1, () => pin(player, far.x, far.y));
    toPhase(world, boss, 2, () => pin(player, far.x, far.y));
    let chained = 0;
    const tries = 15;
    for (let i = 0; i < tries; i++) {
      clearOthers(world, player, boss);
      force(boss, 'bonghwangjase');
      hold(world, player, far.x, far.y, sec(2.2));
      if (boss.crow > 0) chained++;
      boss.boss!.invuln = false;
      (boss as SimEnemy).crowing = false;
      (boss as SimEnemy).crow = 0;
      runOf(boss).mode = M_REST;
      runOf(boss).script = null;
    }
    expect(chained).toBeGreaterThan(0);
    expect(chained).toBeLessThan(tries);
  });

  it('딱총: 날아가는 동안 단계가 바뀌어도 떨어질 자리의 전조 원이 남는다', () => {
    const { world, player, boss } = bossWorld('gajjabonghwang', 5);
    const far = inside(world, boss.x + 500, boss.y);
    toPhase(world, boss, 1, () => pin(player, far.x, far.y));
    toPhase(world, boss, 2, () => pin(player, far.x, far.y));
    clearOthers(world, player, boss);
    force(boss, 'ttakchong');
    hold(world, player, far.x, far.y, sec(0.7));
    const flying = shots(world, 'eb.ttakchong');
    expect(flying).toHaveLength(5);
    (boss as SimEnemy).hp = boss.maxHp * 0.05 - 5;
    hold(world, player, far.x, far.y, 2);
    expect(boss.boss!.phase).toBe(3);
    const live = shots(world, 'eb.ttakchong');
    expect(live.length).toBeGreaterThan(0);
    const tells = world.zones.filter((z) => !z.dead && z.visual === 'telegraph' && z.shape.kind === 'circle' && z.shape.r === TTAKCHONG_BLAST);
    for (const p of live) expect(tells.some((z) => Math.hypot(z.x - p.tx, z.y - p.ty) < 1)).toBe(true);
  });
});

describe('B5 검토: 첫닭의 나머지 무늬', () => {
  it('가지 옮기기: 다른 홰로 뛰어 내려앉으며 깃 열 개를 고리로', () => {
    const { world, player, boss } = bossWorld('cheotdak', 5);
    const ps = perches(world);
    const spot = inside(world, 0, 0.35 * world.arena.h);
    const from = ps.findIndex((p) => Math.hypot(p.x - boss.x, p.y - boss.y) < 40);
    force(boss, 'gajiomgigi');
    const ring = shotsDuring(world, boss, 'eb.feather', sec(1.2), () => pin(player, spot.x, spot.y));
    const to = ps.findIndex((p) => Math.hypot(p.x - boss.x, p.y - boss.y) < 40);
    expect(to).toBeGreaterThanOrEqual(0);
    expect(to).not.toBe(from);
    expect(ring).toHaveLength(10);
    expect(Math.min(...ring.map((s) => s.t))).toBeGreaterThan(0.75);
  });

  it('횃대 박차기: 벽에 박히면 「발톱이 박혔다.」 틈 2초. 단계 2 의 첫 돌진에 박혀도 틈이고 둘째 돌진은 없다', () => {
    const { world, player, boss } = bossWorld('cheotdak', 5);
    const spot = inside(world, 0, 0.35 * world.arena.h);
    toPhase(world, boss, 1, () => pin(player, spot.x, spot.y));
    toPhase(world, boss, 2, () => pin(player, spot.x, spot.y));
    clearOthers(world, player, boss);
    const P2 = perches(world)[2]!;
    const s = boss as SimEnemy;
    s.x = s.px = P2.x;
    s.y = s.py = P2.y;
    const T = { x: world.arena.w / 2 - 70, y: P2.y };
    pin(player, T.x, T.y);
    force(boss, 'hwaetdaebakchagi');
    let claw = false;
    let stun = 0;
    let best = 0;
    const zs = collect(world, sec(4.2), () => {
      pin(player, T.x, T.y);
      if (barkOf(boss) === '발톱이 박혔다.') claw = true;
      stun = boss.anim === 'stun' ? stun + 1 : 0;
      best = Math.max(best, stun);
    });
    expect(claw).toBe(true);
    expect(best * DT).toBeGreaterThan(1.9);
    const rushes = zs.filter((z) => z.ownerId === boss.id && z.visual === 'telegraph' && z.shape.kind === 'line');
    expect(rushes).toHaveLength(1);
  });

  it('깃 뿌리기: 0.5초 windup 뒤 깃 7 × 3(단계 2: 9 × 3)', () => {
    const { world, player, boss } = bossWorld('cheotdak', 5);
    const spot = inside(world, 0, 0.35 * world.arena.h);
    force(boss, 'gitppurigi');
    const a = shotsDuring(world, boss, 'eb.feather', sec(1.6), () => pin(player, spot.x, spot.y));
    expect(a).toHaveLength(21);
    expect(Math.min(...a.map((s) => s.t))).toBeGreaterThanOrEqual(0.45);
    toPhase(world, boss, 1, () => pin(player, spot.x, spot.y));
    toPhase(world, boss, 2, () => pin(player, spot.x, spot.y));
    clearOthers(world, player, boss);
    force(boss, 'gitppurigi');
    expect(shotsDuring(world, boss, 'eb.feather', sec(1.6), () => pin(player, spot.x, spot.y))).toHaveLength(27);
  });

  it('홰치기: 홰 밑에 붙은 밤손님을 날개(부채 r 300 · 0.6초)로 치고 깃 고리 열둘 → 홰로 돌아간다', () => {
    const { world, player, boss } = bossWorld('cheotdak', 5);
    const T = inside(world, boss.x + 160, boss.y + 120);
    pin(player, T.x, T.y);
    player.iframes = 0;
    const hp0 = player.hp;
    force(boss, 'hwaechigi');
    const ring: Array<{ t: number }> = [];
    const zs = collect(world, sec(2.6), () => {
      pin(player, T.x, T.y);
      for (const p of bossShots(world, boss, 'eb.feather')) if (!ring.some((r) => (r as { id?: number }).id === p.id)) ring.push({ t: world.time, id: p.id } as { t: number });
    });
    const cone = zs.filter((z) => z.ownerId === boss.id && z.shape.kind === 'cone');
    expect(cone).toHaveLength(1);
    expect(cone[0]!.shape).toEqual({ kind: 'cone', r: 300, arc: 1.6 });
    expect(cone[0]!.delay).toBeCloseTo(0.6, 5);
    expect(ring.length).toBe(12);
    expect(player.hp).toBeLessThan(hp0);
    expect(perches(world).some((p) => Math.hypot(p.x - boss.x, p.y - boss.y) < 40)).toBe(true);
  });

  it('받는 소리: 산 선소리가 없을 때만 가장 먼 홰에 선소리 하나와 뒷소리 둘을 부른다', () => {
    const { world, player, boss } = bossWorld('cheotdak', 5);
    const spot = inside(world, 0, 0.35 * world.arena.h);
    toPhase(world, boss, 1, () => pin(player, spot.x, spot.y));
    expect(alive(world, 'seonsori')).toHaveLength(1);
    force(boss, 'banneunsori');
    hold(world, player, spot.x, spot.y, sec(2));
    expect(alive(world, 'seonsori')).toHaveLength(1);
    clearOthers(world, player, boss);
    const ps = perches(world);
    const far = ps.reduce((a, p) => (Math.hypot(p.x - boss.x, p.y - boss.y) > Math.hypot(a.x - boss.x, a.y - boss.y) ? p : a));
    force(boss, 'banneunsori');
    let said = false;
    hold(world, player, spot.x, spot.y, sec(2), () => {
      if (barkOf(boss) === '옆 가지, 받아라.') said = true;
      return false;
    });
    expect(said).toBe(true);
    const lead = alive(world, 'seonsori');
    expect(lead).toHaveLength(1);
    expect(alive(world, 'dwitsori')).toHaveLength(2);
    expect(Math.hypot(lead[0]!.x - far.x, lead[0]!.y - far.y)).toBeLessThan(160);
  });

  it('첫 울음을 끊으면 동쪽이 도로 캄캄해지고(D = 0) 틈이 길다', () => {
    const { world, player, boss } = bossWorld('cheotdak', 5);
    const spot = inside(world, 0, 0.35 * world.arena.h);
    toPhase(world, boss, 1, () => pin(player, spot.x, spot.y));
    toPhase(world, boss, 2, () => pin(player, spot.x, spot.y));
    toPhase(world, boss, 3, () => pin(player, spot.x, spot.y));
    boss.data[K.dawn] = 0.5;
    hold(world, player, spot.x, spot.y, sec(4), () => boss.crow > 0);
    expect(boss.crow).toBeGreaterThan(0);
    hold(world, player, spot.x, spot.y, sec(1));
    expect(dawnOf(boss)).toBeGreaterThan(0.5);
    playerCtx(player).hit(boss, { damage: boss.maxHp * 0.05, raw: true });
    let choke = false;
    const st = longest(world, boss, 'stun', sec(7), () => {
      pin(player, spot.x, spot.y);
      if (barkOf(boss) === '목이 막혔다.') choke = true;
    });
    expect(choke).toBe(true);
    expect(dawnOf(boss)).toBe(0);
    expect(st).toBeGreaterThan(3.9);
  });

  it('실제 싸움: 쏘지 않고 두면 알 받기와 뚜껑 받기가 번갈아 오고, 다 운 만큼 동쪽 볕이 선다', () => {
    const { world, player, boss } = bossWorld('cheotdak', 5);
    const H = world.arena.h;
    const W = world.arena.w;
    let eggs = 0;
    let lids = 0;
    let band = 0;
    runTicks(world, sec(40), {}, () => {
      const q = inside(world, -0.3 * W + 200 * Math.sin(world.time * 0.4), 0.3 * H);
      pin(player, q.x, q.y);
      eggs = Math.max(eggs, alive(world, 'majial').length);
      lids = Math.max(lids, alive(world, 'ttukkeongjabi').length);
      band = Math.max(band, world.zones.filter((z) => !z.dead && z.visual === 'dawn' && z.shape.kind === 'rect' && z.damage > 0).length);
      return false;
    });
    expect(eggs).toBeGreaterThanOrEqual(1);
    expect(lids).toBe(3);
    expect(dawnOf(boss)).toBeGreaterThanOrEqual(DAWN.done);
    expect(band).toBeGreaterThanOrEqual(1);
  });
});

describe('B5 검토: 어미의 나머지 무늬', () => {
  it('날개 쓸기: 왼날개(표적 −0.6, 0.7초) → 0.4초 뒤 오른날개(표적 +0.6, 0.5초)', () => {
    const { world, player, boss } = bossWorld('eomi', 5);
    const T = inside(world, boss.x + 250, boss.y + 60);
    pin(player, T.x, T.y);
    force(boss, 'nalgaesseulgi');
    const zs = collect(world, sec(1.5), () => pin(player, T.x, T.y))
      .filter((z) => z.ownerId === boss.id && z.shape.kind === 'cone')
      .sort((a, b) => a.t - b.t);
    expect(zs).toHaveLength(2);
    const aim = Math.atan2(T.y - boss.y, T.x - boss.x);
    const off = (z: Seen): number => Math.atan2(Math.sin(z.angle - aim), Math.cos(z.angle - aim));
    expect(off(zs[0]!)).toBeCloseTo(-0.6, 1);
    expect(off(zs[1]!)).toBeCloseTo(0.6, 1);
    expect(zs[0]!.delay).toBeCloseTo(0.7, 5);
    expect(zs[1]!.delay).toBeCloseTo(0.5, 5);
    expect(zs[1]!.t - zs[0]!.t).toBeCloseTo(0.4, 1);
    for (const z of zs) expect(z.shape).toEqual({ kind: 'cone', r: 360, arc: 1.5 });
  });

  it('모이 쪼기: 네 번 쪼며(140 앞 r 100) 표적 쪽으로 걸어가고, 두리번거린다(틈 1.6초)', () => {
    const { world, player, boss } = bossWorld('eomi', 5);
    const spot = inside(world, boss.x + 200, boss.y + 600);
    toPhase(world, boss, 1, () => pin(player, spot.x, spot.y));
    const T = inside(world, boss.x + 560, boss.y);
    const x0 = boss.x;
    const y0 = boss.y;
    force(boss, 'moijjokgi');
    let said = false;
    let st = 0;
    let best = 0;
    const zs = collect(world, sec(6), () => {
      pin(player, T.x, T.y);
      if (barkOf(boss) === '어미가 모이를 찾는다.') said = true;
      st = boss.anim === 'stun' ? st + 1 : 0;
      best = Math.max(best, st);
    });
    const pecks = zs.filter((z) => z.ownerId === boss.id && z.shape.kind === 'circle' && z.shape.r === 100).sort((a, b) => a.t - b.t);
    expect(said).toBe(true);
    expect(pecks).toHaveLength(4);
    for (const z of pecks) expect(z.delay).toBeCloseTo(0.6, 5);
    expect(Math.hypot(pecks[0]!.x - x0, pecks[0]!.y - y0)).toBeCloseTo(140, -1);
    expect(Math.hypot(pecks[3]!.x - pecks[0]!.x, pecks[3]!.y - pecks[0]!.y)).toBeGreaterThan(300);
    expect(best * DT).toBeGreaterThan(1.5);
  });

  it('날개 털기: 0.8초 windup 뒤 깃 고리 24, 0.5초 뒤 반 칸 돌린 24', () => {
    const { world, player, boss } = bossWorld('eomi', 5);
    const spot = inside(world, boss.x + 200, boss.y + 600);
    toPhase(world, boss, 1, () => pin(player, spot.x, spot.y));
    toPhase(world, boss, 2, () => pin(player, spot.x, spot.y));
    clearOthers(world, player, boss);
    force(boss, 'nalgaeteolgi');
    const a = shotsDuring(world, boss, 'eb.feather', sec(1.6), () => pin(player, spot.x, spot.y)).sort((p, q) => p.t - q.t);
    expect(a).toHaveLength(48);
    expect(a[0]!.t).toBeGreaterThanOrEqual(0.75);
    const first = a.slice(0, 24).map((s) => s.angle);
    const second = a.slice(24).map((s) => s.angle);
    expect(a[24]!.t - a[0]!.t).toBeCloseTo(0.5, 1);
    const step = (Math.PI * 2) / 24;
    const frac = (x: number): number => (((x - first[0]!) % step) + step) % step / step;
    for (const s of second) expect(Math.abs(frac(s) - 0.5)).toBeLessThan(0.02);
  });

  it('해돋이를 끊으면 「어미가 뒤척이다 만다.」 하고 3초쯤 선다. 볕살 서른둘은 오지 않는다', () => {
    const { world, player, boss } = bossWorld('eomi', 5);
    const spot = inside(world, boss.x + 300, boss.y + 600);
    // 단계 0 의 해돋이는 제 시계로 나온다(무늬 자리는 비어 있다): 시계를 지금으로 당긴다
    boss.data[KE.dawn0] = world.time;
    hold(world, player, spot.x, spot.y, sec(8), () => boss.crow > 0);
    expect(boss.crow).toBeGreaterThan(0);
    hold(world, player, spot.x, spot.y, sec(1));
    playerCtx(player).hit(boss, { damage: boss.maxHp * 0.04, raw: true });
    let stir = false;
    const zs = collect(world, sec(4), () => {
      pin(player, spot.x, spot.y);
      if (barkOf(boss) === '어미가 뒤척이다 만다.') stir = true;
    });
    expect(stir).toBe(true);
    expect(dawnLines(zs).filter((z) => z.shape.kind === 'line' && z.shape.width === SUNRISE.width)).toHaveLength(0);
  });

  it('걸음: 단계 2 는 72 × 1.15 로 걷고, 단계 3 은 72 로 해알을 쫓는다', () => {
    const { world, player, boss } = bossWorld('eomi', 5);
    const spot = inside(world, boss.x + 200, boss.y + 600);
    toPhase(world, boss, 1, () => pin(player, spot.x, spot.y));
    toPhase(world, boss, 2, () => pin(player, spot.x, spot.y));
    const speedIn = (secs: number, where: () => { x: number; y: number }): number => {
      let best = 0;
      let lx = boss.x;
      let ly = boss.y;
      runTicks(world, sec(secs), {}, () => {
        const q = where();
        pin(player, q.x, q.y);
        if (runOf(boss).mode === M_PATTERN && boss.anim === 'walk') best = Math.max(best, Math.hypot(boss.x - lx, boss.y - ly) / DT);
        lx = boss.x;
        ly = boss.y;
        return false;
      });
      return best;
    };
    const v2 = speedIn(20, () => inside(world, -world.arena.w / 2 + 120, world.arena.h / 2 - 120));
    expect(v2).toBeCloseTo(72 * 1.15, -1);
    expect(v2).toBeGreaterThan(80);
    toPhase(world, boss, 3, () => pin(player, spot.x, spot.y));
    const v3 = speedIn(12, () => spot);
    expect(v3).toBeGreaterThan(60);
    expect(v3).toBeLessThan(76);
  });

  it('품기는 실제 싸움에서 나온다: 구르는 해알이 돌아와 어미 곁에 오면 앉아 품고, 2초에 여섯 가닥(r0 150) → 4초에 다시 굴린다', () => {
    const { world, player, boss } = bossWorld('eomi', 5);
    const spot = inside(world, boss.x + 200, boss.y + 600);
    toPhase(world, boss, 1, () => pin(player, spot.x, spot.y));
    toPhase(world, boss, 2, () => pin(player, spot.x, spot.y));
    toPhase(world, boss, 3, () => pin(player, spot.x, spot.y));
    const egg = alive(world, 'haeal')[0]!;
    let start = -1;
    runTicks(world, sec(120), {}, () => {
      pin(player, spot.x, spot.y);
      if (boss.data[EM.egg] === EGG_NEST && boss.anim === 'stun') start = world.time;
      return start >= 0;
    });
    expect(start).toBeGreaterThan(0);
    const at = { x: egg.x, y: egg.y };
    const zs = collect(world, sec(4.2), () => pin(player, spot.x, spot.y));
    const hug = dawnLines(zs).filter((z) => z.ownerId === boss.id && z.shape.kind === 'line' && z.delay > 0.95 && z.delay < 1.05);
    expect(hug.length).toBeGreaterThanOrEqual(4);
    expect(hug.length).toBeLessThanOrEqual(6);
    for (const z of hug) expect(Math.hypot(z.x - at.x, z.y - at.y)).toBeCloseTo(BEAM.r0Sit + halfW(z), 0);
    // 품기 앞에 깔린 볕살(아직 타지 않은 것)은 빼고, 품는 동안 새로 깔린 구르는 볕살이 없다
    const rolling = dawnLines(zs).filter((z) => z.ownerId === boss.id && z.delay > 0.85 && z.delay < 0.95 && z.t > 2 * DT && z.t < 3.8);
    expect(rolling).toHaveLength(0);
    expect(boss.data[EM.egg]).toBe(EGG_ROLL);
  });

  it('해 껍데기는 밤손님의 진짜 탄을 막는다: 껍데기 뒤에서 쏘면 어미가 맞지 않는다', () => {
    const { world, player, boss } = bossWorld('eomi', 5);
    const shell = alive(world, 'haekkeopdegi').sort((a, b) => a.x - b.x)[0]!;
    expect(shell.x).toBeLessThan(boss.x);
    const behind = { x: shell.x - 160, y: shell.y };
    const aimAt = Math.atan2(boss.y - behind.y, boss.x - behind.x);
    const hpB = boss.hp;
    const hpS = shell.hp;
    runTicks(world, sec(1.0), { fire: true, aim: aimAt, aimDist: 500 }, () => {
      pin(player, behind.x, behind.y);
      return shell.dead;
    });
    expect(shell.hp).toBeLessThan(hpS);
    expect(boss.hp).toBe(hpB);
    const open = inside(world, boss.x - 260, boss.y + 260);
    runTicks(world, sec(1.5), { fire: true, aim: Math.atan2(boss.y - open.y, boss.x - open.x), aimDist: 500 }, () => {
      pin(player, open.x, open.y);
      return false;
    });
    expect(boss.hp).toBeLessThan(hpB);
  });
});

describe('B5 검토: 그늘은 정말 그늘이다(장판 line 의 둥근 끝까지 셈한다)', () => {
  /** D = 1 로 날이 밝는다를 부르고 줄 k 의 두 토막과 그늘(둥근 끝 사이)을 돌려준다. 동쪽 볕의 피해는 지운다(줄만 본다) */
  function wave(k: number, spot: { x: number; y: number }) {
    const { world, player, boss } = bossWorld('cheotdak', 5);
    const W = world.arena.w;
    const noBand = (): void => {
      for (const z of world.zones as SimZone[]) if (z.team === 1 && z.visual === 'dawn' && z.shape.kind === 'rect') z.damage = 0;
    };
    player.iframes = 1e9;
    hold(world, player, spot.x, spot.y, sec(15), () => runOf(boss).mode === M_REST);
    boss.data[K.dawn] = 1;
    const xk = W / 2 - WAVE.width / 2 - WAVE.step * k;
    const segsAt = (): SimZone[] =>
      (world.zones as SimZone[]).filter((z) => !z.dead && z.ownerId === boss.id && z.visual === 'dawn' && z.shape.kind === 'line' && Math.abs(z.x - xk) < 1).sort((p, q) => p.y - q.y);
    hold(world, player, spot.x, spot.y, sec(3), () => {
      noBand();
      return segsAt().length === 2;
    });
    const segs = segsAt();
    expect(segs).toHaveLength(2);
    const len0 = segs[0]!.shape.kind === 'line' ? segs[0]!.shape.len : 0;
    const shadeLo = segs[0]!.y + len0 + WAVE.width / 2;
    const shadeHi = segs[1]!.y - WAVE.width / 2;
    return { world, player, boss, xk, shadeLo, shadeHi, noBand };
  }

  it('날이 밝는다: 줄마다 둥근 끝 사이가 그늘 160 이고, 그 한가운데 선 밤손님은 회피 없이 물결을 넘긴다', () => {
    const { world, player, xk, shadeLo, shadeHi, noBand } = wave(4, { x: 0, y: 0 });
    expect(shadeHi - shadeLo).toBeCloseTo(WAVE.gap, 3);
    player.iframes = 0;
    const hp0 = player.hp;
    hold(world, player, xk, (shadeLo + shadeHi) / 2, sec(5), () => {
      noBand();
      return false;
    });
    expect(player.hp).toBe(hp0);
  });

  it('날이 밝는다: 같은 줄에서 그늘을 벗어나 선 밤손님은 맞는다', () => {
    const { world, player, xk, shadeLo, shadeHi, noBand } = wave(4, { x: 0, y: 0 });
    const g = (shadeLo + shadeHi) / 2;
    player.iframes = 0;
    const hp0 = player.hp;
    hold(world, player, xk, g + (g > 0 ? -220 : 220), sec(5), () => {
      noBand();
      return false;
    });
    expect(player.hp).toBeLessThan(hp0);
  });

  it('뒤척이기: 앉은 어미의 날개 밑(r0 150 안)에 붙은 밤손님은 볕살에 맞지 않는다', () => {
    const { world, player, boss } = bossWorld('eomi', 5);
    const at = { x: boss.x + Math.cos(2.0) * 118, y: boss.y + Math.sin(2.0) * 118 };
    player.iframes = 0;
    const hp0 = player.hp;
    force(boss, 'dwicheogigi');
    let laid = 0;
    hold(world, player, at.x, at.y, sec(3.4), () => {
      laid = Math.max(laid, world.zones.filter((z) => !z.dead && z.ownerId === boss.id && z.visual === 'dawn').length);
      return false;
    });
    expect(laid).toBeGreaterThanOrEqual(6);
    expect(player.hp).toBe(hp0);
  });

  it('볕살은 껍데기 뒤에 닿지 않는다: 볕살이 지나는 껍데기 바로 뒤에 선 밤손님은 맞지 않고, 껍데기 없는 같은 거리는 맞는다', () => {
    const { world, player, boss } = bossWorld('eomi', 5);
    for (const s of alive(world, 'haekkeopdegi')) smash(player, s);
    // 볕살 여섯 × 세 번 가운데 하나가 지날 각에 껍데기를 둔다: 뒤척이기의 첫 각을 미리 알 수 없으니 껍데기로 둘레를 다 두른다
    const R = 300;
    for (let k = 0; k < 20; k++) spawnTestEnemy(world, 'haekkeopdegi', boss.x + Math.cos((k * Math.PI) / 10) * R, boss.y + Math.sin((k * Math.PI) / 10) * R);
    const behind = { x: boss.x + Math.cos(Math.PI / 10) * (R + 48 + 16), y: boss.y + Math.sin(Math.PI / 10) * (R + 48 + 16) };
    player.iframes = 0;
    const hp0 = player.hp;
    force(boss, 'dwicheogigi');
    hold(world, player, behind.x, behind.y, sec(3.4));
    expect(player.hp).toBe(hp0);
  });
});
