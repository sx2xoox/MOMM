/**
 * 연출 이벤트 → 소리. 빠진 이벤트가 없는지, 가리키는 소리가 모두 있는지.
 */
import { describe, expect, it } from 'vitest';
import { audio } from '@/audio';
import { DEFAULT_SHOT, FX_SOUND, FxMemory, GRAIN_CHAIN, GRAIN_LADDER, GrainLadder, HARD_HIT, HitScale, ITEM_SOUND, UI_SOUND, fxToPlay, spawnVoice } from '@/audio/fx';
import { findSound, soundNames } from '@/audio/registry';
import '@/audio/sounds';
import { CORE_FX } from '@/sim/types';
import type { FxEvent } from '@/sim/types';

/** docs/plan/roster.md 의 연장 24가지 */
const WEAPONS = [
  'saechong', 'hwal', 'ttakchong', 'hwaseung', 'buchae', 'bangul', 'yeopjeon', 'solip',
  'dokkaebibul', 'buk', 'meokmul', 'godeureum', 'banditbul', 'horibyeong', 'dambaetdae', 'busitdol',
  'tteokme', 'nat', 'geomungo', 'dadeumi', 'malttuk', 'kkwaenggwari', 'yeouguseul', 'deungjan',
];
/** 화면이 부르는 소리 이름(src/ui/sound.ts 의 UiSound) */
const UI_NAMES = ['tap', 'stamp', 'page', 'toggle', 'deny', 'focus'];

const known = (name: string): boolean => findSound(name) !== undefined;
const ev = (kind: string, extra: Partial<FxEvent> = {}): FxEvent => ({ kind, x: 0, y: 0, ...extra });
const play = (e: FxEvent, memory = new FxMemory(), t = 0): ReturnType<typeof fxToPlay> => fxToPlay(e, known, memory, t);

describe('FX_SOUND', () => {
  it('CORE_FX 를 빠짐없이 덮는다', () => {
    for (const kind of CORE_FX) expect(FX_SOUND[kind], kind).not.toBeUndefined();
    expect(Object.keys(FX_SOUND).sort()).toEqual([...CORE_FX].sort());
  });

  it('가리키는 소리가 모두 등록돼 있다', () => {
    for (const [kind, name] of Object.entries(FX_SOUND)) if (name !== null) expect(known(name), `${kind} → ${name}`).toBe(true);
    for (const [kind, name] of Object.entries(ITEM_SOUND)) expect(known(name), `${kind} → ${name}`).toBe(true);
    expect(known(DEFAULT_SHOT)).toBe(true);
  });

  it('조용한 것은 그림뿐인 연출이다', () => {
    const silent = Object.entries(FX_SOUND).filter(([, v]) => v === null).map(([k]) => k).sort();
    expect(silent).toEqual(['beam', 'dashEnd', 'dust', 'ember', 'feathers', 'flash', 'ink', 'leaf', 'muzzle', 'ring', 'sfx', 'shake', 'snow', 'spark', 'text']);
    for (const kind of silent) if (kind !== 'sfx') expect(play(ev(kind))).toBeNull();
  });

  it('화면 소리 이름이 모두 이어져 있다', () => {
    expect(Object.keys(UI_SOUND).sort()).toEqual([...UI_NAMES].sort());
    for (const name of UI_NAMES) expect(known(UI_SOUND[name]!), name).toBe(true);
  });
});

describe('소리 묶음', () => {
  it('연장 24가지에 제 발사음이 있다', () => {
    for (const id of WEAPONS) expect(known(id), id).toBe(true);
  });

  it('약속한 소리가 모두 있다', () => {
    const want = [
      'cluck', 'cheep', 'squawk', 'bawk_big', 'crow_charge', 'crow_full', 'crow_cut',
      'hit_soft', 'hit_hard', 'crit', 'explode_small', 'explode', 'explode_big',
      'pickup_grain', 'pickup_coin', 'pickup_persimmon', 'chest',
      'dash', 'hurt', 'downed', 'revive', 'levelup',
      'ui_move', 'ui_ok', 'ui_back', 'ui_stamp', 'ui_page', 'ui_deny',
      'boss_intro', 'boss_phase', 'boss_down', 'dawn', 'win',
      'jg_kung', 'jg_deok', 'buk_dung', 'kk_gaeng', 'jing',
    ];
    for (const name of want) expect(known(name), name).toBe(true);
    expect(soundNames().length).toBeGreaterThanOrEqual(70);
  });

  it('이름은 영문 소문자·숫자·밑줄', () => {
    for (const name of soundNames()) expect(name).toMatch(/^[a-z][a-z0-9_]*$/);
  });
});

describe('fxToPlay', () => {
  it('기본은 표대로', () => {
    expect(play(ev('crit'))).toMatchObject({ name: 'crit' });
    expect(play(ev('bossIntro'))).toEqual({ name: 'boss_intro', vol: 1, pitch: 1 });
    expect(play(ev('crowRelease'))).toMatchObject({ name: 'crow_full' });
    expect(play(ev('shell'))).toMatchObject({ name: 'egg_crack' });
  });

  it('모르는 연출은 조용하다', () => {
    expect(play(ev('someNewFx'))).toBeNull();
    expect(play(ev('toString'))).toBeNull();
  });

  it('맞는 소리: 요즘 피해보다 유난히 큰 한 방은 묵직한 소리로', () => {
    expect(play(ev('hit', { n: 8 }))!.name).toBe('hit_soft');
    expect(play(ev('hit'))!.name).toBe('hit_soft');
    const hard = play(ev('hit', { n: 120 }))!;
    expect(hard.name).toBe('hit_hard');
    expect(hard.pitch).toBeLessThan(1.08);
    expect(play(ev('hit', { n: 9999 }))!.vol).toBeLessThanOrEqual(1.15);
  });

  it('피해 숫자가 자라면 기준도 따라 자란다', () => {
    const memory = new FxMemory();
    // 밤이 깊어 한 방이 300쯤 되는 때
    for (let i = 0; i < 300; i++) play(ev('hit', { n: 280 + (i % 5) * 10 }), memory);
    expect(play(ev('hit', { n: 320 }), memory)!.name).toBe('hit_soft');
    expect(play(ev('hit', { n: 900 }), memory)!.name).toBe('hit_hard');
    const scale = new HitScale();
    expect(scale.weigh(10)).toBeCloseTo(1, 6);
    expect(scale.weigh(0)).toBe(1);
    expect(scale.weigh(10 * HARD_HIT + 1)).toBeGreaterThan(HARD_HIT);
  });

  it('울음을 모으는 소리: 모으는 시간을 알면 거기에 맞춘다', () => {
    expect(play(ev('crowCharge'))).toEqual({ name: 'crow_charge', vol: 1, pitch: 1 });
    expect(play(ev('crowCharge', { n: 4 }))!.pitch).toBeLessThan(1);
    expect(play(ev('crowCharge', { n: 1.25 }))!.pitch).toBeCloseTo(1.6, 6);
    expect(play(ev('crowCharge', { n: 60 }))!.pitch).toBeCloseTo(0.6, 6);
  });

  it('등장한 닭의 소리는 크기를 따른다', () => {
    expect(spawnVoice(0.5)).toBe('cheep');
    expect(spawnVoice(1)).toBe('cluck');
    expect(spawnVoice(2.4)).toBe('bawk_big');
    for (const s of [0.5, 1, 2.4]) expect(known(spawnVoice(s))).toBe(true);
  });

  it('터지는 소리: 크기에 따라 셋 중 하나', () => {
    expect(play(ev('explode', { s: 50 }))!.name).toBe('explode_small');
    expect(play(ev('explode', { s: 120 }))!.name).toBe('explode');
    expect(play(ev('explode'))!.name).toBe('explode');
    expect(play(ev('explode', { s: 260 }))!.name).toBe('explode_big');
    // 클수록 낮다
    expect(play(ev('explode', { s: 190 }))!.pitch).toBeLessThan(play(ev('explode', { s: 90 }))!.pitch);
  });

  it('큰 닭은 낮게 쓰러진다', () => {
    expect(play(ev('kill', { s: 1.8 }))!.pitch).toBeLessThan(play(ev('kill', { s: 0.8 }))!.pitch);
  });

  it('주운 것의 종류에 따라 다른 소리', () => {
    expect(play(ev('pickupItem', { str: 'heal' }))!.name).toBe('pickup_persimmon');
    expect(play(ev('pickupItem', { str: 'magnet' }))!.name).toBe('pickup_yeot');
    expect(play(ev('pickupItem', { str: 'bomb' }))!.name).toBe('pickup_firecracker');
    expect(play(ev('pickupItem', { str: 'relic' }))!.name).toBe('pickup_item');
    expect(play(ev('pickupItem'))!.name).toBe('pickup_item');
  });

  it('sfx: 이름이 곧 소리. 제 소리가 없는 연장은 기본 발사음으로', () => {
    expect(play(ev('sfx', { str: 'hwal', id: 0 }))).toEqual({ name: 'hwal', vol: 1, pitch: 1 });
    expect(play(ev('sfx', { str: 'crow_full' }))!.name).toBe('crow_full');
    expect(play(ev('sfx', { str: 'new_weapon_without_sound', id: 2 }))!.name).toBe(DEFAULT_SHOT);
    expect(play(ev('sfx', { str: 'no_such_sound' }))).toBeNull();
    expect(play(ev('sfx'))).toBeNull();
  });

  it('모든 CORE_FX: 내놓는 소리는 등록돼 있고 크기·높이가 범위 안이다', () => {
    for (const kind of CORE_FX) {
      for (const extra of [{}, { n: 1 }, { n: 500, s: 3 }, { s: 0.2 }, { s: 400 }, { str: 'heal' }]) {
        const p = play(ev(kind, extra));
        if (!p) continue;
        expect(known(p.name), `${kind} → ${p.name}`).toBe(true);
        expect(p.vol).toBeGreaterThan(0.4);
        expect(p.vol).toBeLessThanOrEqual(1.25);
        expect(p.pitch).toBeGreaterThanOrEqual(0.6);
        expect(p.pitch).toBeLessThanOrEqual(4.01);
      }
    }
  });
});

describe('낟알 계단', () => {
  it('연달아 주우면 한 음씩 올라가고, 쉬면 처음으로 돌아간다', () => {
    const ladder = new GrainLadder();
    const semis = (ratio: number): number => Math.round(12 * Math.log2(ratio));
    const got: number[] = [];
    for (let i = 0; i < 5; i++) got.push(semis(ladder.next(i * 0.1)));
    expect(got).toEqual(GRAIN_LADDER.slice(0, 5));
    expect(semis(ladder.next(0.4 + GRAIN_CHAIN + 0.01))).toBe(0);
  });

  it('계단 끝에서 멈춘다', () => {
    const ladder = new GrainLadder();
    let last = 1;
    for (let i = 0; i < 40; i++) last = ladder.next(i * 0.05);
    expect(Math.round(12 * Math.log2(last))).toBe(GRAIN_LADDER[GRAIN_LADDER.length - 1]);
  });

  it('pickupXp 가 계단을 탄다', () => {
    const memory = new FxMemory();
    const a = play(ev('pickupXp'), memory, 1)!;
    const b = play(ev('pickupXp'), memory, 1.1)!;
    expect(a).toMatchObject({ name: 'pickup_grain', pitch: 1 });
    expect(b.pitch).toBeGreaterThan(1.1);
  });

  it('시계가 되감겨도(새 판) 처음부터', () => {
    const ladder = new GrainLadder();
    ladder.next(100);
    ladder.next(100.1);
    expect(ladder.next(3)).toBe(1);
  });
});

describe('소리 낼 수 없는 환경(Node)', () => {
  it('모든 부름이 조용히 지나간다', () => {
    expect(() => {
      audio.unlock();
      audio.unlock();
      audio.setVolumes(0.5, 0.5, 0.5);
      audio.play('hit_soft', { x: 10, y: 10, vol: 0.5, pitch: 1.2 });
      audio.play('no_such_sound');
      audio.playFx(ev('hit', { n: 10 }));
      audio.playFx(ev('sfx', { str: 'nope' }));
      audio.setListener(5, 5);
      audio.music({ scene: 'combat', intensity: 0.7, jangdan: 2 });
      audio.duck(0.5, 1);
      audio.suspend();
      audio.resume();
    }).not.toThrow();
    expect(audio.unlocked).toBe(false);
  });

  it('소리 이름은 문이 열리기 전에도 알 수 있다', () => {
    const names = audio.names();
    expect(names.length).toBeGreaterThanOrEqual(70);
    expect(names).toContain('crow_full');
    expect([...names].sort()).toEqual(names);
  });
});
