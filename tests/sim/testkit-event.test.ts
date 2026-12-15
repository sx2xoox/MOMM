/**
 * testkit.openEvent: 사건 id 를 골라 연다. 판 시험의 콘텐츠(tests/run/_defs.ts)로 판을 세운다.
 */
import { describe, expect, it } from 'vitest';
import { openEvent, openEventNode } from '@/sim/testkit';
import { config, Run } from '../run/_defs';

function mapRun(): Run {
  const run = Run.create(config({ seed: 'testkit-event' }), { seenStory: () => true });
  expect(run.phase).toBe('map');
  return run;
}

describe('testkit.openEvent', () => {
  it('고른 사건이 열리고, 이 판에서 나온 사건으로 적힌다', () => {
    const run = mapRun();
    openEvent(run, 'r.dice');
    const offer = run.offer;
    expect(offer !== null && offer.kind === 'event' ? offer.eventId : null).toBe('r.dice');
    const seen = (run as unknown as { seenEvents: Set<string> }).seenEvents;
    expect([...seen]).toEqual(['r.dice']);
  });

  it('지금 경에 나올 수 없는 사건이나 없는 사건이면 던진다', () => {
    expect(() => openEvent(mapRun(), 'r.late')).toThrow(/r\.late/);
    expect(() => openEvent(mapRun(), 'r.nothing')).toThrow();
  });

  it('openEventNode 는 그대로 판이 고른 사건을 연다', () => {
    const run = mapRun();
    const id = openEventNode(run);
    expect(id).not.toBeNull();
    expect(id).not.toBe('r.late');
  });
});
