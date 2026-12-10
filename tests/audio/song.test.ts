/**
 * 노래: 장면이 어떤 뼈대를 받고, 거셈에 따라 층이 어떻게 쌓이는지.
 */
import { describe, expect, it } from 'vitest';
import type { MusicScene } from '@/audio/api';
import { JANGDAN } from '@/audio/music/jangdan';
import { Song, layerAmount, specFor } from '@/audio/music/song';
import type { NoteEvent } from '@/audio/music/song';

const song = (scene: MusicScene, extra: { jangdan?: number; theme?: number } = {}): Song => new Song(specFor({ scene, ...extra })!);
const cycles = (s: Song, intensity: number, n = 8): NoteEvent[] => Array.from({ length: n }, (_, i) => s.cycle(i, intensity)).flat();
const sounds = (ev: NoteEvent[]): Set<string> => new Set(ev.map((e) => e.sound));

describe('장면의 뼈대', () => {
  it('고요와 날 밝음에는 노래가 없다', () => {
    expect(specFor({ scene: 'silence' })).toBeNull();
    expect(specFor({ scene: 'dawn' })).toBeNull();
  });

  it('싸움은 마당의 장단을 따르고, 우두머리는 휘모리다', () => {
    for (let id = 0; id < 5; id++) expect(specFor({ scene: 'combat', jangdan: id })!.jangdan.id).toBe(id);
    for (let theme = 0; theme < 4; theme++) expect(specFor({ scene: 'boss', theme, jangdan: 0 })!.jangdan.key).toBe('hwimori');
    expect(specFor({ scene: 'win' })!.jangdan.key).toBe('semachi');
    expect(specFor({ scene: 'hub' })!.jangdan.key).toBe('gutgeori');
    expect(specFor({ scene: 'title' })!.jangdan.key).toBe('gutgeori');
  });

  it('노래가 달라져야 할 때만 열쇠가 달라진다', () => {
    const key = (scene: MusicScene, jangdan?: number, theme?: number, intensity?: number): string =>
      specFor({ scene, jangdan, theme, intensity })!.key;
    expect(key('combat', 1, 0, 0.1)).toBe(key('combat', 1, 0, 0.9));
    expect(key('combat', 1)).not.toBe(key('combat', 2));
    expect(new Set([0, 1, 2, 3].map((t) => key('boss', undefined, t))).size).toBe(4);
    // 변주 번호가 범위를 벗어나면 끝 값으로
    expect(key('boss', undefined, 9)).toBe(key('boss', undefined, 3));
    expect(key('boss', undefined, -2)).toBe(key('boss', undefined, 0));
  });

  it('우두머리 변주는 조나 본청이 서로 다르다', () => {
    const looks = [0, 1, 2, 3].map((theme) => {
      const s = specFor({ scene: 'boss', theme })!;
      return `${s.mode.key}:${s.tonic}`;
    });
    expect(new Set(looks).size).toBe(4);
  });

  it('밤을 지킨 노래는 네 장단 뒤 굴로 넘어간다', () => {
    const s = specFor({ scene: 'win' })!;
    expect(s.cycles).toBe(4);
    expect(s.next).toBe('hub');
  });
});

describe('층', () => {
  it('layerAmount: 없는 층은 0, 늘 있는 층은 1, 문턱에서 부드럽게 들어온다', () => {
    expect(layerAmount(null, 1)).toBe(0);
    expect(layerAmount(0, 0)).toBe(1);
    expect(layerAmount(0.5, 0.3)).toBe(0);
    expect(layerAmount(0.5, 0.7)).toBe(1);
    const mid = layerAmount(0.5, 0.5);
    expect(mid).toBeGreaterThan(0.2);
    expect(mid).toBeLessThan(0.8);
    let prev = 0;
    for (let i = 0; i <= 1.0001; i += 0.02) {
      const v = layerAmount(0.5, i);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });

  it('싸움: 장구 → +북 → +꽹과리 → +줄', () => {
    for (let id = 0; id < 5; id++) {
      const s = song('combat', { jangdan: id });
      const at = (i: number): Set<string> => sounds(cycles(s, i));
      const has = (set: Set<string>, prefix: string): boolean => [...set].some((n) => n.startsWith(prefix));
      const calm = at(0);
      expect(has(calm, 'jg_')).toBe(true);
      expect(has(calm, 'buk_') || has(calm, 'kk_') || calm.has('zither') || calm.has('jing')).toBe(false);
      const stir = at(0.4);
      expect(has(stir, 'buk_')).toBe(true);
      expect(has(stir, 'kk_') || stir.has('zither')).toBe(false);
      const hot = at(0.65);
      expect(has(hot, 'kk_')).toBe(true);
      expect(hot.has('jing')).toBe(true);
      expect(hot.has('zither')).toBe(false);
      const full = at(1);
      expect(full.has('zither')).toBe(true);
    }
  });

  it('거셀수록 음이 많고 빠르다', () => {
    for (let id = 0; id < 5; id++) {
      const s = song('combat', { jangdan: id });
      const n = [0, 0.25, 0.5, 0.75, 1].map((i) => cycles(s, i).length);
      for (let k = 1; k < n.length; k++) expect(n[k], `${JANGDAN[id]!.name} ${k}`).toBeGreaterThanOrEqual(n[k - 1]!);
      expect(n[4]).toBeGreaterThan(n[0]! * 2);
      expect(s.ppm(1)).toBeGreaterThan(s.ppm(0));
      expect(s.ppm(0.5)).toBeCloseTo((s.ppm(0) + s.ppm(1)) / 2, 6);
      expect(s.ppm(7)).toBe(s.ppm(1));
    }
  });

  it('우두머리는 처음부터 모든 층이 있다', () => {
    const got = sounds(cycles(song('boss'), 0));
    for (const name of ['jg_kung', 'jg_deok', 'buk_dung', 'kk_gaeng', 'jing', 'zither', 'flute']) expect(got.has(name), name).toBe(true);
  });

  it('첫 화면은 피리와 징뿐, 길목은 장구뿐', () => {
    expect([...sounds(cycles(song('title'), 0))].sort()).toEqual(['flute', 'jing_soft']);
    const map = sounds(cycles(song('map', { jangdan: 3 }), 0));
    expect([...map].every((n) => n.startsWith('jg_'))).toBe(true);
  });
});

describe('한 장단', () => {
  it('같은 장단은 언제 만들어도 같다(씨앗)', () => {
    const a = song('combat', { jangdan: 1 });
    const b = song('combat', { jangdan: 1 });
    for (const i of [0, 3, 7, 12]) expect(a.cycle(i, 0.8)).toEqual(b.cycle(i, 0.8));
    expect(song('boss', { theme: 2 }).cycle(5, 1)).toEqual(song('boss', { theme: 2 }).cycle(5, 1));
  });

  it('첫 장단은 기본형이다 — 무슨 장단인지 먼저 들려준다', () => {
    for (let id = 0; id < 5; id++) {
      const j = JANGDAN[id]!;
      const first = song('combat', { jangdan: id }).cycle(0, 0);
      const kung = first.filter((e) => e.sound === 'jg_kung').map((e) => e.p);
      const want = j.janggu[0]!.filter((h) => h.s === 'deong' || h.s === 'kung').map((h) => h.p);
      expect(kung, j.name).toEqual(want);
      // 덩: 궁편과 채편이 같은 자리에서 함께
      expect(first.some((e) => e.sound === 'jg_deok' && e.p === 0)).toBe(true);
    }
  });

  it('네 장단마다 맺는 가락이 온다', () => {
    const j = JANGDAN[1]!;
    const s = song('combat', { jangdan: 1 });
    const kung = (index: number): number[] => s.cycle(index, 0).filter((e) => e.sound === 'jg_kung').map((e) => e.p);
    const fill = j.fill.filter((h) => h.s === 'deong' || h.s === 'kung').map((h) => h.p);
    expect(kung(3)).toEqual(fill);
    expect(kung(7)).toEqual(fill);
  });

  it('모든 음: 자리는 장단 안, 세기와 좌우는 범위 안, 가락은 길이와 높이가 있다', () => {
    const all: [MusicScene, { jangdan?: number; theme?: number }][] = [
      ['title', {}],
      ['hub', {}],
      ['map', { jangdan: 0 }],
      ['win', {}],
      ...[0, 1, 2, 3, 4].map((jangdan): [MusicScene, { jangdan: number }] => ['combat', { jangdan }]),
      ...[0, 1, 2, 3].map((theme): [MusicScene, { theme: number }] => ['boss', { theme }]),
    ];
    for (const [scene, extra] of all) {
      const s = song(scene, extra);
      for (const e of cycles(s, 1, 16)) {
        const tag = `${scene} ${e.sound}`;
        expect(e.p, tag).toBeGreaterThanOrEqual(0);
        expect(e.p, tag).toBeLessThan(s.spec.jangdan.pulses);
        expect(e.vel, tag).toBeGreaterThan(0);
        expect(e.vel, tag).toBeLessThanOrEqual(1.5);
        expect(Math.abs(e.pan), tag).toBeLessThanOrEqual(1);
        expect(Math.abs(e.shift), tag).toBeLessThan(0.08);
        if (e.midi > 0) {
          expect(['zither', 'flute'], tag).toContain(e.sound);
          expect(e.len, tag).toBeGreaterThan(0);
          expect(e.midi, tag).toBeGreaterThanOrEqual(36);
          expect(e.midi, tag).toBeLessThanOrEqual(96);
        } else {
          expect(e.len, tag).toBe(0);
        }
      }
    }
  });

  it('가락은 조의 음만 쓴다', () => {
    for (const [scene, extra] of [['hub', {}], ['title', {}], ['boss', { theme: 1 }], ['combat', { jangdan: 0 }]] as const) {
      const s = song(scene, extra);
      const allowed = new Set(s.spec.mode.degrees.map((d) => d.semi));
      for (const e of cycles(s, 1, 16)) {
        if (e.midi > 0) expect(allowed.has((((e.midi - s.spec.tonic) % 12) + 12) % 12), `${scene} ${e.midi}`).toBe(true);
      }
    }
  });
});
