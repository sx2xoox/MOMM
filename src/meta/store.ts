/**
 * 저장소. localStorage 를 믿지 않는다 — 없을 수도, 막혀 있을 수도, 꽉 찼을 수도 있다.
 * 그럴 때는 이번 방문 동안만 기억한다(persistent = false). 어떤 경우에도 던지지 않는다.
 *
 * 쓰기는 0.5초에 한 번을 넘지 않는다. 탭이 가려지거나 닫히면 밀린 것을 곧바로 쓴다.
 */
import { SAVE_KEY } from './types';

/** 읽을 수 없던 저장을 치워 두는 자리 */
export const BROKEN_KEY = `${SAVE_KEY}.broken`;
/** 가져오기·초기화로 덮이기 직전의 저장을 한 벌 남겨 두는 자리 */
export const REPLACED_KEY = `${SAVE_KEY}.replaced`;

/** 쓰기 사이의 최소 간격(ms) */
export const WRITE_GAP_MS = 500;
/** 급하지 않은 변화(놀이 시간)는 이만큼 모았다 쓴다(ms) */
export const LAZY_WRITE_MS = 2000;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface Listenable {
  addEventListener(type: string, fn: (ev: never) => void): void;
}

export interface StoreEnv {
  /** 저장소. 생략하면 localStorage, null 이면 없는 것으로 친다 */
  storage?: StorageLike | null;
  /** 지금 시각(ms). 생략하면 Date.now */
  now?: () => number;
  /** 탭이 가려짐·닫힘·다른 탭의 저장을 듣는 곳. 생략하면 window / document, null 이면 듣지 않는다 */
  page?: { window?: Listenable; document?: Listenable & { visibilityState?: string } } | null;
  /** 호스트 페이지가 내주는 자료 주머니. 생략하면 window.claude.hot.data */
  host?: () => Record<string, unknown> | null | undefined;
}

export interface Opened {
  text: string | null;
  from: 'storage' | 'host' | 'none';
}

export class SaveStore {
  private storage: StorageLike | null = null;
  private opened = false;
  private usable = false;
  private locked = false;
  private dirty = false;
  private listening = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private dueAt = 0;
  private lastWrite = -Infinity;
  private readonly now: () => number;

  /**
   * serialize(slim) 는 지금 저장을 글로 만든다. slim 이면 이어하기 판을 뺀다(자리가 모자랄 때).
   * onForeign 은 다른 탭이 저장을 바꿨을 때 그 글과 함께 불린다.
   * beforeFlush 는 밀린 것을 쓰기 직전에 불린다 (모아 두던 것을 저장에 마저 넣을 기회).
   */
  constructor(
    private readonly env: StoreEnv,
    private readonly serialize: (slim: boolean) => string,
    private readonly onForeign: (text: string) => void,
    private readonly beforeFlush: () => void = () => {},
  ) {
    this.now = env.now ?? Date.now;
  }

  /** 저장소에 쓸 수 있는가 */
  get persistent(): boolean {
    return this.usable && !this.locked;
  }

  /** 아직 쓰지 못한 변화가 있는가 */
  get pending(): boolean {
    return this.dirty;
  }

  /**
   * 저장소를 열고 저장된 글을 읽는다. 이걸 부르기 전에는 아무것도 쓰지 않는다
   * (읽지도 않은 저장을 덮어쓰는 일이 없게).
   */
  open(): Opened {
    this.storage = this.findStorage();
    this.usable = this.probe();
    this.locked = false;
    this.opened = true;
    this.listen();
    const text = this.read(SAVE_KEY);
    if (text) return { text, from: 'storage' };
    const hosted = this.hostText();
    if (hosted) return { text: hosted, from: 'host' };
    return { text: null, from: 'none' };
  }

  /** 이번 방문 동안 저장소에 쓰지 않는다 (이 게임보다 새 판의 저장을 지키려고) */
  lock(): void {
    this.locked = true;
  }

  read(key: string): string | null {
    try {
      return this.storage ? this.storage.getItem(key) : null;
    } catch {
      return null;
    }
  }

  /** 곁자리에 한 벌 남긴다. 실패해도 조용히 넘어간다 */
  keep(key: string, text: string): boolean {
    try {
      if (!this.storage) return false;
      this.storage.setItem(key, text);
      return true;
    } catch {
      return false;
    }
  }

  /** 호스트 주머니에 든 저장. 글이 아니면 글로 바꾼다 */
  hostText(): string | null {
    try {
      const saved = this.hostBag()?.save;
      if (typeof saved === 'string') return saved || null;
      if (typeof saved === 'object' && saved !== null) return JSON.stringify(saved);
    } catch {
      /* 호스트는 없어도 된다 */
    }
    return null;
  }

  /** 저장이 바뀌었다. lazy 면 느긋하게 모아서 쓴다 */
  touch(lazy = false): void {
    if (!this.opened) return;
    this.dirty = true;
    const t = this.now();
    const due = lazy ? t + LAZY_WRITE_MS : Math.max(t, this.lastWrite + WRITE_GAP_MS);
    if (this.timer !== null && this.dueAt <= due) return;
    this.cancel();
    if (due <= t) {
      this.write();
      return;
    }
    this.dueAt = due;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.write();
    }, due - t);
    // Node(봇·테스트)에서 밀린 쓰기 하나 때문에 프로세스가 붙들리지 않게
    (this.timer as { unref?: () => void }).unref?.();
  }

  /** 밀린 것을 지금 쓴다 */
  flush(): void {
    this.beforeFlush();
    if (this.dirty) this.write();
  }

  private write(): void {
    this.cancel();
    if (!this.opened || !this.dirty) return;
    this.dirty = false;
    this.lastWrite = this.now();
    let text: string;
    try {
      text = this.serialize(false);
    } catch {
      return;
    }
    this.mirror(text);
    if (!this.storage || this.locked) return;
    try {
      this.storage.setItem(SAVE_KEY, text);
      this.usable = true;
    } catch {
      // 자리가 모자라면 이어하기 판을 빼고 한 번 더. 진행을 통째로 잃는 것보다 낫다
      try {
        this.storage.setItem(SAVE_KEY, this.serialize(true));
        this.usable = true;
      } catch {
        this.usable = false;
      }
    }
  }

  private cancel(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private findStorage(): StorageLike | null {
    if (this.env.storage !== undefined) return this.env.storage;
    try {
      // 막힌 틀(iframe) 안에서는 이 줄에서 던진다
      return (globalThis as { localStorage?: StorageLike }).localStorage ?? null;
    } catch {
      return null;
    }
  }

  private probe(): boolean {
    if (!this.storage) return false;
    const key = `${SAVE_KEY}.probe`;
    try {
      this.storage.setItem(key, '1');
      this.storage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }

  private hostBag(): Record<string, unknown> | null {
    const bag = this.env.host
      ? this.env.host()
      : (globalThis as { claude?: { hot?: { data?: unknown } } }).claude?.hot?.data;
    return typeof bag === 'object' && bag !== null ? (bag as Record<string, unknown>) : null;
  }

  /** 호스트 주머니에도 같은 글을 둔다. 저장소가 막힌 곳에서 다시 불러올 때 쓰인다 */
  private mirror(text: string): void {
    try {
      const bag = this.hostBag();
      if (bag) bag.save = text;
    } catch {
      /* 호스트는 없어도 된다 */
    }
  }

  private listen(): void {
    if (this.listening) return;
    this.listening = true;
    try {
      const g = globalThis as { window?: Listenable; document?: Listenable & { visibilityState?: string } };
      const page = this.env.page === undefined ? { window: g.window, document: g.document } : this.env.page;
      if (!page) return;
      const doc = page.document;
      doc?.addEventListener('visibilitychange', () => {
        if (doc.visibilityState === 'hidden') this.flush();
      });
      page.window?.addEventListener('pagehide', () => this.flush());
      page.window?.addEventListener('storage', (ev: { key?: string | null; newValue?: string | null }) => {
        if (ev && ev.key === SAVE_KEY && typeof ev.newValue === 'string' && ev.newValue) this.onForeign(ev.newValue);
      });
    } catch {
      /* 들을 곳이 없으면 듣지 않는다 */
    }
  }
}
