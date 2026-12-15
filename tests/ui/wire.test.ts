import { signal } from '@preact/signals';
import { afterEach, describe, expect, it } from 'vitest';
import { audio } from '@/audio';
import type { AudioApi, MusicState } from '@/audio/api';
import { screen } from '@/game/bridge';
import type { InputDevice, InputManager, MenuEvent } from '@/input/types';
import { detailHeld, detailKey } from '@/ui/detail';
import { meta } from '@/ui/meta';
import { UI_SOUND, uiSound } from '@/ui/sound';
import type { UiSound } from '@/ui/sound';
import { wireUi } from '@/ui/wire';

function fakeAudio() {
  const played: string[] = [];
  const volumes: Array<[number, number, number]> = [];
  const music: MusicState[] = [];
  const api: AudioApi = {
    unlock() {},
    unlocked: true,
    setVolumes: (m, mu, s) => void volumes.push([m, mu, s]),
    play: (name) => void played.push(name),
    playFx() {},
    setListener() {},
    music: (st) => void music.push(st),
    duck() {},
    suspend() {},
    resume() {},
    names: () => [],
  };
  return { api, played, volumes, music };
}

function fakeInput() {
  const detail = signal(false);
  const device = signal<InputDevice>('keyboard');
  const enabled: boolean[] = [];
  const listeners = new Set<(e: MenuEvent, from: InputDevice) => void>();
  const api: InputManager = {
    sample: () => {
      throw new Error('not used');
    },
    device,
    detailHeld: detail,
    onMenu(fn) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    setEnabled: (on) => void enabled.push(on),
    vibrate() {},
    setTouchHints() {},
    destroy() {},
  };
  return { api, detail, device, enabled, listeners };
}

let off: (() => void) | null = null;
afterEach(() => {
  off?.();
  off = null;
  screen.value = 'boot';
});

describe('화면 소리', () => {
  it('화면이 부르는 소리 이름은 모두 소리꾼에 있다', () => {
    const names = new Set(audio.names());
    for (const [ui, name] of Object.entries(UI_SOUND)) expect(names.has(name), `${ui} → ${name}`).toBe(true);
  });

  it('uiSound 는 이은 소리꾼의 ui_* 소리를 낸다. 끊으면 조용하다', () => {
    const a = fakeAudio();
    off = wireUi({ audio: a.api });
    for (const name of Object.keys(UI_SOUND) as UiSound[]) uiSound(name);
    expect(a.played).toEqual(Object.values(UI_SOUND));
    off();
    off = null;
    uiSound('tap');
    expect(a.played).toHaveLength(Object.keys(UI_SOUND).length);
  });

  it('소리 크기는 설정을 따른다', () => {
    const a = fakeAudio();
    meta.load();
    off = wireUi({ audio: a.api });
    meta.setSettings({ master: 0.5, music: 0.25, sfx: 0.75 });
    expect(a.volumes.at(-1)).toEqual([0.5, 0.25, 0.75]);
  });

  it('제목과 굴의 음악은 화면을 따르고, 판 안의 음악은 건드리지 않는다', () => {
    const a = fakeAudio();
    off = wireUi({ audio: a.api });
    screen.value = 'title';
    screen.value = 'hub';
    screen.value = 'run';
    expect(a.music.map((m) => m.scene)).toEqual(['title', 'hub']);
  });
});

describe('입력', () => {
  it('"더 보기" 는 입력 관리자의 신호를 따른다', () => {
    const i = fakeInput();
    off = wireUi({ input: i.api });
    expect(detailHeld.value).toBe(false);
    i.detail.value = true;
    expect(detailHeld.value).toBe(true);
    i.detail.value = false;
    expect(detailHeld.value).toBe(false);
  });

  it('풍선의 키 표시는 마지막으로 쓴 장치를 따른다', () => {
    const i = fakeInput();
    off = wireUi({ input: i.api, padDetailLabel: 'Y' });
    expect(detailKey.value).toBe(meta.save.value.settings.keys.detail[0]);
    i.device.value = 'gamepad';
    expect(detailKey.value).toBe('Y');
    i.device.value = 'touch';
    expect(detailKey.value).toBeNull();
  });

  it('제목과 굴에서는 싸움 조작을 끈다. 판 안에서는 게임 루프에 맡긴다', () => {
    const i = fakeInput();
    off = wireUi({ input: i.api });
    expect(i.enabled).toEqual([false]);
    screen.value = 'title';
    screen.value = 'run';
    expect(i.enabled).toEqual([false, false]);
    screen.value = 'hub';
    expect(i.enabled).toEqual([false, false, false]);
  });

  it('메뉴 신호를 듣고, 끊으면 그만 듣는다', () => {
    const i = fakeInput();
    off = wireUi({ input: i.api });
    expect(i.listeners.size).toBe(1);
    // 멈춤은 화면 틀이 받지 않는다(게임 루프의 몫) — DOM 없이도 조용히 지나간다
    for (const fn of i.listeners) fn('pause', 'gamepad');
    off();
    off = null;
    expect(i.listeners.size).toBe(0);
  });
});
