/**
 * 조율 4차 「서두른 손」 (docs/plan/bosses.md 0장 · 2 · 4 · 5 · 7 · 8 · 9 · 13장).
 * 잘 쏘는 손을 무는 되받기: 무늬를 고를 때, 지난번 고른 뒤로 1초에 최대 체력의 몫(rate) 넘게 깎였으면 하던 차례 대신
 * 전조(windup)를 보이고 굵고 느린 탄 벽을 낸다. 천천히 깎으면 나오지 않는다. 벽은 탄 사이로 못 지나고 빈 칸으로 지난다.
 * 함께 바뀐 수치(늘기만 한 전조, 줄인 한 방)도 본다.
 */
import { describe, expect, it } from 'vitest';
import '@/content';
import { FLICK } from '@/content/bosses/banban';
import { SPLASH } from '@/content/bosses/gamasot';
import { KICK } from '@/content/bosses/saebyeokjabi';
import { SPILL } from '@/content/bosses/mujeongran';
import { WING } from '@/content/bosses/eomi';
import { rushed } from '@/content/bosses/_kit';
import { P } from '@/render/palette';
import { Projectiles } from '@/sim/registry';
import type { SimEnemy } from '@/sim/internal';
import { makeTestWorld, playerCtx, removeSkill, runTicks } from '@/sim/testkit';
import type { BossCtx, BossDef, Enemy, Player, Projectile } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';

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
const shots = (world: World, id: string): Projectile[] => world.projectiles.filter((p) => !p.dead && p.defId === id);

function bossWorld(bossId: string, act: number, seed = 7): { world: World; player: Player; boss: Enemy } {
  const { world, player } = makeTestWorld({ seed, spec: { objective: 'boss', kind: 'boss', bossId, act } });
  for (const p of world.players) {
    for (const s of [...p.skills]) removeSkill(p, s.defId);
    p.iframes = 1e9;
  }
  const boss = world.getEnemy(world.combat.bossId)!;
  runTicks(world, sec(10), {}, () => !boss.boss!.invuln && runOf(boss).mode === M_REST);
  expect(runOf(boss).mode).toBe(M_REST);
  return { world, player, boss };
}

function force(boss: Enemy, id: string): void {
  const r = runOf(boss);
  const ph = r.def.phases[boss.boss!.phase]!;
  const k = ph.patterns.findIndex((p) => p.id === id);
  expect(k, `무늬 ${id}`).toBeGreaterThanOrEqual(0);
  boss.data.kit_first = boss.boss!.phase;
  r.cds.fill(999);
  r.current = k;
  r.script = ph.patterns[k]!.run(r.ctx);
  r.scriptWait = 0;
  r.scriptT = 0;
  r.mode = M_PATTERN;
}

function pin(player: Player, x: number, y: number): void {
  player.x = x;
  player.y = y;
  player.vx = 0;
  player.vy = 0;
}

/** 지난번 고른 때가 3초 전이고 그 사이에 체력의 share 가 깎인 것으로 둔다 */
function prime(world: World, boss: Enemy, key: string, share: number): void {
  boss.data[`${key}_rh`] = boss.hp + boss.maxHp * share;
  boss.data[`${key}_rt`] = world.time - 3;
}

interface Seen {
  bark: string | null;
  /** 첫 벽 탄이 나온 때(되받기를 고른 때부터, 초) */
  first: number;
  ids: Set<number>;
  windup: boolean;
}

/** 무늬 id 를 끼워 돌리며 proj 탄이 나오는 것을 본다. 밤손님은 (x, y) 에 붙든다 */
function watch(world: World, player: Player, boss: Enemy, id: string, proj: string, x: number, y: number, s = 4): Seen {
  const t0 = world.time;
  force(boss, id);
  const seen: Seen = { bark: null, first: Infinity, ids: new Set(), windup: false };
  runTicks(world, sec(s), {}, () => {
    pin(player, x, y);
    if (boss.anim === 'windup' && seen.ids.size === 0) seen.windup = true;
    const bk = boss.boss!.bark?.ko ?? null;
    if (bk !== null && seen.bark === null) seen.bark = bk;
    for (const p of shots(world, proj)) {
      if (seen.ids.size === 0) seen.first = world.time - t0;
      seen.ids.add(p.id);
    }
    return false;
  });
  return seen;
}

const CASES = [
  { boss: 'saebyeokjabi', act: 1, key: 'sb', id: 'gitppurigi', proj: 'eb.clod', bark: '어디서 감히.', tell: KICK.scratch, rows: KICK.rows[0], per: KICK.count - KICK.gap, rate: KICK.rate },
  { boss: 'banban', act: 2, key: 'bb', id: 'soseutwigigi', proj: 'eb.glob', bark: '급하기는.', tell: FLICK.dip, rows: FLICK.rows[0], per: FLICK.count - FLICK.gap, rate: FLICK.rate },
  { boss: 'gamasot', act: 2, key: 'gm', id: 'gungmulppurigi', proj: 'eb.scald', bark: '뜨거운 맛 좀 봐라.', tell: SPLASH.dip, rows: SPLASH.rows[0], per: SPLASH.count - SPLASH.gap, rate: SPLASH.rate },
] as const;

describe('서두른 손: 몰아치는 손에 되받는다', () => {
  it('rushed: since 초보다 짧은 사이는 재지 않고, 부를 때마다 시계를 다시 잰다', () => {
    const { world, boss } = bossWorld('saebyeokjabi', 1);
    const ctx = runOf(boss).ctx;
    delete boss.data.t_rh;
    delete boss.data.t_rt;
    expect(rushed(ctx, 't', 0.02, 2)).toBe(false);
    expect(boss.data.t_rh).toBe(boss.hp);
    prime(world, boss, 't', 0.09);
    expect(rushed(ctx, 't', 0.02, 2)).toBe(true);
    // 바로 다시 부르면 사이가 짧다
    expect(rushed(ctx, 't', 0.02, 2)).toBe(false);
    prime(world, boss, 't', 0.03);
    expect(rushed(ctx, 't', 0.02, 2)).toBe(false);
  });

  for (const c of CASES) {
    it(`${c.boss}: 전조(${c.tell}초) 뒤 ${c.proj} 벽(${c.per} 발씩 ${c.rows} 번). 천천히 깎으면 나오지 않는다`, () => {
      const { world, player, boss } = bossWorld(c.boss, c.act);
      const x = boss.x + 380;
      const y = boss.y;
      prime(world, boss, c.key, 0.12);
      const s = watch(world, player, boss, c.id, c.proj, x, y);
      if (c.bark !== null) expect(s.bark).toBe(c.bark);
      expect(s.windup).toBe(true);
      expect(c.tell).toBeGreaterThanOrEqual(0.5);
      expect(s.first).toBeGreaterThanOrEqual(c.tell - 1e-6);
      expect(s.ids.size).toBe(c.rows * c.per);
      // 느린 탄: 굵고(16 이상) 더운 색이다
      const def = Projectiles.get(c.proj);
      expect(def.radius).toBeGreaterThanOrEqual(16);
      expect([P.glaze, P.persimmon, P.henRust]).toContain(def.look.color);

      const w2 = bossWorld(c.boss, c.act);
      prime(w2.world, w2.boss, c.key, c.rate * 3 * 0.5);
      const s2 = watch(w2.world, w2.player, w2.boss, c.id, c.proj, w2.boss.x + 380, w2.boss.y);
      expect(s2.ids.size).toBe(0);
    });
  }

  it('무정란: 열린 칸이 있으면 그 칸에 전조 부채(0.7초)를 보이고 칸 앞에서 노른자 방울 줄, 없으면 되받지 않는다', () => {
    const { world, player, boss } = bossWorld('mujeongran', 3);
    // 닫힌 알: 되받을 칸이 없다
    prime(world, boss, 'mj', 0.12);
    const shut = watch(world, player, boss, 'kkeopjilteolgi', 'eb.yolk', boss.x + 380, boss.y, 3);
    expect(shut.ids.size).toBe(0);
    // 껍질 하나를 깬다
    const g = world.enemies.find((e) => !e.dead && e.defId === 'gyeotal')!;
    playerCtx(player).hit(g, { damage: g.hp * 10 + 1000, raw: true });
    runTicks(world, sec(4), {}, () => runOf(boss).mode === M_REST);
    prime(world, boss, 'mj', 0.12);
    const a = Math.atan2(g.y - boss.y, g.x - boss.x);
    const s = watch(world, player, boss, 'teumsaessogi', 'eb.yolk', boss.x + Math.cos(a) * 420, boss.y + Math.sin(a) * 420);
    expect(s.bark).toBe('속이 넘친다.');
    expect(s.first).toBeGreaterThanOrEqual(SPILL.tell - 1e-6);
    expect(s.ids.size).toBeGreaterThanOrEqual(SPILL.count - SPILL.gap);
    expect(s.ids.size % (SPILL.count - SPILL.gap)).toBe(0);
  });

  it('어미: 날개 쓸기는 한 번에 덜 아프고(18 → 12), 날개 털기는 뒷단계에서 고리가 겹친다', () => {
    expect(WING.damage).toBe(12);
    expect(WING.rings).toEqual([2, 2, 3, 4]);
  });
});
