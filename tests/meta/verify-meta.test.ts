/**
 * 굴 쪽 검증: 바뀌기 전에 남긴 저장에서도 새 카운터(max:roster · max:setKinds)가 서고 그 업적이 거둬지는지,
 * 오늘 밤의 변덕이 사람이 고른 것과 상관없이 날짜로만 정해지는지.
 */
import { describe, expect, it } from 'vitest';
import { dailyWhims, freshSave, SAVE_KEY } from '@/meta';
import type { SaveData } from '@/meta';
import { defineAchievement, defineMutator } from '@/sim/registry';
import { FakeStorage, rig } from './fixtures';

const ROSTER = defineAchievement({
  id: 't.v.roster',
  name: { ko: '두 손님' },
  desc: { ko: '밤손님 둘로 이긴다.' },
  goal: { counter: 'max:roster', gte: 2 },
});
const SETS = defineAchievement({
  id: 't.v.sets',
  name: { ko: '두 족보' },
  desc: { ko: '족보 둘을 맞춘다.' },
  goal: { counter: 'max:setKinds', gte: 2 },
});
defineMutator({ id: 't.v.hard', kind: 'whim', bounty: 0.2, unlock: ROSTER.id, name: { ko: '어려움' }, desc: { ko: '시험.' }, apply: () => {} });
defineMutator({ id: 't.v.side', kind: 'whim', bounty: 0, name: { ko: '비킴' }, desc: { ko: '시험.' }, apply: () => {} });

function seeded(over: Partial<SaveData>): ReturnType<typeof rig> {
  const storage = new FakeStorage();
  storage.data.set(SAVE_KEY, JSON.stringify({ ...freshSave(1), ...over }));
  return rig({ storage });
}

describe('바뀌기 전의 굴 저장', () => {
  it('이미 둘을 이겨 본 저장은 불러오자마자 max:roster 가 서고 그 업적을 거둔다', () => {
    const won = { xp: 500, level: 3, runs: 4, wins: 1, bestDepth: 0 };
    const { meta } = seeded({ mastery: { 't.jok': won, 't.yeou': won } });
    expect(meta.save.value.counters['max:roster']).toBe(2);
    expect(meta.save.value.achievements[ROSTER.id]).toBeDefined();
  });

  it('이미 맞춘 족보가 둘인 저장은 불러오자마자 max:setKinds 가 선다', () => {
    const { meta } = seeded({ counters: { 'set:a': 3, 'set:b': 1, 'set:c': 0 } });
    expect(meta.save.value.counters['max:setKinds']).toBe(2);
    expect(meta.save.value.achievements[SETS.id]).toBeDefined();
  });
});

describe('오늘 밤의 변덕', () => {
  it('사람이 무엇을 골라 보내든 그날의 씨앗이 정한 것만 싣는다', () => {
    const { meta } = rig();
    const seed = 'daily-2026-12-11';
    const a = meta.buildRunConfig({ charId: 't.jok', depth: 0, whims: ['t.v.side', 't.whim'], mode: 'daily', seed });
    const b = meta.buildRunConfig({ charId: 't.jok', depth: 0, whims: [], mode: 'daily', seed });
    expect(a.whims).toEqual(dailyWhims(seed));
    expect(b.whims).toEqual(a.whims);
  });
});
