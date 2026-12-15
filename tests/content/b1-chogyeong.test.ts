/**
 * 묶음 B1 — 초경 우두머리 둘 (docs/plan/bosses.md 2 · 3장): 새벽잡이(본보기를 다시 씀) · 알할멈, 곁닭 품은알 · 맏이알 · 왕란,
 * 탄 eb.roll · eb.layegg.
 * 우두머리마다 무늬 하나하나를 끼워 돌려, 전조가 먼저 서는지와 설계서가 적은 틈 · 단계 신호가 실제로 나오는지 본다.
 * 무늬를 고르는 것은 엔진의 몫이라, 시험은 무늬를 골라 끼우고(force) 다른 무늬는 재사용을 걸어 둔다.
 */
import { describe, expect, it } from 'vitest';
import '@/content';
import { allProblems, checkContent, registeredContent } from '@/content/_lib/gate';
import type { ContentSet } from '@/content/_lib/gate';
import { P } from '@/render/palette';
import { Bosses } from '@/sim/registry';
import type { SimEnemy, SimZone } from '@/sim/internal';
import {
  countFx,
  giveSkill,
  makeTestWorld,
  playerCtx,
  removeSkill,
  runTicks,
  spawnTestEnemy,
  spawnTestFlock,
  upgradeSkill,
  upgradeWeapon,
} from '@/sim/testkit';
import type { InputFrame } from '@/input/types';
import type { BossCtx, BossDef, Enemy, Player, Projectile, Zone } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';
import { botInputs } from '../../tools/bot/bot';
import { BOSS_LOOKS } from '../../tools/gallery/sections/boss-art-a';
import { gateEnv } from './_gate';
import { FAN } from '@/content/bosses/saebyeokjabi';

const BOSS_IDS = ['saebyeokjabi', 'alhalmeom'];
const ENEMY_IDS = ['pumeunal', 'majial', 'wangnan'];
const PROJ_IDS = ['eb.roll', 'eb.layegg'];
const SOURCES = import.meta.glob(
  [
    '/src/content/bosses/saebyeokjabi.ts',
    '/src/content/bosses/alhalmeom.ts',
    '/src/content/enemies/pumeunal.ts',
    '/src/content/enemies/majial.ts',
    '/src/content/enemies/wangnan.ts',
    '/src/content/enemies/_egg.ts',
    '/src/content/projectiles/eb-roll.ts',
    '/src/content/projectiles/eb-layegg.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

// ── 시험 손잡이 ─────────────────────────────────────────────────────────────

const M_REST = 2;
const M_PATTERN = 3;

/** 엔진의 우두머리 진행(src/sim/boss.ts 의 BossRun) 가운데 시험이 만지는 칸 */
interface Run {
  def: BossDef;
  ctx: BossCtx;
  mode: number;
  script: Generator<number, unknown, void> | null;
  scriptWait: number;
  scriptT: number;
  current: number;
  cds: number[];
  crowsDone: number;
}

const runOf = (boss: Enemy): Run => (boss as SimEnemy).bossRun as unknown as Run;
const sec = (s: number): number => Math.round(s / DT);
const alive = (world: World, id: string): Enemy[] => world.enemies.filter((e) => !e.dead && e.defId === id);
const shots = (world: World, id: string): Projectile[] => world.projectiles.filter((p) => !p.dead && p.defId === id);
const tele = (world: World, kind: string): Zone[] => world.zones.filter((z) => !z.dead && z.team === 1 && z.visual === 'telegraph' && z.shape.kind === kind);

/** 우두머리 싸움 한 판. 밤손님은 맞지 않고 재주도 없다. 등장 연출이 끝나 쉬는 때까지 돌린다 */
function bossWorld(bossId: string, seed = 7): { world: World; player: Player; boss: Enemy } {
  const { world, player } = makeTestWorld({ seed, spec: { objective: 'boss', kind: 'boss', bossId } });
  for (const s of [...player.skills]) removeSkill(player, s.defId);
  player.iframes = 1e9;
  const boss = world.getEnemy(world.combat.bossId)!;
  expect(boss.defId).toBe(bossId);
  runTicks(world, sec(8), {}, () => !boss.boss!.invuln && runOf(boss).mode === M_REST);
  expect(boss.boss!.invuln).toBe(false);
  return { world, player, boss };
}

/** 그 단계의 무늬 하나를 지금 돌린다. 다른 무늬는 재사용을 걸어 둔다(끝나면 쫓아다니기만 한다) */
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

/** 우두머리를 그 자리에 세워 둔다(무늬를 고르지 않는다). 알 시계를 따로 볼 때 */
function park(boss: Enemy): void {
  const r = runOf(boss);
  r.current = -1;
  r.script = (function* () {
    for (;;) yield 0;
  })();
  r.scriptWait = 0;
  r.scriptT = -1e9;
  r.mode = M_PATTERN;
}

/** 단계 경계 바로 아래까지 깎고, 들어서는 연출(enter)이 끝날 때까지 돌린다. 지나간 몸짓을 돌려준다 */
function toPhase(world: World, player: Player, boss: Enemy, phase: number): string[] {
  const until = runOf(boss).def.phases[phase - 1]!.until;
  playerCtx(player).hit(boss, { damage: boss.hp - boss.maxHp * until + 5, raw: true });
  const anims: string[] = [];
  runTicks(world, sec(6), {}, () => {
    if (anims[anims.length - 1] !== boss.anim) anims.push(boss.anim);
    return boss.boss!.phase === phase && runOf(boss).mode === M_REST;
  });
  expect(boss.boss!.phase).toBe(phase);
  expect(runOf(boss).mode).toBe(M_REST);
  return anims;
}

/** 몸짓이 이어진 토막들: [몸짓, 틱 수] */
function segments(log: string[]): Array<[string, number]> {
  const out: Array<[string, number]> = [];
  for (const a of log) {
    const last = out[out.length - 1];
    if (last !== undefined && last[0] === a) last[1]++;
    else out.push([a, 1]);
  }
  return out;
}

/** n 틱 동안 우두머리의 몸짓과 그 틱에 난 연출 kind 의 수를 틱마다 적는다 */
function animLog(world: World, boss: Enemy, n: number, each?: () => void, kind = 'dust'): { anims: string[]; fx: number[] } {
  const anims: string[] = [];
  const fx: number[] = [];
  let before = countFx(world, kind);
  runTicks(world, n, {}, () => {
    anims.push(boss.anim);
    const now = countFx(world, kind);
    fx.push(now - before);
    before = now;
    each?.();
    return false;
  });
  return { anims, fx };
}

const barkOf = (boss: Enemy): string | null => boss.boss!.bark?.ko ?? null;

// ── 문지기 ─────────────────────────────────────────────────────────────────

describe('B1 초경 우두머리: 문지기', () => {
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

  it('모습은 갤러리의 BOSS_LOOKS 그대로이고, 덧그림과 띠가 걸린다', () => {
    for (const id of BOSS_IDS) {
      const def = Bosses.get(id);
      expect(def.look).toEqual(BOSS_LOOKS[id as keyof typeof BOSS_LOOKS]);
      expect(def.overlay).toBe(id);
    }
    expect(Bosses.get('saebyeokjabi').bar).toMatchObject({ seal: '새', edge: 'ember' });
    expect(Bosses.get('alhalmeom').bar).toMatchObject({ seal: '알', edge: 'feather' });
    expect(Bosses.get('alhalmeom').phases.map((p) => p.until)).toEqual([0.62, 0.3, 0]);
    expect(Bosses.get('saebyeokjabi').phases.map((p) => p.until)).toEqual([0.55, 0]);
  });
});

// ── 새벽잡이 ───────────────────────────────────────────────────────────────

describe('새벽잡이: 박히는 돌진', () => {
  it('땅 긁기: 0.9초 전조 동안 흙을 세 번 긁고 달린다. 벽에 박히면 2.2초 비틀거리며 한마디 한다', () => {
    const { world, player, boss } = bossWorld('saebyeokjabi');
    const hw = world.arena.w / 2;
    boss.x = hw - 420;
    boss.y = 0;
    player.x = hw - 160;
    player.y = 0;
    force(boss, 'ttanggeulgi');
    let line = false;
    let fence = false;
    let jamX = 0;
    const { anims, fx } = animLog(world, boss, sec(4.5), () => {
      for (const z of tele(world, 'line')) if (z.shape.kind === 'line' && z.shape.width === 88 && z.shape.len === 900) line = true;
      if (barkOf(boss) === '울타리가 왜 거기 있나.') fence = true;
      if (jamX === 0 && boss.anim === 'stun') jamX = boss.x;
    });
    expect(line).toBe(true);
    const seg = segments(anims);
    expect(seg[0]![0]).toBe('windup');
    expect(seg[0]![1] * DT).toBeCloseTo(0.9, 1);
    // 덧그림의 긁힌 줄과 같은 박자로 흙이 세 번 튄다(0 · 0.3 · 0.6초)
    const scratches = fx.slice(0, seg[0]![1]).reduce((a, b) => a + b, 0);
    expect(scratches).toBe(3);
    const stun = seg.find((s) => s[0] === 'stun');
    expect(stun, JSON.stringify(seg)).toBeDefined();
    expect(Math.abs(stun![1] * DT - 2.2)).toBeLessThan(0.05);
    expect(fence).toBe(true);
    // 박힌 자리는 벽 앞이다
    expect(jamX).toBeGreaterThan(hw - boss.radius - 120);
  });

  it('땅 긁기: 벽에 닿지 않으면 미끄러지고 말 뿐 틈이 없다', () => {
    const { world, player, boss } = bossWorld('saebyeokjabi');
    boss.x = -320;
    boss.y = 0;
    player.x = 0;
    player.y = 0;
    force(boss, 'ttanggeulgi');
    const x0 = boss.x;
    const { anims } = animLog(world, boss, sec(3));
    expect(anims).not.toContain('stun');
    expect(boss.x - x0).toBeGreaterThan(860);
  });

  it('깃 뿌리기: 0.5초 날개를 든 뒤 깃 다섯씩 두 부채', () => {
    const { world, player, boss } = bossWorld('saebyeokjabi');
    boss.x = 0;
    boss.y = -300;
    player.x = 0;
    player.y = 100;
    force(boss, 'gitppurigi');
    const ids = new Set<number>();
    let firstAt = -1;
    let tick = 0;
    runTicks(world, sec(2.2), {}, () => {
      tick++;
      for (const p of shots(world, 'eb.feather')) {
        if (firstAt < 0) firstAt = tick;
        ids.add(p.id);
      }
      return false;
    });
    expect(firstAt * DT).toBeGreaterThan(0.45);
    expect(ids.size).toBe(10);
  });

  it('날개치기: 앞쪽 부채꼴(190)을 0.6초 보이고 친다', () => {
    const { world, player, boss } = bossWorld('saebyeokjabi');
    boss.x = 0;
    boss.y = 0;
    player.x = 120;
    player.y = 0;
    force(boss, 'nalgaechigi');
    runTicks(world, 2);
    const cone = world.zones.find((z) => !z.dead && z.team === 1 && z.shape.kind === 'cone');
    expect(cone).toBeDefined();
    expect(cone!.visual).toBe('slam');
    expect(cone!.delay).toBeCloseTo(0.6, 5);
    expect(cone!.shape).toMatchObject({ kind: 'cone', r: 190 });
    expect(Math.abs(cone!.angle)).toBeLessThan(0.05);
  });

  it('암탉 부르기: 목을 빼고 불러 암탉 하나(대장)와 병아리 넷을 세운다. 울음 게이지는 차지 않는다', () => {
    const { world, player, boss } = bossWorld('saebyeokjabi');
    player.x = 0;
    player.y = 300;
    force(boss, 'amtakbureugi');
    let gauge = 0;
    const { anims } = animLog(world, boss, sec(1.3), () => {
      gauge = Math.max(gauge, boss.crow);
    });
    expect(anims.slice(0, sec(0.7))).toEqual(Array(sec(0.7)).fill('crow'));
    expect(gauge).toBe(0);
    expect(barkOf(boss)).toBe('게 아무도 없느냐.');
    const hens = alive(world, 'amtak');
    const chicks = alive(world, 'byeongari');
    expect(hens.length).toBe(1);
    expect(chicks.length).toBe(4);
    expect(hens[0]!.leader).toBe(true);
    for (const c of chicks) expect(c.flockId).toBe(hens[0]!.flockId);
  });
});

describe('새벽잡이: 단계 1', () => {
  it('볏을 털고(hurt) 땅을 한 번 긁은 뒤(windup), 첫 무늬는 첫울음이다', () => {
    const { world, player, boss } = bossWorld('saebyeokjabi');
    player.x = 0;
    player.y = 200;
    const phases = countFx(world, 'bossPhase');
    const enter = toPhase(world, player, boss, 1);
    expect(countFx(world, 'bossPhase')).toBe(phases + 1);
    expect(enter.indexOf('hurt')).toBeGreaterThanOrEqual(0);
    expect(enter.indexOf('windup')).toBeGreaterThan(enter.indexOf('hurt'));
    let crowed = false;
    let sun = false;
    runTicks(world, sec(3), {}, () => {
      if (boss.crow > 0 && boss.anim === 'crow') crowed = true;
      if (barkOf(boss) === '해는 내가 부른다.') sun = true;
      return crowed;
    });
    expect(crowed).toBe(true);
    expect(sun).toBe(true);
  });

  it('첫울음을 끊으면 모두 3초쯤 비틀거리고 목이 잠긴다', () => {
    const { world, player, boss } = bossWorld('saebyeokjabi');
    player.x = 0;
    player.y = 200;
    toPhase(world, player, boss, 1);
    runTicks(world, sec(3), {}, () => boss.crow > 0.2);
    expect(boss.crow).toBeGreaterThan(0.2);
    const cuts = countFx(world, 'crowCut');
    playerCtx(player).hit(boss, { damage: boss.maxHp * 0.05, raw: true });
    const { anims } = animLog(world, boss, sec(4));
    expect(countFx(world, 'crowCut')).toBe(cuts + 1);
    const seg = segments(anims);
    const stun = seg.find((s) => s[0] === 'stun')!;
    // 엔진의 1.4초 비틀거림 뒤 한 틱 idle 이 끼고 우리 1.6초가 잇는다
    const total = seg.filter((s) => s[0] === 'stun').reduce((a, s) => a + s[1], 0) * DT;
    expect(stun).toBeDefined();
    expect(Math.abs(total - 3.0)).toBeLessThan(0.1);
    expect(barkOf(boss)).toBe('목이 잠겼다.');
    expect(runOf(boss).crowsDone).toBe(0);
  });

  it('첫울음을 다 울면 암탉 무리가 하나 더 선다', () => {
    const { world, player, boss } = bossWorld('saebyeokjabi');
    player.x = 0;
    player.y = 200;
    toPhase(world, player, boss, 1);
    runTicks(world, sec(9), {}, () => barkOf(boss) === '날이 새려면 멀었다고? 두고 봐라.');
    expect(runOf(boss).crowsDone).toBe(1);
    expect(alive(world, 'amtak').length).toBe(1);
    expect(alive(world, 'byeongari').length).toBe(5);
    expect(barkOf(boss)).toBe('날이 새려면 멀었다고? 두고 봐라.');
  });

  it('삼세번: 돌진 셋, 전조가 0.8 · 0.6 · 0.5초로 짧아진다', () => {
    const { world, player, boss } = bossWorld('saebyeokjabi');
    player.x = 0;
    player.y = 200;
    toPhase(world, player, boss, 1);
    boss.data.kit_first = 1; // 단계 1 첫 무늬(첫울음)는 지난 것으로
    boss.x = -330;
    boss.y = 0;
    player.x = 0;
    player.y = 0;
    force(boss, 'samsebeon');
    const { anims } = animLog(world, boss, sec(6));
    const winds = segments(anims)
      .filter((s) => s[0] === 'windup')
      .map((s) => Math.round(s[1] * DT * 10) / 10);
    expect(winds.slice(0, 3)).toEqual([0.8, 0.6, 0.5]);
  });

  it('발톱 찍기: 표적 자리에 원(120)을 보이고 내려찍은 뒤 모이 여덟 알을 뿌린다', () => {
    const { world, player, boss } = bossWorld('saebyeokjabi');
    toPhase(world, player, boss, 1);
    boss.data.kit_first = 1;
    boss.x = -200;
    boss.y = -200;
    player.x = 200;
    player.y = 100;
    force(boss, 'baltopjjikgi');
    runTicks(world, 2);
    const ring = tele(world, 'circle').find((z) => z.shape.kind === 'circle' && z.shape.r === 120);
    expect(ring).toBeDefined();
    expect(Math.hypot(ring!.x - 200, ring!.y - 100)).toBeLessThan(5);
    const ids = new Set<number>();
    runTicks(world, sec(1.2), {}, () => {
      for (const p of shots(world, 'eb.pellet')) ids.add(p.id);
      return false;
    });
    expect(ids.size).toBe(8);
    expect(Math.hypot(boss.x - 200, boss.y - 100)).toBeLessThan(10);
  });
});

// ── 알할멈 ─────────────────────────────────────────────────────────────────

describe('알할멈: 한 배', () => {
  it('알 낳기: 둥지 자리를 0.8초 보이고, 맏이알을 대장으로 품은알 다섯이 둘러선다. 옮겨 앉아 2.4초 숨을 고른다', () => {
    const { world, player, boss } = bossWorld('alhalmeom');
    boss.x = 0;
    boss.y = 0;
    player.x = 400;
    player.y = 0;
    force(boss, 'alnatgi');
    runTicks(world, 2);
    const nest = tele(world, 'circle').find((z) => z.shape.kind === 'circle' && z.shape.r === 80);
    expect(nest).toBeDefined();
    expect(nest!.color).toBe(P.henCream);
    expect(alive(world, 'majial').length).toBe(0);
    let ouch = false;
    const { anims } = animLog(world, boss, sec(4.6), () => {
      if (barkOf(boss) === '아이고 허리야.') ouch = true;
    });
    const head = alive(world, 'majial');
    const eggs = alive(world, 'pumeunal');
    expect(head.length).toBe(1);
    expect(eggs.length).toBe(5);
    expect(head[0]!.leader).toBe(true);
    for (const e of eggs) {
      expect(e.flockId).toBe(head[0]!.flockId);
      expect(e.leader).toBe(false);
      expect(Math.hypot(e.x - head[0]!.x, e.y - head[0]!.y)).toBeGreaterThan(40);
    }
    // 표적 쪽으로 옮겨 앉아 맏이알을 몸으로 가린다
    expect(boss.x - head[0]!.x).toBeGreaterThan(70);
    const stun = segments(anims).find((s) => s[0] === 'stun');
    expect(stun).toBeDefined();
    expect(Math.abs(stun![1] * DT - 2.4)).toBeLessThan(0.05);
    expect(ouch).toBe(true);
  });

  it('알 시계: 맏이알은 6.5초 동안 가만히 있다가 마지막 1.5초만 떨고 암탉으로 깬다. 품은알은 9초에 병아리로 깨고 암탉이 그 배를 거느린다', () => {
    const { world, boss } = bossWorld('alhalmeom');
    park(boss);
    boss.x = 0;
    boss.y = -350;
    const flock = spawnTestFlock(world, [{ enemy: 'majial', count: 1 }, { enemy: 'pumeunal', count: 5 }], 260, 200);
    const head = flock[0]!;
    // 놓이자마자 시계(전조 원 40, 5 + 1.5초)가 선다
    runTicks(world, 8);
    const clock = world.zones.find((z) => !z.dead && z.ownerId === head.id && z.visual === 'telegraph');
    expect(clock).toBeDefined();
    expect(clock!.shape).toMatchObject({ kind: 'circle', r: 40 });
    expect(clock!.delay).toBeCloseTo(6.5, 5);
    let shook = -1;
    let tick = 8;
    let hatchedAt = -1;
    runTicks(world, sec(7), {}, () => {
      tick++;
      if (shook < 0 && head.anim === 'windup') shook = tick;
      if (hatchedAt < 0 && head.dead) hatchedAt = tick;
      return hatchedAt > 0;
    });
    expect(hatchedAt * DT).toBeGreaterThan(6.45);
    expect(hatchedAt * DT).toBeLessThan(6.65);
    expect(shook * DT).toBeGreaterThan(4.9);
    const hen = alive(world, 'amtak');
    expect(hen.length).toBe(1);
    expect(hen[0]!.flockId).toBe(head.flockId);
    runTicks(world, sec(2));
    expect(hen[0]!.leader).toBe(true);
    expect(alive(world, 'pumeunal').length).toBe(5);
    runTicks(world, sec(1));
    expect(alive(world, 'pumeunal').length).toBe(0);
    const chicks = alive(world, 'byeongari');
    expect(chicks.length).toBe(5);
    for (const c of chicks) expect(c.flockId).toBe(head.flockId);
  });

  it('맏이알을 먼저 깨면 그 배가 곯는다: 품은알은 시간이 차도 아무것도 낳지 않고, 할멈이 다음 무늬 앞에서 한마디 한다', () => {
    const { world, player, boss } = bossWorld('alhalmeom');
    park(boss);
    boss.x = 0;
    boss.y = -350;
    player.x = 0;
    player.y = 300;
    const flock = spawnTestFlock(world, [{ enemy: 'majial', count: 1 }, { enemy: 'pumeunal', count: 5 }], 260, 200);
    runTicks(world, sec(1));
    const shells = countFx(world, 'shell');
    playerCtx(player).hit(flock[0]!, { damage: 999, raw: true });
    runTicks(world, sec(0.4));
    expect(flock[0]!.dead).toBe(true);
    expect(countFx(world, 'shell')).toBe(shells + 1);
    expect(alive(world, 'amtak').length).toBe(0);
    for (const e of flock.slice(1)) expect(e.data.egg_rot).toBe(1);
    expect(boss.data.eldest).toBeGreaterThan(0);
    runTicks(world, sec(9));
    expect(alive(world, 'pumeunal').length).toBe(0);
    expect(alive(world, 'byeongari').length).toBe(0);
    force(boss, 'eongdeongbanga');
    runTicks(world, 2);
    expect(barkOf(boss)).toBe('맏이부터 깨는 놈이 어디 있나.');
    // 한 번 깬 것에는 한 번만 한다
    runTicks(world, sec(3));
    force(boss, 'eongdeongbanga');
    runTicks(world, 2);
    expect(barkOf(boss)).not.toBe('맏이부터 깨는 놈이 어디 있나.');
  });

  it('왕란: 12초 뒤 씨암탉으로 깬다', () => {
    const { world, boss } = bossWorld('alhalmeom');
    park(boss);
    boss.x = 0;
    boss.y = -350;
    const egg = spawnTestEnemy(world, 'wangnan', 250, 150);
    runTicks(world, sec(11.8));
    expect(egg.dead).toBe(false);
    expect(alive(world, 'ssiamtak').length).toBe(0);
    runTicks(world, sec(0.4));
    expect(egg.dead).toBe(true);
    expect(alive(world, 'ssiamtak').length).toBe(1);
  });

  it('우두머리가 쓰러지면 남은 알은 아무것도 낳지 못한다', () => {
    const { world, player, boss } = bossWorld('alhalmeom');
    park(boss);
    spawnTestFlock(world, [{ enemy: 'majial', count: 1 }, { enemy: 'pumeunal', count: 4 }], 260, 200);
    spawnTestEnemy(world, 'wangnan', -250, 150);
    for (let k = 0; k < 6 && !boss.dead; k++) {
      playerCtx(player).hit(boss, { damage: boss.maxHp, raw: true });
      runTicks(world, sec(3), {}, () => boss.dead);
    }
    runTicks(world, sec(9), {}, () => boss.dead);
    expect(boss.dead).toBe(true);
    runTicks(world, 2);
    for (const id of [...ENEMY_IDS, 'amtak', 'byeongari', 'ssiamtak']) expect(alive(world, id).length, id).toBe(0);
  });
});

describe('알할멈: 무늬', () => {
  it('알 던지기: 0.5초 뒤 0.35초 간격으로 셋, 떨어질 자리마다 원(46)이 먼저 선다', () => {
    const { world, player, boss } = bossWorld('alhalmeom');
    boss.x = 0;
    boss.y = -300;
    player.x = 0;
    player.y = 200;
    force(boss, 'aldeonjigi');
    const ids = new Set<number>();
    const marks = new Set<number>();
    runTicks(world, sec(2), {}, () => {
      for (const p of shots(world, 'eb.egg')) ids.add(p.id);
      for (const z of tele(world, 'circle')) if (z.shape.kind === 'circle' && z.shape.r === 46) marks.add(z.id);
      return false;
    });
    expect(ids.size).toBe(3);
    expect(marks.size).toBe(3);
  });

  it('엉덩방아: 원(150)을 보이고 뛰어 앉은 뒤 0.8초 주저앉아 있다', () => {
    const { world, player, boss } = bossWorld('alhalmeom');
    boss.x = 0;
    boss.y = 0;
    player.x = 200;
    player.y = 0;
    force(boss, 'eongdeongbanga');
    runTicks(world, 2);
    const ring = tele(world, 'circle').find((z) => z.shape.kind === 'circle' && z.shape.r === 150);
    expect(ring).toBeDefined();
    runTicks(world, sec(0.8));
    expect(Math.hypot(boss.x - 200, boss.y)).toBeLessThan(10);
    const x = boss.x;
    runTicks(world, sec(0.6));
    expect(boss.x).toBeCloseTo(x, 0);
  });

  it('단계 1: 머릿수건을 고쳐 매고(hurt, 한마디), 굴리기가 둘로 는다. 굴린 알은 벽이나 끝에서 껍데기를 흩는다', () => {
    const { world, player, boss } = bossWorld('alhalmeom');
    const enter = toPhase(world, player, boss, 1);
    expect(enter).toContain('hurt');
    expect(barkOf(boss)).toBe('한 배 더 낳아야겠다.');
    boss.x = -400;
    boss.y = 0;
    player.x = 200;
    player.y = 0;
    force(boss, 'gulligi');
    runTicks(world, 2);
    const lines = tele(world, 'line').filter((z) => z.shape.kind === 'line' && z.shape.width === 72 && z.shape.len === 1000);
    expect(lines.length).toBe(2);
    expect(lines.map((z) => Math.round(z.angle * 100) / 100).sort()).toEqual([-0.22, 0.22]);
    runTicks(world, sec(0.9));
    const rolls = shots(world, 'eb.roll');
    expect(rolls.length).toBe(2);
    for (const r of rolls) expect(r.damage).toBeGreaterThan(0);
    const shells = countFx(world, 'shell');
    runTicks(world, sec(4.5), {}, () => shots(world, 'eb.roll').length === 0);
    expect(shots(world, 'eb.roll').length).toBe(0);
    expect(countFx(world, 'shell')).toBe(shells + 2);
  });

  it('알비: 여섯 자리에 0.15초 간격. 넷은 터지는 알, 둘은 낳는 알(떨어져 품은알이 된다). 다 전조 1.1초 뒤에 떨어진다', () => {
    const { world, player, boss } = bossWorld('alhalmeom');
    toPhase(world, player, boss, 1);
    boss.x = -300;
    boss.y = -100;
    player.x = 150;
    player.y = 100;
    force(boss, 'albi');
    const born = new Map<number, { tick: number; x: number; y: number; lay: boolean }>();
    const seen = new Map<number, { x: number; y: number; def: string }>();
    const landed: Array<{ tick: number; x: number; y: number; def: string }> = [];
    let tick = 0;
    runTicks(world, sec(3), {}, () => {
      tick++;
      for (const z of world.zones) {
        if (z.dead || z.visual !== 'telegraph' || z.shape.kind !== 'circle' || born.has(z.id)) continue;
        // 낳는 알은 던지는 쪽이 알빛으로, 터지는 알은 엔진이 탄에 묶어(lobTell) 깐다
        if (z.color === P.henCream || (z as SimZone).lobTell) born.set(z.id, { tick, x: z.x, y: z.y, lay: z.color === P.henCream });
      }
      const live = new Set<number>();
      for (const p of world.projectiles) {
        if (p.dead || (p.defId !== 'eb.egg' && p.defId !== 'eb.layegg')) continue;
        live.add(p.id);
        seen.set(p.id, { x: p.x, y: p.y, def: p.defId });
      }
      for (const [id, s] of seen) {
        if (live.has(id)) continue;
        landed.push({ tick, ...s });
        seen.delete(id);
      }
      return false;
    });
    const spots = [...born.values()];
    expect(spots.length).toBe(6);
    expect(spots.filter((s) => s.lay).length).toBe(2);
    for (const s of spots) expect(Math.hypot(s.x - 150, s.y - 100)).toBeLessThan(262);
    expect(landed.filter((l) => l.def === 'eb.layegg').length).toBe(2);
    expect(landed.filter((l) => l.def === 'eb.egg').length).toBe(4);
    for (const l of landed) {
      const s = spots.find((q) => Math.hypot(q.x - l.x, q.y - l.y) < 14);
      expect(s, `${l.def} ${l.x},${l.y}`).toBeDefined();
      expect(s!.lay).toBe(l.def === 'eb.layegg');
      expect(Math.abs((l.tick - s!.tick) * DT - 1.1)).toBeLessThan(0.05);
    }
    const eggs = alive(world, 'pumeunal');
    expect(eggs.length).toBe(2);
    for (const e of eggs) expect(e.flockId).toBe(-1);
  });

  it('단계 2: 품을 뒤진 뒤 첫 무늬로 왕란을 낳고, 한동안 왕란과 표적 사이에 선다', () => {
    const { world, player, boss } = bossWorld('alhalmeom');
    player.x = 0;
    player.y = 300;
    toPhase(world, player, boss, 1);
    const enter = toPhase(world, player, boss, 2);
    expect(enter).toContain('windup');
    let said = false;
    runTicks(world, sec(6), {}, () => {
      if (barkOf(boss) === '이건 아껴 둔 거다.') said = true;
      return alive(world, 'wangnan').length > 0;
    });
    const egg = alive(world, 'wangnan');
    expect(egg.length).toBe(1);
    runTicks(world, 1);
    expect(said || barkOf(boss) === '이건 아껴 둔 거다.').toBe(true);
    runTicks(world, sec(2));
    const toEgg = Math.hypot(player.x - egg[0]!.x, player.y - egg[0]!.y);
    const toBoss = Math.hypot(player.x - boss.x, player.y - boss.y);
    expect(toBoss).toBeLessThan(toEgg);
  });
});

describe('B1 탄', () => {
  it('eb.layegg: 떨어진 자리에 품은알이 선다. 우두머리가 쓰러지는 중이면 껍데기만 흩는다', () => {
    const { world, boss } = bossWorld('alhalmeom');
    park(boss);
    const ctx = runOf(boss).ctx;
    ctx.shoot(boss, { proj: 'eb.layegg', angle: 0, speed: 0, damage: 0, tx: boss.x + 200, ty: boss.y + 150 });
    runTicks(world, sec(1.3));
    const eggs = alive(world, 'pumeunal');
    expect(eggs.length).toBe(1);
    expect(Math.hypot(eggs[0]!.x - (boss.x + 200), eggs[0]!.y - (boss.y + 150))).toBeLessThan(12);
    const shells = countFx(world, 'shell');
    ctx.shoot(boss, { proj: 'eb.layegg', angle: 0, speed: 0, damage: 0, tx: boss.x - 200, ty: boss.y + 150 });
    boss.hp = 0;
    runTicks(world, sec(1.3));
    expect(alive(world, 'pumeunal').length).toBe(1);
    expect(countFx(world, 'shell')).toBeGreaterThan(shells);
  });

  it('eb.roll: 곧게 굴러가 밤손님을 맞히고, 끝나면 껍데기를 흩는다', () => {
    const { world, player, boss } = bossWorld('alhalmeom');
    park(boss);
    player.iframes = 0;
    boss.x = -400;
    boss.y = 0;
    player.x = 0;
    player.y = 0;
    const ctx = runOf(boss).ctx;
    const hp = player.hp;
    ctx.shoot(boss, { proj: 'eb.roll', angle: 0, speed: 240, damage: 14, life: 4.2 });
    runTicks(world, sec(2), {}, () => player.hp < hp);
    expect(player.hp).toBeLessThan(hp);
    player.iframes = 1e9;
    const shells = countFx(world, 'shell');
    ctx.shoot(boss, { proj: 'eb.roll', angle: Math.PI, speed: 240, damage: 14, life: 4.2 });
    runTicks(world, sec(4.5), {}, () => shots(world, 'eb.roll').length === 0);
    expect(countFx(world, 'shell')).toBe(shells + 1);
  });
});

// ── 검토에서 더한 것: 빠졌던 무늬 · 조건 · 다른 콘텐츠와 함께 ───────────────────────

/** hp 가 줄었는지만 보는 밤손님(재주 없음, 피격 무적 없음) */
function exposed(player: Player): void {
  player.iframes = 0;
  player.maxHp = 1e6;
  player.hp = 1e6;
}

describe('새벽잡이: 검토', () => {
  it('땅 긁기: 박히지 않은 돌진은 끝난 뒤에도 0.5초 미끄러지며 흙을 튀긴다', () => {
    const { world, player, boss } = bossWorld('saebyeokjabi');
    boss.x = -320;
    boss.y = 0;
    player.x = 0;
    player.y = 0;
    force(boss, 'ttanggeulgi');
    runTicks(world, sec(3), {}, () => boss.anim !== 'windup' && boss.anim !== 'attack' && boss.anim !== 'walk');
    const x0 = boss.x;
    const dust = countFx(world, 'dust');
    runTicks(world, sec(0.5));
    expect(boss.x - x0).toBeGreaterThan(30);
    expect(countFx(world, 'dust')).toBeGreaterThan(dust - 1);
    expect(boss.anim).not.toBe('stun');
  });

  it('날개치기: 앞에 붙은 밤손님만 맞는다. 등 뒤는 빈다', () => {
    for (const [px, hurt] of [
      [120, true],
      [-120, false],
    ] as const) {
      const { world, player, boss } = bossWorld('saebyeokjabi');
      boss.x = 0;
      boss.y = 0;
      player.x = 120;
      player.y = 0;
      force(boss, 'nalgaechigi');
      runTicks(world, 2);
      // 부채꼴이 굳은 뒤 밤손님이 등 뒤로 돈다
      player.x = px;
      exposed(player);
      runTicks(world, sec(0.7));
      expect(player.hp < 1e6, `x ${px}`).toBe(hurt);
    }
  });

  it('깃 뿌리기: 단계 1 은 아홉씩 네 부채(조율 4차)', () => {
    const { world, player, boss } = bossWorld('saebyeokjabi');
    toPhase(world, player, boss, 1);
    boss.data.kit_first = 1;
    // 단계를 건너뛰며 깎인 체력을 서두른 손으로 읽지 않게 시계를 지금에 맞춘다
    boss.data.sb_rh = boss.hp;
    boss.data.sb_rt = world.time;
    boss.x = 0;
    boss.y = -300;
    player.x = 0;
    player.y = 100;
    force(boss, 'gitppurigi');
    const ids = new Set<number>();
    runTicks(world, sec(2.6), {}, () => {
      for (const p of shots(world, 'eb.feather')) ids.add(p.id);
      return false;
    });
    expect(FAN.late).toBe(9);
    expect(FAN.lateRepeat).toBe(4);
    expect(ids.size).toBe(FAN.late * FAN.lateRepeat);
  });

  it('암탉 부르기 · 첫울음: 졸개가 넉넉하면 부르지 않는다(넷 · 여덟)', () => {
    const { world, player, boss } = bossWorld('saebyeokjabi');
    player.x = 0;
    player.y = 300;
    for (let i = 0; i < 4; i++) spawnTestEnemy(world, 'byeongari', -400 + i * 40, 300);
    force(boss, 'amtakbureugi');
    runTicks(world, sec(1.3));
    expect(alive(world, 'amtak').length).toBe(0);
    expect(alive(world, 'byeongari').length).toBe(4);
    expect(barkOf(boss)).not.toBe('게 아무도 없느냐.');

    const w2 = bossWorld('saebyeokjabi');
    w2.player.x = 0;
    w2.player.y = 200;
    toPhase(w2.world, w2.player, w2.boss, 1);
    for (let i = 0; i < 8; i++) spawnTestEnemy(w2.world, 'byeongari', -500 + i * 40, 400);
    runTicks(w2.world, sec(9), {}, () => barkOf(w2.boss) === '날이 새려면 멀었다고? 두고 봐라.');
    expect(runOf(w2.boss).crowsDone).toBe(1);
    expect(alive(w2.world, 'amtak').length).toBe(0);
  });

  it('삼세번: 첫 돌진이 벽에 박히면 남은 둘을 버리고 2초 비틀거린다', () => {
    const { world, player, boss } = bossWorld('saebyeokjabi');
    player.x = 0;
    player.y = 200;
    toPhase(world, player, boss, 1);
    boss.data.kit_first = 1;
    const hw = world.arena.w / 2;
    boss.x = hw - 420;
    boss.y = 0;
    player.x = hw - 160;
    player.y = 0;
    force(boss, 'samsebeon');
    let fence = false;
    const { anims } = animLog(world, boss, sec(4), () => {
      if (barkOf(boss) === '울타리가 왜 거기 있나.') fence = true;
    });
    const seg = segments(anims);
    expect(seg.filter((s) => s[0] === 'windup').length).toBe(1);
    const stun = seg.find((s) => s[0] === 'stun');
    expect(stun, JSON.stringify(seg)).toBeDefined();
    expect(Math.abs(stun![1] * DT - 2.0)).toBeLessThan(0.05);
    expect(fence).toBe(true);
  });

  it('땅 긁기: 단계 1 은 더 빨리(660) 달리고, 박힌 틈이 2초로 준다', () => {
    const { world, player, boss } = bossWorld('saebyeokjabi');
    player.x = 0;
    player.y = 200;
    toPhase(world, player, boss, 1);
    boss.data.kit_first = 1;
    const hw = world.arena.w / 2;
    boss.x = hw - 700;
    boss.y = 0;
    player.x = hw - 300;
    player.y = 0;
    force(boss, 'ttanggeulgi');
    let top = 0;
    const { anims } = animLog(world, boss, sec(4), () => {
      if (boss.anim === 'attack') top = Math.max(top, Math.hypot(boss.vx, boss.vy));
    });
    expect(top).toBeGreaterThan(640);
    const stun = segments(anims).find((s) => s[0] === 'stun');
    expect(stun).toBeDefined();
    expect(Math.abs(stun![1] * DT - 2.0)).toBeLessThan(0.05);
  });
});

describe('알할멈: 검토', () => {
  it('쌍둥지: 좌우 220 에 둥지 자리를 1초 보이고 두 배(맏이알 1 + 품은알 4)를 따로 놓은 뒤 2초 숨을 고른다', () => {
    const { world, player, boss } = bossWorld('alhalmeom');
    toPhase(world, player, boss, 1);
    boss.x = 0;
    boss.y = -100;
    player.x = 0;
    player.y = 250;
    force(boss, 'ssangdungji');
    runTicks(world, 2);
    const nests = tele(world, 'circle').filter((z) => z.shape.kind === 'circle' && z.shape.r === 80);
    expect(nests.length).toBe(2);
    expect(nests.map((z) => Math.round(z.x)).sort((a, b) => a - b)).toEqual([-220, 220]);
    for (const z of nests) expect(z.delay).toBeCloseTo(1.0, 5);
    const { anims } = animLog(world, boss, sec(3.4));
    const heads = alive(world, 'majial');
    expect(heads.length).toBe(2);
    expect(heads[0]!.flockId).not.toBe(heads[1]!.flockId);
    for (const h of heads) {
      const mine = alive(world, 'pumeunal').filter((e) => e.flockId === h.flockId);
      expect(mine.length).toBe(4);
      expect(h.leader).toBe(true);
    }
    const stun = segments(anims).find((s) => s[0] === 'stun');
    expect(stun).toBeDefined();
    expect(Math.abs(stun![1] * DT - 2.0)).toBeLessThan(0.05);
  });

  it('알 낳기 · 쌍둥지: 산 알이 22 · 16 이상이면 낳지 않는다', () => {
    const { world, player, boss } = bossWorld('alhalmeom');
    toPhase(world, player, boss, 1);
    for (let i = 0; i < 22; i++) spawnTestEnemy(world, 'pumeunal', -500 + (i % 11) * 90, i < 11 ? 300 : 380);
    for (const id of ['alnatgi', 'ssangdungji']) {
      force(boss, id);
      runTicks(world, sec(1.2));
      expect(alive(world, 'majial').length, id).toBe(0);
    }
  });

  it('알 낳기: 단계 1 은 품은알 여섯, 단계 2 는 숨 고르기가 1.8초', () => {
    const { world, player, boss } = bossWorld('alhalmeom');
    toPhase(world, player, boss, 1);
    boss.x = 0;
    boss.y = 0;
    player.x = 400;
    player.y = 0;
    force(boss, 'alnatgi');
    runTicks(world, sec(1.2));
    const head = alive(world, 'majial')[0]!;
    expect(alive(world, 'pumeunal').filter((e) => e.flockId === head.flockId).length).toBe(6);
    for (const e of [...world.enemies]) if (!e.dead && e !== boss) playerCtx(player).hit(e, { damage: 999, raw: true });
    toPhase(world, player, boss, 2);
    boss.data.kit_first = 2;
    boss.x = 0;
    boss.y = 0;
    player.x = 400;
    player.y = 0;
    force(boss, 'alnatgi');
    const { anims } = animLog(world, boss, sec(4));
    const stun = segments(anims).find((s) => s[0] === 'stun');
    expect(stun).toBeDefined();
    expect(Math.abs(stun![1] * DT - 1.8)).toBeLessThan(0.05);
  });

  it('알 낳기에서 놓인 맏이알은 7.1초, 품은알은 9.4초쯤에 깬다', () => {
    const { world, player, boss } = bossWorld('alhalmeom');
    boss.x = 0;
    boss.y = 0;
    player.x = 400;
    player.y = 0;
    force(boss, 'alnatgi');
    let laid = -1;
    let hen = -1;
    let chick = -1;
    runTicks(world, sec(12), {}, () => {
      if (laid < 0 && alive(world, 'majial').length > 0) laid = world.time;
      if (hen < 0 && alive(world, 'amtak').length > 0) hen = world.time;
      if (chick < 0 && alive(world, 'byeongari').length > 0) chick = world.time;
      return chick > 0;
    });
    expect(Math.abs(hen - laid - 7.1)).toBeLessThan(0.15);
    expect(Math.abs(chick - laid - 9.4)).toBeLessThan(0.15);
  });

  it('eb.layegg 는 떨어진 자리의 밤손님을 치지 않는다', () => {
    const { world, player, boss } = bossWorld('alhalmeom');
    park(boss);
    exposed(player);
    player.x = boss.x + 220;
    player.y = boss.y;
    runOf(boss).ctx.shoot(boss, { proj: 'eb.layegg', angle: 0, speed: 0, damage: 0, tx: player.x, ty: player.y });
    runTicks(world, sec(1.3));
    expect(alive(world, 'pumeunal').length).toBe(1);
    expect(player.hp).toBe(1e6);
  });
});

describe('B1: 다른 콘텐츠와 함께', () => {
  it('연장으로 맏이알을 쏘아 깨면 그 배는 곯는다(암탉도 병아리도 나오지 않는다)', () => {
    const { world, player, boss } = bossWorld('alhalmeom');
    park(boss);
    boss.x = 0;
    boss.y = -380;
    player.x = 0;
    player.y = 200;
    const flock = spawnTestFlock(world, [{ enemy: 'majial', count: 1 }, { enemy: 'pumeunal', count: 5 }], 0, -20);
    const head = flock[0]!;
    // 밤손님이 맏이알을 겨눠 쏜다(품은알이 가리면 품은알부터 깨진다)
    runTicks(world, sec(6), () => [{ mx: 0, my: 0, aim: Math.atan2(head.y - player.y, head.x - player.x), aimDist: 220, fire: true, dash: false, skill: false, interact: false }], () => head.dead);
    expect(head.dead).toBe(true);
    expect(head.data.egg_broken).toBe(1);
    runTicks(world, sec(10));
    expect(alive(world, 'amtak').length).toBe(0);
    expect(alive(world, 'byeongari').length).toBe(0);
  });

  it('얼리고 기절시켜도 알의 시계는 간다. 화상으로 깨진 맏이알도 깬 것으로 친다', () => {
    const { world, player, boss } = bossWorld('alhalmeom');
    park(boss);
    boss.x = 0;
    boss.y = -380;
    const a = spawnTestFlock(world, [{ enemy: 'majial', count: 1 }, { enemy: 'pumeunal', count: 2 }], 250, 150);
    const b = spawnTestFlock(world, [{ enemy: 'majial', count: 1 }, { enemy: 'pumeunal', count: 2 }], -250, 150);
    const pc = playerCtx(player);
    runTicks(world, sec(0.5));
    for (const e of a) pc.hit(e, { damage: 1, raw: true, status: [{ id: 'freeze', power: 1, duration: 4 }, { id: 'stun', power: 1, duration: 4 }] });
    pc.hit(b[0]!, { damage: 1, raw: true, status: [{ id: 'burn', power: 40, duration: 4 }] });
    runTicks(world, sec(6.4));
    // 얼지 않은 맏이알이 제때 암탉으로 깼고, 불탄 맏이알은 그 배를 곯렸다
    expect(a[0]!.dead).toBe(true);
    expect(b[0]!.dead).toBe(true);
    expect(b[0]!.data.egg_broken).toBe(1);
    const hens = alive(world, 'amtak');
    expect(hens.length).toBe(1);
    expect(hens[0]!.flockId).toBe(a[0]!.flockId);
    for (const e of b.slice(1)) expect(e.data.egg_rot).toBe(1);
  });

  for (const id of BOSS_IDS) {
    it(`${id}: 봇이 한 판을 끝까지 싸운다. 단계마다 무늬가 나오고, 쓰러진 뒤에는 아무것도 깨지 않는다`, () => {
      const warn: string[] = [];
      const ow = console.warn;
      console.warn = (...a: unknown[]) => warn.push(a.map(String).join(' '));
      try {
        const { world, player } = makeTestWorld({ seed: 3, spec: { objective: 'boss', kind: 'boss', bossId: id } });
        for (let i = 0; i < 4; i++) upgradeWeapon(player);
        for (const s of ['jwibulnori', 'gonggi']) {
          giveSkill(player, s);
          upgradeSkill(player, s);
          upgradeSkill(player, s);
        }
        const boss = world.getEnemy(world.combat.bossId)!;
        const r = runOf(boss);
        const used = new Set<string>();
        let signature = false;
        const frames: Array<InputFrame | null> = [];
        runTicks(world, sec(240), () => botInputs(world, frames, 1), () => {
          if (r.current >= 0) used.add(`${boss.boss!.phase}:${r.def.phases[boss.boss!.phase]!.patterns[r.current]!.id}`);
          if (id === 'saebyeokjabi' ? boss.crow > 0 && boss.boss!.phase === 1 : alive(world, 'wangnan').length > 0) signature = true;
          return boss.dead;
        });
        expect(boss.dead).toBe(true);
        expect(player.alive).toBe(true);
        const last = r.def.phases.length - 1;
        for (let ph = 0; ph <= last; ph++) expect([...used].some((u) => u.startsWith(`${ph}:`)), `단계 ${ph}`).toBe(true);
        // 마지막 단계의 첫 무늬가 실제로 나왔다(새벽잡이 첫울음, 알할멈 왕란)
        expect(signature).toBe(true);
        runTicks(world, sec(10));
        for (const e of world.enemies) expect(e.dead, e.defId).toBe(true);
        expect(warn, warn.join('\n')).toEqual([]);
      } finally {
        console.warn = ow;
      }
    });
  }
});
