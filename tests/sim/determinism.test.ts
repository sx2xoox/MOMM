/**
 * 결정성: 같은 씨앗 + 같은 조작이면 3,000틱 뒤의 월드 지문이 완전히 같아야 한다.
 * 기준 콘텐츠(초경, 족제비, 새총)로 실제 싸움을 돌려 본다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { Rng } from '@/core/rng';
import type { InputFrame } from '@/input/types';
import { giveCard, giveSkill, upgradeWeapon, worldHash } from '@/sim';
import type { CombatSpec } from '@/sim/types';
import { input, makeTestWorld } from '@/sim/testkit';
import { botInputs } from '../../tools/bot/bot';

const TICKS = 3000;

/** 씨앗 하나로 3,000틱 분량의 조작을 미리 짠다: 걷고, 겨누고, 쏘고, 가끔 구르고 재주를 쓴다 */
function recordInputs(seed: number, players: number): InputFrame[][] {
  const rng = new Rng(seed);
  const frames: InputFrame[][] = [];
  const mx = new Array<number>(players).fill(0);
  const my = new Array<number>(players).fill(0);
  const aim = new Array<number>(players).fill(0);
  for (let t = 0; t < TICKS; t++) {
    const row: InputFrame[] = [];
    for (let s = 0; s < players; s++) {
      if (t % 20 === 0) {
        const a = rng.angle();
        const go = rng.chance(0.85) ? 1 : 0;
        mx[s] = Math.cos(a) * go;
        my[s] = Math.sin(a) * go;
      }
      aim[s] += rng.range(-0.15, 0.15);
      row.push(input({ mx: mx[s], my: my[s], aim: aim[s], aimDist: 240, fire: rng.chance(0.9), dash: rng.chance(0.01), skill: rng.chance(0.004) }));
    }
    frames.push(row);
  }
  return frames;
}

/** 싸움 하나를 끝까지 돌리고, 100틱마다의 지문을 돌려준다 */
function run(seed: number, frames: InputFrame[][] | 'bot', spec: Partial<CombatSpec> = {}, players = 1): number[] {
  const { world } = makeTestWorld({ seed, players, idle: false, props: true, spec: { objective: 'survive', budget: 12, ...spec } });
  for (const p of world.players) {
    // 3,000틱 내내 싸움이 이어지게 넉넉한 체력을 준다
    p.stats.setMods('test', [{ stat: 'maxHp', add: 5000 }]);
    giveSkill(p, 'jwibulnori');
    giveCard(p, 'bulttong');
    giveCard(p, 'gwansol');
    upgradeWeapon(p);
  }
  const hashes: number[] = [];
  const bot: Array<InputFrame | null> = [];
  for (let t = 0; t < TICKS; t++) {
    world.step(frames === 'bot' ? botInputs(world, bot) : frames[t]);
    world.fx.length = 0;
    if ((t + 1) % 100 === 0) hashes.push(worldHash(world));
  }
  // 싸움이 실제로 벌어졌는지: 밤손님이 쏘았고, 닭이 맞았다
  let shots = 0;
  let dealt = 0;
  for (const p of world.players) {
    shots += p.weapon.shots;
    dealt += p.damageDealt;
  }
  expect(shots).toBeGreaterThan(50);
  expect(dealt).toBeGreaterThan(0);
  return hashes;
}

describe('결정성', () => {
  it('같은 씨앗 + 같은 조작 → 3,000틱 뒤 같은 지문 (중간 지문도 전부 같다)', () => {
    const frames = recordInputs(2024, 1);
    const a = run(77, frames);
    const b = run(77, frames);
    expect(a.length).toBe(30);
    expect(b).toEqual(a);
    // 틱이 흐르면 지문도 바뀐다
    expect(new Set(a).size).toBe(a.length);
  });

  it('씨앗이 다르면 다른 싸움이다', () => {
    const frames = recordInputs(2024, 1);
    const a = run(77, frames);
    const c = run(78, frames);
    expect(c[c.length - 1]).not.toBe(a[a.length - 1]);
    expect(c[0]).not.toBe(a[0]);
  });

  it('조작이 다르면 다른 싸움이다', () => {
    const a = run(77, recordInputs(2024, 1));
    const d = run(77, recordInputs(2025, 1));
    expect(d[d.length - 1]).not.toBe(a[a.length - 1]);
  });

  it('둘이서 해도 같다', () => {
    const frames = recordInputs(31, 2);
    const a = run(5, frames, { budget: 16 }, 2);
    const b = run(5, frames, { budget: 16 }, 2);
    expect(b).toEqual(a);
  });

  it('봇이 두 번 싸워도 같다 (봇도 월드만 보고 정한다)', () => {
    const a = run(909, 'bot', { objective: 'purge' });
    const b = run(909, 'bot', { objective: 'purge' });
    expect(b).toEqual(a);
  });

  it('우두머리 싸움도 같다', () => {
    const frames = recordInputs(8, 1);
    const a = run(13, frames, { objective: 'boss', kind: 'boss', nodeIndex: 7 });
    const b = run(13, frames, { objective: 'boss', kind: 'boss', nodeIndex: 7 });
    expect(b).toEqual(a);
  });
});
