import { describe, expect, it } from 'vitest';
import { getLang } from '@/i18n';
import { DEFAULT_KEYS, GAME_ACTIONS, SAVE_KEY, defaultSettings } from '@/meta';
import type { SaveData, Settings } from '@/meta';
import { rig } from './fixtures';

describe('기본 설정', () => {
  it('처음 값', () => {
    expect(rig().meta.save.value.settings).toEqual({
      lang: 'ko',
      master: 0.8,
      music: 0.6,
      sfx: 0.8,
      shake: 0.8,
      reduceFlash: false,
      damageNumbers: true,
      autoAim: false,
      autoFire: false,
      boldBullets: false,
      uiScale: 1,
      showTimer: true,
      keys: {
        up: ['KeyW', 'ArrowUp'],
        down: ['KeyS', 'ArrowDown'],
        left: ['KeyA', 'ArrowLeft'],
        right: ['KeyD', 'ArrowRight'],
        fire: ['Mouse0', 'KeyJ'],
        dash: ['Space', 'Mouse2', 'ShiftLeft'],
        skill: ['KeyQ', 'KeyE'],
        interact: ['KeyF'],
        pause: ['Escape', 'KeyP'],
        detail: ['Tab'],
      },
      nickname: '밤손님',
      seenGuide: false,
    } satisfies Settings);
  });

  it('동작마다 키가 있고, 기본 배정은 서로 겹치지 않는다', () => {
    const all = GAME_ACTIONS.flatMap((a) => DEFAULT_KEYS[a]);
    expect(GAME_ACTIONS).toHaveLength(10);
    for (const action of GAME_ACTIONS) expect(DEFAULT_KEYS[action].length).toBeGreaterThan(0);
    expect(new Set(all).size).toBe(all.length);
  });

  it('기본값은 부를 때마다 새로 만든다 (서로 물들지 않는다)', () => {
    const a = defaultSettings();
    a.keys.fire.push('KeyX');
    a.master = 0;
    expect(defaultSettings().keys.fire).toEqual(['Mouse0', 'KeyJ']);
    expect(rig().meta.save.value.settings.master).toBe(0.8);
  });
});

describe('설정 바꾸기', () => {
  it('준 것만 바뀌고 저장된다', () => {
    const { meta, storage } = rig();
    meta.setSettings({ music: 0.2, autoAim: true });
    expect(meta.save.value.settings).toMatchObject({ music: 0.2, autoAim: true, master: 0.8, sfx: 0.8, autoFire: false });
    meta.flush();
    expect((JSON.parse(storage.data.get(SAVE_KEY)!) as SaveData).settings).toMatchObject({ music: 0.2, autoAim: true });
  });

  it('범위를 벗어난 값은 범위 안으로 당긴다', () => {
    const { meta } = rig();
    meta.setSettings({ master: 4, music: -1, sfx: 0.33, shake: 1.0001, uiScale: 9 });
    expect(meta.save.value.settings).toMatchObject({ master: 1, music: 0, sfx: 0.33, shake: 1, uiScale: 1.3 });
    meta.setSettings({ uiScale: 0.2 });
    expect(meta.save.value.settings.uiScale).toBe(0.85);
    meta.setSettings({ uiScale: 1.123456 });
    expect(meta.save.value.settings.uiScale).toBe(1.12);
  });

  it('꼴이 틀린 값은 무시한다', () => {
    const { meta } = rig();
    const before = meta.save.value;
    meta.setSettings({
      master: Number.NaN,
      music: '0.5',
      reduceFlash: 1,
      lang: 'fr',
      uiScale: null,
      nickname: 12,
      keys: 'wasd',
      unknown: true,
    } as unknown as Partial<Settings>);
    expect(meta.save.value).toBe(before);
  });

  it('키 배정은 동작별로 바뀐다', () => {
    const { meta } = rig();
    meta.setSettings({ keys: { fire: ['KeyK', 'KeyK', 'Mouse0'], interact: [] } as unknown as Settings['keys'] });
    const keys = meta.save.value.settings.keys;
    expect(keys.fire).toEqual(['KeyK', 'Mouse0']);
    expect(keys.interact).toEqual([]);
    expect(keys.up).toEqual(['KeyW', 'ArrowUp']);
    expect(keys.dash).toEqual(['Space', 'Mouse2', 'ShiftLeft']);

    // 한 동작에 넷까지. 키 이름이 아닌 것은 버린다
    meta.setSettings({
      keys: { ...keys, dash: ['KeyA', 'KeyB', 'KeyC', 'KeyD', 'KeyE', '<script>', ''], skill: 'KeyQ' } as unknown as Settings['keys'],
    });
    expect(meta.save.value.settings.keys.dash).toEqual(['KeyA', 'KeyB', 'KeyC', 'KeyD']);
    expect(meta.save.value.settings.keys.skill).toEqual(['KeyQ', 'KeyE']);
  });

  it('이름은 다듬는다: 앞뒤 빈칸, 줄바꿈, 12자', () => {
    const { meta } = rig();
    meta.setSettings({ nickname: '  닭장  \n 단골 ' });
    expect(meta.save.value.settings.nickname).toBe('닭장 단골');
    meta.setSettings({ nickname: '가나다라마바사아자차카타파하' });
    expect(meta.save.value.settings.nickname).toBe('가나다라마바사아자차카타');
    meta.setSettings({ nickname: '   ' });
    expect(meta.save.value.settings.nickname).toBe('밤손님');
  });

  it('말을 바꾸면 글 도우미도 따라 바뀐다', () => {
    const { meta } = rig();
    expect(getLang()).toBe('ko');
    meta.setSettings({ lang: 'en' });
    expect(getLang()).toBe('en');
    expect(meta.accountNextPerk()).toBe('Damage +0.6%.');
    meta.setSettings({ lang: 'ko' });
    expect(getLang()).toBe('ko');
    expect(meta.accountNextPerk()).toBe('피해가 0.6% 는다.');
  });

  it('안내를 봤다는 표시', () => {
    const { meta } = rig();
    meta.setSettings({ seenGuide: true });
    expect(meta.save.value.settings.seenGuide).toBe(true);
  });
});
