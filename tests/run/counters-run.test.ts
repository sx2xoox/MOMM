/**
 * 판 진행 층이 세는 카운터: 깨진 알은 닭이 아니다 · max:awakensRun · max:whimsWon · coopWins,
 * 그리고 싸움터의 카운터 훅(PlayerCtx.count · bossCrowCuts)이 판 카운터로 들어오는가.
 */
import './_defs';
import { describe, expect, it } from 'vitest';
import { defineMutator } from '@/sim/registry';
import { playerCtx } from '@/sim/testkit';
import type { KillEvent } from '@/sim/types';
import { config, playOut, Run, tracedHooks } from './_defs';

const quiet = { seenStory: (): boolean => true };

defineMutator({ id: 'r.ct.w1', kind: 'whim', bounty: 0, name: { ko: '변덕 하나' }, desc: { ko: '시험.' }, apply: () => {} });
defineMutator({ id: 'r.ct.w2', kind: 'whim', bounty: 0, name: { ko: '변덕 둘' }, desc: { ko: '시험.' }, apply: () => {} });

const kill = (over: Partial<KillEvent>): KillEvent => ({
  defId: 'r.minion',
  enemyId: 1,
  flockId: -1,
  x: 0,
  y: 0,
  elite: false,
  leader: false,
  boss: false,
  usurp: 0,
  maxHp: 12,
  ...over,
} as KillEvent);

describe('잡은 닭 세기', () => {
  it('깨진 알(ev.egg)은 kill:<병아리> 도 잡은 수도 올리지 않는다', () => {
    const run = Run.create(config(), quiet);
    run.pickNode(run.choices()[0].id);
    const before = run.kills;
    run.world.hooks.kill(kill({ egg: true }), 0);
    expect(run.counter('kill:r.minion')).toBe(0);
    expect(run.kills).toBe(before);
    run.world.hooks.kill(kill({}), 0);
    expect(run.counter('kill:r.minion')).toBe(1);
    expect(run.kills).toBe(before + 1);
  });
});

describe('싸움터의 카운터가 판으로 온다', () => {
  it('PlayerCtx.count 가 판 카운터를 올리고 굴로 가는 훅에도 닿는다', () => {
    const { hooks, trace } = tracedHooks(() => true);
    const run = Run.create(config(), hooks);
    run.pickNode(run.choices()[0].id);
    const ctx = playerCtx(run.world.players[0]!);
    ctx.count('r.custom');
    ctx.count('r.custom', 2);
    expect(run.counter('r.custom')).toBe(3);
    expect(trace.counters['r.custom']).toBe(3);
  });

  it('우두머리의 울음 끊기(bossCrowCuts)도 같은 길로 센다', () => {
    const run = Run.create(config(), quiet);
    run.pickNode(run.choices()[0].id);
    run.world.hooks.counter('bossCrowCuts', 1);
    run.world.hooks.counter('crowCuts', 1);
    expect(run.counter('bossCrowCuts')).toBe(1);
    expect(run.counter('crowCuts')).toBe(1);
  });
});

describe('판이 끝날 때 적는 것', () => {
  it('max:awakensRun 은 그 판에서 연 각성 · 비기의 수', () => {
    const plain = Run.create(config({ seed: 'awakens' }), quiet);
    playOut(plain);
    const base = plain.result!.counters.awakens ?? 0;
    expect(plain.result!.counters['max:awakensRun']).toBe(base > 0 ? base : undefined);
    // 같은 판에서 둘을 더 열면 그만큼 는다 (카운터는 난수를 건드리지 않는다)
    const run = Run.create(config({ seed: 'awakens' }), quiet);
    run.pickNode(run.choices()[0].id);
    run.world.hooks.counter('awakens', 2);
    playOut(run);
    expect(run.result!.counters['max:awakensRun']).toBe(base + 2);
  });

  it('max:whimsWon 은 이긴 판에 켠 변덕의 수 (깊이는 세지 않는다)', () => {
    const run = Run.create(config({ seed: 'whims', depth: 1, whims: ['r.ct.w1', 'r.ct.w2'] }), quiet);
    playOut(run);
    expect(run.result!.won).toBe(true);
    expect(run.result!.counters['max:whimsWon']).toBe(2);
    const plain = Run.create(config({ seed: 'whims', depth: 1 }), quiet);
    playOut(plain);
    expect(plain.result!.counters['max:whimsWon']).toBeUndefined();
  });

  it('진 판은 max:whimsWon · coopWins 를 적지 않는다', () => {
    const run = Run.create(config({ seed: 'whims/lost', whims: ['r.ct.w1'] }), quiet);
    run.pickNode(run.choices()[0].id);
    run.world.hooks.wiped('r.leader');
    run.step([null]);
    expect(run.result!.won).toBe(false);
    expect(run.result!.counters['max:whimsWon']).toBeUndefined();
    expect(run.result!.counters.coopWins).toBeUndefined();
  });

  it('coopWins 는 밤손님 둘 이상으로 이긴 판에만', () => {
    const solo = Run.create(config({ seed: 'coop' }), quiet);
    playOut(solo);
    expect(solo.result!.counters.coopWins).toBeUndefined();
    const duo = Run.create(
      config({
        seed: 'coop',
        players: [
          { slot: 0, name: '나', charId: 'r.char', local: true },
          { slot: 1, name: '너', charId: 'r.char', local: false },
        ],
      }),
      quiet,
    );
    playOut(duo);
    expect(duo.result!.won).toBe(true);
    expect(duo.result!.counters.coopWins).toBe(1);
  });
});
