/**
 * 쪽지. 방금 일어난 일을 한 줄로 알리고 스스로 사라진다. toast() 로 띄우고, 화면에는 ToastHost 하나만 둔다.
 */
import { signal } from '@preact/signals';
import { Seal } from './Seal';

interface Item {
  id: number;
  text: string;
  seal?: string;
  leaving: boolean;
}

const items = signal<Item[]>([]);
let nextId = 1;

const MAX = 3;
const STAY_MS = 3200;
const LEAVE_MS = 260;

function dismiss(id: number): void {
  items.value = items.value.map((i) => (i.id === id ? { ...i, leaving: true } : i));
  window.setTimeout(() => {
    items.value = items.value.filter((i) => i.id !== id);
  }, LEAVE_MS);
}

/** 한 줄 쪽지를 띄운다. seal 을 주면 작은 인장이 함께 찍힌다(1~2자). */
export function toast(text: string, opts: { seal?: string; ms?: number } = {}): void {
  const id = nextId++;
  const next = [...items.value, { id, text, seal: opts.seal, leaving: false }];
  // 넘치면 가장 오래된 것부터 치운다
  for (const old of next.slice(0, Math.max(0, next.length - MAX))) if (!old.leaving) window.setTimeout(() => dismiss(old.id), 0);
  items.value = next;
  window.setTimeout(() => dismiss(id), opts.ms ?? STAY_MS);
}

export function ToastHost() {
  return (
    <div class="toasts" role="status" aria-live="polite">
      {items.value.map((i) => (
        <div key={i.id} class={`toast ${i.leaving ? 'is-leaving' : ''}`}>
          {i.seal && <Seal label={i.seal} size="xs" cut="line" stampIn />}
          <span class="toast__text">{i.text}</span>
        </div>
      ))}
    </div>
  );
}
