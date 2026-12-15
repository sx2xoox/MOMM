import { describe, expect, it } from 'vitest';
import { SAVE_KEY } from '@/meta';
import { FakeStorage, rig } from './fixtures';

describe('저장소 바꿔 끼우기 (useStorage)', () => {
  it('load() 전에 바꾸면 그 저장소에서 읽고 거기에만 쓴다', () => {
    const real = new FakeStorage();
    const { meta } = rig({ storage: real, load: false });
    const shelf = new FakeStorage();
    meta.useStorage(shelf);
    meta.load();
    meta.setSettings({ music: 0.3 });
    meta.flush();
    expect(real.data.has(SAVE_KEY)).toBe(false);
    expect(JSON.parse(shelf.data.get(SAVE_KEY)!).settings.music).toBe(0.3);
    expect(meta.persistent).toBe(true);
  });

  it('던지는 저장소로 바꾸면 기억 속에서만 돈다', () => {
    const { meta } = rig({ load: false });
    const broken = new FakeStorage();
    broken.broken = true;
    meta.useStorage(broken);
    expect(() => meta.load()).not.toThrow();
    expect(meta.persistent).toBe(false);
    meta.setSettings({ sfx: 0.1 });
    expect(meta.save.value.settings.sfx).toBe(0.1);
  });

  it('null 이면 저장소가 없는 것으로 친다', () => {
    const { meta } = rig({ load: false });
    meta.useStorage(null);
    meta.load();
    expect(meta.persistent).toBe(false);
  });
});
