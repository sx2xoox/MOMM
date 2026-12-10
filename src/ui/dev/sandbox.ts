/**
 * 개발용 선반. 견본 콘텐츠나 견본 저장으로 화면을 볼 때 진짜 저장을 더럽히지 않도록,
 * 창의 저장소를 기억 속 선반으로 바꿔 끼운다. 개발 서버에서만 쓰인다.
 *
 * 굴(@/meta)은 load() 때 저장소를 찾는다. 그래서 굴은 하나뿐이고(화면도 게임도 같은 굴을 쓴다),
 * 선반은 load() 전에 깔아 두기만 하면 된다.
 */
import { SAVE_KEY } from '@/meta';
import type { SaveData } from '@/meta';

const shelf = new Map<string, string>();

/**
 * 창의 저장소를 선반으로 바꾼다. meta.load() 전에 부른다.
 *  blocked = 저장소가 막힌 곳의 모습: 읽고 쓰는 족족 던진다
 */
export function useShelf(blocked = false): void {
  const deny = (): never => {
    throw new DOMException('The operation is insecure.', 'SecurityError');
  };
  const storage = blocked
    ? { getItem: deny, setItem: deny, removeItem: deny }
    : {
        getItem: (key: string): string | null => shelf.get(key) ?? null,
        setItem: (key: string, value: string): void => void shelf.set(key, String(value)),
        removeItem: (key: string): void => void shelf.delete(key),
      };
  Object.defineProperty(window, 'localStorage', { configurable: true, value: storage });
}

/** meta.load() 가 읽을 저장을 선반에 올려 둔다 */
export function shelve(save: SaveData): void {
  shelf.set(SAVE_KEY, JSON.stringify(save));
}
