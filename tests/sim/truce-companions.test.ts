/**
 * 우두머리가 쓰러지는 동안(휴전)의 남은 닭.
 *  곁닭(xp 0)은 X 눈으로 넋을 놓지 않고 'down' 그림으로 엎드린다. 우두머리가 가라앉기 시작하면 가까운 것부터 함께
 *  가라앉고, 다 잠긴 뒤 엔진이 걷을 때 처치 연출(kill)이 나지 않는다(처치 셈은 그대로 오른다).
 *  보통 닭은 휴전이 끝날 때까지 넋을 놓은 채 있는다(기절이 풀려도 일어나지 않는다).
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { beginBossDeath, bossLookMark } from '@/sim/boss';
import type { SimEnemy } from '@/sim/internal';
import { Enemies } from '@/sim/registry';
import { countFx, makeTestWorld, removeSkill, runTicks, spawnTestEnemy } from '@/sim/testkit';
import type { TestLog } from '@/sim/testkit';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';

const sec = (s: number): number => Math.round(s / DT);

function fight(bossId: string, act: number): { world: World; boss: SimEnemy; log: TestLog } {
  const { world, log } = makeTestWorld({ seed: 7, players: 1, spec: { objective: 'boss', kind: 'boss', bossId, act } });
  for (const p of world.players) {
    for (const s of [...p.skills]) removeSkill(p, s.defId);
    p.iframes = 1e9;
  }
  const boss = world.getEnemy(world.combat.bossId)! as SimEnemy;
  runTicks(world, sec(10), {}, () => boss.boss!.introT <= 0 && !boss.boss!.invuln);
  return { world, boss, log };
}

const die = (world: World, boss: SimEnemy): void => beginBossDeath(world, boss, 0, { kind: 'env', id: 'world' });

describe('휴전 동안의 남은 닭', () => {
  it('곁닭은 엎드린다(down 그림의 stun). 우두머리가 가라앉으면 가까운 것부터 함께 가라앉고, 걷힐 때 처치 연출이 없다', () => {
    const { world, boss, log } = fight('ogol', 4);
    const near = spawnTestEnemy(world, 'munhasaeng', boss.x - 220, boss.y + 60);
    const far = spawnTestEnemy(world, 'munhasaeng', boss.x + 520, boss.y + 90);
    // 문하생은 xp 0 의 곁닭이고, 제 정의로는 쓰러질 때 깃이 터진다
    expect(near.def.xp).toBe(0);
    expect(near.def.quietDeath).not.toBe(true);
    runTicks(world, 2);
    die(world, boss);
    runTicks(world, 3);
    for (const e of [near, far]) {
      expect(e.anim).toBe('stun');
      expect(bossLookMark(e.def.look)).toBe('down');
    }
    runTicks(world, sec(6), {}, () => boss.anim === 'burrow');
    expect(boss.anim).toBe('burrow');
    let nearAt = -1;
    let farAt = -1;
    runTicks(world, sec(0.5), {}, () => {
      if (nearAt < 0 && near.anim === 'burrow') nearAt = world.tick;
      if (farAt < 0 && far.anim === 'burrow') farAt = world.tick;
      return nearAt >= 0 && farAt >= 0;
    });
    expect(nearAt).toBeGreaterThanOrEqual(0);
    expect(farAt).toBeGreaterThan(nearAt);
    const kills = countFx(world, 'kill');
    const counted = log.kills.length;
    runTicks(world, sec(3), {}, () => boss.dead);
    expect(boss.dead).toBe(true);
    expect(near.dead && far.dead).toBe(true);
    expect(countFx(world, 'kill')).toBe(kills);
    expect(log.kills.length - counted).toBeGreaterThanOrEqual(2);
  });

  it('보통 닭은 휴전 동안 기절이 풀려도 넋을 놓은 채 있는다(down 그림이 아니다)', () => {
    const { world, boss } = fight('ogol', 4);
    const id = Enemies.all().find((d) => d.xp > 0 && !d.id.startsWith('guide-') && d.look.body === 'hen')!.id;
    const e = spawnTestEnemy(world, id, boss.x + 300, boss.y + 200);
    runTicks(world, 2);
    die(world, boss);
    runTicks(world, sec(1.5));
    expect(e.dead).toBe(false);
    expect(e.anim).toBe('stun');
    expect(bossLookMark(e.def.look)).toBeNull();
  });
});
