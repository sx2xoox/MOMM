import { uiSound } from '../sound';
import { Upright } from './VTitle';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  /** 새 소식이 있다(붉은 점) */
  fresh?: boolean;
}

interface Props<T extends string> {
  items: ReadonlyArray<TabItem<T>>;
  value: T;
  onChange: (id: T) => void;
  /** 읽어 줄 이름 */
  label: string;
  class?: string;
}

/**
 * 책 옆에 붙은 색인표. 오른쪽 가장자리에 세로글씨로 서고, 좁은 화면에서는 아래로 내려와 눕는다.
 */
export function Tabs<T extends string>({ items, value, onChange, label, class: cls }: Props<T>) {
  return (
    <nav class={`tabs ${cls ?? ''}`} role="tablist" aria-label={label} aria-orientation="vertical">
      {items.map((it) => {
        const on = it.id === value;
        return (
          <button
            key={it.id}
            type="button"
            role="tab"
            class={`tabs__tab ${on ? 'is-on' : ''}`}
            aria-selected={on}
            aria-label={it.label}
            onClick={() => {
              if (on) return;
              uiSound('page');
              onChange(it.id);
            }}
          >
            <Upright text={it.label} class="tabs__v" />
            <span class="tabs__h" aria-hidden="true">
              {it.label}
            </span>
            {it.fresh && <span class="tabs__fresh" aria-hidden="true" />}
          </button>
        );
      })}
    </nav>
  );
}

/** 한 장 안에서 갈래를 고르는 가로 글줄. 고른 것 아래에 먹 밑줄이 남는다. */
export function TextTabs<T extends string>({ items, value, onChange, label, class: cls }: Props<T>) {
  return (
    <div class={`ttabs scroll ${cls ?? ''}`} role="tablist" aria-label={label}>
      {items.map((it) => {
        const on = it.id === value;
        return (
          <button
            key={it.id}
            type="button"
            role="tab"
            class={`btn btn--text ttabs__tab ${on ? 'is-active' : ''}`}
            aria-selected={on}
            onClick={() => {
              if (on) return;
              uiSound('tap');
              onChange(it.id);
            }}
          >
            <span class="btn__label">{it.label}</span>
            {it.fresh && <span class="tabs__fresh" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
