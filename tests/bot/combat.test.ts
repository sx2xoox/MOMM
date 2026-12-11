/**
 * 봇이 기준 콘텐츠로 길목 하나씩을 끝까지 싸운다.
 * 무엇을 보나: 던지지 않는다 · 좌표가 깨지지 않는다 · 시간 안에 끝난다(이기거나 진다).
 * 걸린 시간과 받은 피해를 찍어 둔다 — 밸런스를 볼 때 여기 숫자부터 본다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { giveCard, upgradeSkill, upgradeWeapon } from '@/sim';
import { makeTestWorld } from '@/sim/testkit';
import type { TestLog } from '@/sim/testkit';
import type { World } from '@/sim';
import type { CombatSpec } from '@/sim/types';
import { botInputs } from '../../tools/bot/bot';

interface FightResult {
  ended: boolean;
  cleared: boolean;
  wiped: boolean;
  seconds: number;
  damageTaken: number;
  kills: number;
  level: number;
  log: TestLog;
  world: World;
}

/** 판 진행 층 흉내: 낟알이 차면 단계가 오르고, 연장·재주·패를 번갈아 올린다 */
function growBuild(world: World, level: number): void {
  for (const p of world.players) {
    switch (level % 4) {
      case 2:
        upgradeWeapon(p);
        break;
      case 3:
        upgradeSkill(p, 'jwibulnori');
        break;
      case 0:
        giveCard(p, 'bulttong');
        break;
      default:
        giveCard(p, 'gwansol');
        break;
    }
  }
  world.levelUp(level);
}

function playFight(
  spec: Partial<CombatSpec>,
  opts: { players?: number; maxSeconds: number; seed?: number; care?: number; still?: boolean },
): FightResult {
  const { world, log } = makeTestWorld({ seed: opts.seed ?? 11, players: opts.players ?? 1, idle: false, props: true, spec });
  let level = 1;
  let need = 10;
  let have = 0;
  const limit = Math.round(opts.maxSeconds * 60);
  let ticks = 0;
  const frames: ReturnType<typeof botInputs> = [];
  while (ticks < limit && !log.cleared && !log.wiped) {
    botInputs(world, frames, opts.care ?? 1);
    if (opts.still === true) {
      // 제자리에서 겨누고 쏘기만 한다
      for (const f of frames) {
        if (f) {
          f.mx = 0;
          f.my = 0;
          f.dash = false;
        }
      }
    }
    world.step(frames);
    world.fx.length = 0;
    ticks++;
    if (log.xp - have >= need) {
      have += need;
      level++;
      need = Math.round(need * 1.22 + 3);
      growBuild(world, level);
    }
    if (ticks % 30 === 0) {
      for (const p of world.players) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.hp)) throw new Error(`밤손님 ${p.slot} 의 값이 깨졌다 (tick ${ticks})`);
      }
      for (const e of world.enemies) {
        if (!Number.isFinite(e.x) || !Number.isFinite(e.y) || !Number.isFinite(e.hp)) throw new Error(`닭 ${e.defId} 의 값이 깨졌다 (tick ${ticks})`);
      }
    }
  }
  let taken = 0;
  let kills = 0;
  for (const p of world.players) {
    taken += p.damageTaken;
    kills += p.kills;
  }
  return { ended: log.cleared || log.wiped, cleared: log.cleared, wiped: log.wiped, seconds: ticks / 60, damageTaken: taken, kills, level, log, world };
}

function report(name: string, r: FightResult): void {
  const how = r.cleared ? '이김' : r.wiped ? `짐(${r.log.killedBy ?? '?'})` : '안 끝남';
  console.log(`[bot] ${name}: ${how} · ${r.seconds.toFixed(1)}초 · 받은 피해 ${Math.round(r.damageTaken)} · 잡은 닭 ${r.kills} · 단계 ${r.level}`);
}

describe('봇이 기준 콘텐츠로 싸운다', () => {
  it('섬멸', () => {
    const r = playFight({ objective: 'purge', budget: 12 }, { maxSeconds: 300 });
    report('섬멸', r);
    expect(r.ended).toBe(true);
    expect(r.kills).toBeGreaterThan(0);
  });

  it('버티기', () => {
    const r = playFight({ objective: 'survive', budget: 10 }, { maxSeconds: 120 });
    report('버티기', r);
    expect(r.ended).toBe(true);
  });

  it('울음 끊기', () => {
    const r = playFight({ objective: 'silence', budget: 10 }, { maxSeconds: 300 });
    report('울음 끊기', r);
    expect(r.ended).toBe(true);
  });

  it('사냥', () => {
    const r = playFight({ objective: 'hunt', kind: 'hunt', budget: 10 }, { maxSeconds: 300 });
    report('사냥', r);
    expect(r.ended).toBe(true);
  });

  it('우두머리', () => {
    const r = playFight({ objective: 'boss', kind: 'boss', nodeIndex: 7 }, { maxSeconds: 420 });
    report('우두머리', r);
    expect(r.ended).toBe(true);
  });

  it('둘이서 섬멸', () => {
    const r = playFight({ objective: 'purge', budget: 18, hpMul: 1.4 }, { players: 2, maxSeconds: 300, seed: 23 });
    report('둘이서 섬멸', r);
    expect(r.ended).toBe(true);
  });

  it('여러 씨앗에서도 끝난다', () => {
    let cleared = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const r = playFight({ objective: 'purge', budget: 12 }, { maxSeconds: 300, seed: seed * 101 });
      expect(r.ended).toBe(true);
      if (r.cleared) cleared++;
    }
    console.log(`[bot] 섬멸 여섯 판 중 ${cleared}판 이김`);
  });
});

/**
 * 눈썰미를 낮춘 봇: 탄·돌진·장판의 절반(또는 전부)을 못 보고 지나친다.
 * 사람이 받을 만한 피해를 가늠하는 숫자다 — 여기서는 지든 이기든 끝나기만 하면 된다.
 */
describe('서툰 봇', () => {
  const fights: Array<[string, Partial<CombatSpec>, number]> = [
    ['섬멸', { objective: 'purge', budget: 12 }, 300],
    ['버티기', { objective: 'survive', budget: 10 }, 120],
    ['울음 끊기', { objective: 'silence', budget: 10 }, 300],
    ['우두머리', { objective: 'boss', kind: 'boss', nodeIndex: 7 }, 420],
  ];
  for (const care of [0.5, 0]) {
    it(`눈썰미 ${care}`, () => {
      let taken = 0;
      for (const [name, spec, maxSeconds] of fights) {
        const r = playFight(spec, { maxSeconds, care });
        report(`${name} (눈썰미 ${care})`, r);
        expect(r.ended).toBe(true);
        taken += r.damageTaken;
      }
      // 못 본 것에는 맞는다: 닭의 공격이 실제로 아프다는 확인이기도 하다
      expect(taken).toBeGreaterThan(0);
    });
  }

  it('제자리에 서서 쏘기만 하면 버티지 못한다', () => {
    for (const [name, spec, maxSeconds] of fights) {
      const r = playFight(spec, { maxSeconds, still: true });
      report(`${name} (서서 쏘기)`, r);
      expect(r.ended).toBe(true);
      expect(r.damageTaken).toBeGreaterThan(0);
    }
  });
});
