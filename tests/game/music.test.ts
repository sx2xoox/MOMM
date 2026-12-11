/**
 * 판의 음악: 국면 → 장면, 싸움의 거셈은 천천히 따라가고, 바뀐 것이 있을 때만 보낸다.
 */
import { describe, expect, it } from 'vitest';
import { MusicDirector, rawIntensity, sceneOf, type MusicInput } from '@/game/music';
import type { MusicState } from '@/audio/api';

const calm: MusicInput = { phase: 'combat', won: false, boss: false, theme: 0, jangdan: 2, live: 0, hp: 1, dawn: 0 };

describe('판의 음악', () => {
  it('국면마다 장면이 정해진다', () => {
    expect(sceneOf({ phase: 'map', won: false, boss: false })).toBe('map');
    expect(sceneOf({ phase: 'offer', won: false, boss: false })).toBe('map');
    expect(sceneOf({ phase: 'combat', won: false, boss: false })).toBe('combat');
    expect(sceneOf({ phase: 'levelup', won: false, boss: true })).toBe('boss');
    expect(sceneOf({ phase: 'ended', won: true, boss: false })).toBe('win');
    expect(sceneOf({ phase: 'ended', won: false, boss: false })).toBe('dawn');
  });

  it('닭이 많을수록, 체력이 적을수록, 새벽이 찰수록 거세진다', () => {
    const a = rawIntensity(calm);
    const crowd = rawIntensity({ ...calm, live: 70 });
    const hurt = rawIntensity({ ...calm, hp: 0.1 });
    const dawn = rawIntensity({ ...calm, dawn: 1 });
    expect(crowd).toBeGreaterThan(a);
    expect(hurt).toBeGreaterThan(a);
    expect(dawn).toBeGreaterThan(a);
    expect(rawIntensity({ ...calm, live: 500, hp: 0, dawn: 1, boss: true })).toBe(1);
    expect(rawIntensity({ ...calm, boss: true })).toBeGreaterThan(a);
  });

  it('바뀐 것이 있을 때만 보내고, 거셈은 천천히 오른다', () => {
    const sent: MusicState[] = [];
    const m = new MusicDirector((s) => sent.push(s));
    m.update({ ...calm, phase: 'map' }, 0.1);
    m.update({ ...calm, phase: 'map' }, 0.1);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ scene: 'map', intensity: 0, jangdan: 2 });
    m.update({ ...calm, live: 70, hp: 0.2 }, 0.1);
    expect(sent.at(-1)!.scene).toBe('combat');
    expect(sent.at(-1)!.intensity!).toBeLessThan(0.2);
    for (let i = 0; i < 100; i++) m.update({ ...calm, live: 70, hp: 0.2 }, 0.1);
    expect(sent.at(-1)!.intensity!).toBeGreaterThan(0.7);
    // 0.05 단위로 끊어 보낸다: 열 번 남짓 보내고 만다
    expect(sent.length).toBeLessThan(25);
    m.reset();
    expect(m.current).toBeNull();
  });

  it('장단이나 변주가 바뀌면 곧바로 보낸다', () => {
    const sent: MusicState[] = [];
    const m = new MusicDirector((s) => sent.push(s));
    m.update(calm, 0.1);
    m.update({ ...calm, jangdan: 3 }, 0.1);
    m.update({ ...calm, jangdan: 3, boss: true, theme: 2 }, 0.1);
    expect(sent.map((s) => [s.scene, s.jangdan, s.theme])).toEqual([
      ['combat', 2, 0],
      ['combat', 3, 0],
      ['boss', 3, 2],
    ]);
  });
});
