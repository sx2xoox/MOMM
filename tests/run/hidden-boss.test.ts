/**
 * 숨은 우두머리(어미) 길목: 끝 우두머리(첫닭)를 울음 한 번 다 울리지 않고 넘겼고 어미가 풀려 있으면,
 * 그 자리에 길목 하나가 이어 붙고 이야기꾼의 두 줄 뒤에 곧바로 싸움이 선다. 어미에게 져도 이긴 판이다.
 */
import { defineBoss } from '@/sim/registry';
import './_defs';
import { describe, expect, it } from 'vitest';
import { hurtPlayer } from '@/sim/damage';
import type { SimPlayer } from '@/sim/internal';
import { HIDDEN_BOSS, OMEN_LINES, OMEN_STORY, pilotStep, specDepthHp } from '@/sim/run';
import { config, playOut, Run, tracedHooks, winFight } from './_defs';

const T = (ko: string): { ko: string } => ({ ko });

defineBoss({
  id: HIDDEN_BOSS,
  name: T('어미'),
  title: T('해를 품은 닭'),
  act: 0,
  look: { body: 'hen', size: 120, palette: { body: '#c8b79a' } },
  hp: 600,
  speed: 40,
  radius: 36,
  touch: 8,
  bar: { paper: '#eee', ink: '#a00', seal: '품', edge: 'ink' },
  phases: [
    {
      until: 0,
      patterns: [
        {
          id: 'ring',
          *run(ctx) {
            yield* ctx.patternAndWait({ shape: 'ring', proj: 'r.shot', count: 8, speed: 140, damage: 6 });
          },
        },
      ],
      rest: [0.6, 0.9],
      move: { kind: 'static' },
    },
  ],
  intro: [T('뿌리 밑이 밝다.')],
  blurb: T('시험용 어미다.'),
  unlock: '뿌리 밑',
});

const me = (run: Run): SimPlayer => run.world.players[0] as SimPlayer;

/** 첫닭 싸움이 막 시작될 때까지 판을 돈다 (첫닭 싸움 안에 선 채로 돌려준다) */
function toFinalBoss(run: Run): void {
  for (let guard = 0; guard < 20000 && run.phase !== 'ended'; guard++) {
    if (run.phase === 'combat') {
      if (run.node?.bossId === 'cheotdak') return;
      winFight(run);
    } else if (!pilotStep(run)) throw new Error(`${run.phase} 에서 멈췄다`);
  }
  throw new Error('첫닭 싸움에 닿지 못했다');
}

/** 이 싸움을 넘긴다. crowed 면 그 사이에 첫닭이 울음을 한 번 다 운 셈으로 친다 */
function beat(run: Run, crowed = false): void {
  if (crowed) run.world.bossCrowsDone = 1;
  winFight(run);
}

describe('어미 길목', () => {
  it('첫닭이 한 번도 다 울지 못하고 쓰러지면, 풀린 어미가 이어 붙고 이야기꾼이 두 줄을 띄운다', () => {
    const { hooks, trace } = tracedHooks(() => true);
    const run = Run.create(config({ seed: 'eomi/a', unlocked: [HIDDEN_BOSS] }), hooks);
    toFinalBoss(run);
    const final = run.node!;
    expect(run.map.nodes.some((n) => n.bossId === HIDDEN_BOSS)).toBe(false);
    beat(run);
    // 첫닭 길목 뒤에 어미 길목이 하나 붙었다
    const hidden = run.map.nodes.find((n) => n.bossId === HIDDEN_BOSS)!;
    expect(hidden).toBeDefined();
    expect(final.next).toEqual([hidden.id]);
    expect(hidden.col).toBe(final.col + 1);
    expect(run.counter('quietCheotdak')).toBe(1);
    // 보상 없이 이야기꾼의 두 줄
    expect(run.phase).toBe('story');
    expect(run.storyId).toBe(OMEN_STORY);
    expect(OMEN_LINES[OMEN_STORY].map((l) => l.ko)).toEqual(['첫닭이 끝내 울지 않았다.', '그런데 뿌리 밑이 밝아 온다.']);
    expect(run.ackStory()).toBe(true);
    // 곧바로 어미 싸움
    expect(run.phase).toBe('combat');
    expect(run.node!.id).toBe(hidden.id);
    expect(run.world.spec!.bossId).toBe(HIDDEN_BOSS);
    expect(trace.bosses.slice(-2)).toEqual(['cheotdak', HIDDEN_BOSS]);
    // 어미를 넘기면 이긴 판
    winFight(run);
    playOut(run);
    const r = run.result!;
    expect(r.won).toBe(true);
    expect(r.killedBy).toBeNull();
    expect(r.bossKills.slice(-2)).toEqual(['cheotdak', HIDDEN_BOSS]);
    expect(r.counters.quietCheotdak).toBe(1);
    expect(r.counters[`boss:${HIDDEN_BOSS}`]).toBe(1);
  });

  it('깊은 판의 어미는 체력의 깊이 몫을 제곱근만 탄다 (판을 이긴 뒤의 싸움)', () => {
    const run = Run.create(config({ seed: 'eomi/deep', unlocked: [HIDDEN_BOSS], depth: 20 }), tracedHooks(() => true).hooks);
    toFinalBoss(run);
    const finalShare = specDepthHp(run.world.spec!);
    expect(finalShare).toBeGreaterThan(4);
    beat(run);
    expect(run.ackStory()).toBe(true);
    expect(run.world.spec!.bossId).toBe(HIDDEN_BOSS);
    expect(specDepthHp(run.world.spec!)).toBeCloseTo(Math.sqrt(finalShare), 9);
  });

  it('어미에게 져도 판은 이긴 판이고 killedBy 가 남는다', () => {
    const run = Run.create(config({ seed: 'eomi/b', unlocked: [HIDDEN_BOSS] }), { seenStory: () => true });
    toFinalBoss(run);
    beat(run);
    while (run.phase === 'story') run.ackStory();
    expect(run.world.spec!.bossId).toBe(HIDDEN_BOSS);
    const depth = run.depth;
    for (let i = 0; i < 30; i++) run.step([null]);
    const p = me(run);
    hurtPlayer(run.world, p, 99999, -1, HIDDEN_BOSS, p.x, p.y, null, true);
    for (let i = 0; i < 600 && run.phase === 'combat'; i++) run.step([null]);
    expect(run.phase).toBe('ended');
    const r = run.result!;
    expect(r.won).toBe(true);
    expect(r.killedBy).toBe(HIDDEN_BOSS);
    expect(r.counters.wins).toBe(1);
    expect(r.counters.dawns).toBeUndefined();
    expect(r.bossKills.at(-1)).toBe('cheotdak');
    // 첫닭 길목은 지나온 셈이다
    expect(depth).toBe(5 * 8 + 1);
  });

  it('첫닭이 울음을 다 울었으면 어미는 나오지 않고 판이 끝난다', () => {
    const run = Run.create(config({ seed: 'eomi/c', unlocked: [HIDDEN_BOSS] }), { seenStory: () => true });
    toFinalBoss(run);
    beat(run, true);
    playOut(run);
    expect(run.result!.won).toBe(true);
    expect(run.result!.bossKills.at(-1)).toBe('cheotdak');
    expect(run.map.nodes.some((n) => n.bossId === HIDDEN_BOSS)).toBe(false);
    expect(run.result!.counters.quietCheotdak).toBeUndefined();
  });

  it('어미가 풀리지 않았으면 조용한 첫닭은 세지만 길목은 붙지 않는다', () => {
    const run = Run.create(config({ seed: 'eomi/d' }), { seenStory: () => true });
    toFinalBoss(run);
    beat(run);
    playOut(run);
    expect(run.result!.won).toBe(true);
    expect(run.result!.counters.quietCheotdak).toBe(1);
    expect(run.map.nodes.some((n) => n.bossId === HIDDEN_BOSS)).toBe(false);
  });

  it('함께하기에서는 이야기꾼 없이 곧바로 어미 싸움이 선다', () => {
    const players = [
      { slot: 0, name: '하나', charId: 'r.char', local: true },
      { slot: 1, name: '둘', charId: 'r.char', local: true },
    ];
    const { hooks, trace } = tracedHooks(() => false);
    const run = Run.create(config({ seed: 'eomi/e', unlocked: [HIDDEN_BOSS], players }), hooks);
    toFinalBoss(run);
    const phases = trace.phases.length;
    // 싸움이 이어지므로 winFight 는 어미까지 넘긴다
    beat(run);
    expect(trace.phases.slice(phases)).not.toContain('story');
    expect(trace.phases.slice(phases)).not.toContain('offer');
    expect(trace.bosses.slice(-2)).toEqual(['cheotdak', HIDDEN_BOSS]);
    expect(run.result!.won).toBe(true);
    expect(run.result!.bossKills.slice(-2)).toEqual(['cheotdak', HIDDEN_BOSS]);
    expect(run.result!.counters.coopWins).toBe(1);
  });

  it('어미 싸움이 서면 그 앞의 이어하기를 남긴다: 되살리면 첫닭 길목에 서서 어미 길목만 고르고, 첫닭을 다시 넘지 않는다', () => {
    const { hooks, trace } = tracedHooks(() => true);
    const run = Run.create(config({ seed: 'eomi/save', unlocked: [HIDDEN_BOSS] }), hooks);
    toFinalBoss(run);
    const final = run.node!;
    // 여느 싸움 중에는 새로 남길 것이 없다(지난 길목 경계의 저장이 그대로다)
    expect(run.savePoint()).toBeNull();
    const saves = trace.saves;
    beat(run);
    while (run.phase === 'story') run.ackStory();
    expect(run.phase).toBe('combat');
    expect(run.world.spec!.bossId).toBe(HIDDEN_BOSS);
    expect(trace.saves).toBe(saves + 1);
    const spec = JSON.parse(JSON.stringify(run.world.spec)) as unknown;
    const saved = JSON.parse(JSON.stringify(run.savePoint())) as unknown;
    expect(saved).not.toBeNull();
    // 싸움이 흘러도 같은 것을 남긴다
    for (let i = 0; i < 120; i++) run.step([null]);
    expect(JSON.parse(JSON.stringify(run.savePoint()))).toEqual(saved);

    const back = Run.restore(saved, { seenStory: () => true });
    expect(back.phase).toBe('map');
    expect(back.node!.id).toBe(final.id);
    expect(back.choices().map((n) => n.bossId)).toEqual([HIDDEN_BOSS]);
    expect(back.bossKills.at(-1)).toBe('cheotdak');
    expect(back.counter('quietCheotdak')).toBe(1);
    expect(back.depth).toBe(run.depth);
    // 지도에서 다시 남겨도 같은 자리다
    expect(back.savePoint()).toEqual(back.serialize());
    expect(back.pickNode(back.choices()[0]!.id)).toBe(true);
    expect(back.phase).toBe('combat');
    expect(JSON.parse(JSON.stringify(back.world.spec))).toEqual(spec);

    winFight(run);
    playOut(run);
    winFight(back);
    playOut(back);
    const a = run.result!;
    const b = back.result!;
    expect(b.won).toBe(true);
    expect(b.bossKills).toEqual(a.bossKills);
    expect(b.counters.quietCheotdak).toBe(1);
    expect(b.counters['boss:cheotdak']).toBe(1);
    expect(b.counters[`boss:${HIDDEN_BOSS}`]).toBe(1);
    expect(back.depth).toBe(run.depth);
    expect([b.act, b.depth, b.feathers, b.eggs]).toEqual([a.act, a.depth, a.feathers, a.eggs]);
    // 판이 끝나면 남길 것이 없다
    expect(back.savePoint()).toBeNull();
  });

  it('끝없는 밤에는 첫닭도 어미도 지도에 서지 않는다', () => {
    const run = Run.create(config({ seed: 'eomi/f', mode: 'endless', unlocked: [HIDDEN_BOSS] }), { seenStory: () => true });
    playOut(run, 5 * 8 + 2);
    expect(run.result).toBeNull();
    expect(run.bossKills.indexOf('cheotdak')).toBe(-1);
    expect(run.bossKills.indexOf(HIDDEN_BOSS)).toBe(-1);
    run.abandon();
  });
});
