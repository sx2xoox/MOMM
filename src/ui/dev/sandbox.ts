/**
 * 개발용 굴. 견본 콘텐츠나 견본 저장으로 화면을 볼 때, 진짜 저장을 더럽히지 않도록
 * 기억 속 선반에만 쓰는 굴을 하나 따로 만든다. 개발 서버에서만 쓰인다.
 */
import { SAVE_KEY, createMeta } from '@/meta';
import type { Meta, SaveData, StorageLike } from '@/meta';

const shelf = new Map<string, string>();

const memory: StorageLike = {
  getItem: (key) => shelf.get(key) ?? null,
  setItem: (key, value) => void shelf.set(key, value),
  removeItem: (key) => void shelf.delete(key),
};

/** 주소에 ?fixtures 나 ?save 가 있으면 선반에 쓰는 굴을, 아니면 null 을 돌려준다 */
export function sandboxMeta(): Meta | null {
  if (typeof location === 'undefined') return null;
  const p = new URLSearchParams(location.search);
  if (!p.has('fixtures') && !p.has('save')) return null;
  // ?save=volatile: 저장소가 막힌 곳에서의 모습
  return createMeta({ storage: p.get('save') === 'volatile' ? null : memory, page: null, host: () => null });
}

/** meta.load() 가 읽을 저장을 선반에 올려 둔다 */
export function shelve(save: SaveData): void {
  shelf.set(SAVE_KEY, JSON.stringify(save));
}
