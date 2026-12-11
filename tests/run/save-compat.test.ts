/**
 * 판 저장의 꼴 2 (RUN_SAVE_VERSION 2): 지도 길목이 bossNext · eliteId · eventId 를 품는다.
 * 꼴 1 의 저장(그 필드가 없다)도 그대로 이어할 수 있어야 한다.
 */
import './_defs';
import { describe, expect, it } from 'vitest';
import { defineMutator } from '@/sim/registry';
import { RUN_SAVE_VERSION } from '@/sim/run';
import type { MapNode } from '@/sim/types';
import { config, Run, toMap, winFight } from './_defs';

const quiet = { seenStory: (): boolean => true };
defineMutator({ id: 'r.sc.double', kind: 'whim', bounty: 0, name: { ko: '둘' }, desc: { ko: '시험.' }, apply: (m) => void (m.flags.doubleBoss = true) });

type Saved = { v: number; map: { nodes: MapNode[] } };
const json = (run: Run): Saved => JSON.parse(JSON.stringify(run.serialize())) as Saved;

describe('판 저장 꼴', () => {
  it('지금 꼴은 2 이고, 미리 정한 정예 · 사건 · 둘째 우두머리가 저장을 오간다', () => {
    expect(RUN_SAVE_VERSION).toBe(2);
    const run = Run.create(config({ seed: 'save/v2', whims: ['r.sc.double'] }), quiet);
    const saved = json(run);
    expect(saved.v).toBe(2);
    const nodes = saved.map.nodes;
    expect(nodes.some((n) => n.eliteId !== undefined || n.eventId !== undefined)).toBe(true);
    expect(nodes.find((n) => n.kind === 'boss')!.bossNext).toBeDefined();
    const back = Run.restore(saved, quiet);
    expect(back.map.nodes).toEqual(run.map.nodes);
    expect(back.serialize()).toEqual(run.serialize());
  });

  it('꼴 1 의 저장(새 필드 없음)도 이어할 수 있고, 그 판은 길목에 들어설 때 정한다', () => {
    const run = Run.create(config({ seed: 'save/v1' }), quiet);
    run.pickNode(run.choices()[0].id);
    winFight(run);
    toMap(run);
    const old = json(run);
    old.v = 1;
    for (const n of old.map.nodes) {
      delete n.bossNext;
      delete n.eliteId;
      delete n.eventId;
    }
    const back = Run.restore(old, quiet);
    expect(back.phase).toBe('map');
    expect(back.depth).toBe(run.depth);
    // 정해 둔 것이 없어도 사냥은 그 경의 정예를, 사건은 그 경의 사건을 연다
    const hunt = back.choices().find((n) => n.kind === 'hunt');
    if (hunt !== undefined) {
      back.pickNode(hunt.id);
      expect(back.world.spec!.eliteId).toBe('r.elite');
    } else {
      const next = back.choices()[0]!;
      expect(back.pickNode(next.id)).toBe(true);
    }
  });

  it('없는 정예 · 사건 · 우두머리를 가리키는 길목은 그 필드만 떨어뜨리고 이어한다', () => {
    const run = Run.create(config({ seed: 'save/stale', whims: ['r.sc.double'] }), quiet);
    const saved = json(run);
    for (const n of saved.map.nodes) {
      if (n.kind === 'hunt') n.eliteId = '없는 닭';
      if (n.kind === 'event') n.eventId = '없는 사건';
      if (n.kind === 'boss') n.bossNext = '없는 우두머리';
    }
    const back = Run.restore(saved, quiet);
    for (const n of back.map.nodes) {
      expect(n.eliteId).toBeUndefined();
      expect(n.eventId).toBeUndefined();
      expect(n.bossNext).toBeUndefined();
    }
  });

  it('모르는 꼴은 거절한다', () => {
    const saved = json(Run.create(config(), quiet));
    saved.v = 3;
    expect(() => Run.restore(saved, quiet)).toThrow(/저장 꼴/);
  });
});
