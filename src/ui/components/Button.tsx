import type { ComponentChildren } from 'preact';
import { uiSound } from '../sound';
import { Seal } from './Seal';
import { tipProps } from './Tooltip';
import type { TipContent } from './Tooltip';

interface Props {
  children: ComponentChildren;
  onPress: () => void;
  /** text 먹 밑줄이 그어지는 글 단추(기본) · primary 붉은 인장 · quiet 작고 흐린 글 단추 */
  variant?: 'text' | 'primary' | 'quiet';
  disabled?: boolean;
  /** 지금 골라져 있는 것(밑줄이 그어진 채로 있다) */
  active?: boolean;
  tip?: TipContent | null;
  class?: string;
  autoFocus?: boolean;
  /** primary 일 때 인장 크기 */
  sealSize?: 'sm' | 'md' | 'lg';
}

/**
 * 단추. 기본은 글뿐이고, 올리면 먹 밑줄이 왼쪽에서 그어진다. primary 는 인장이다(children 은 1~4자 글).
 */
export function Button({ children, onPress, variant = 'text', disabled, active, tip, class: cls, autoFocus, sealSize = 'md' }: Props) {
  if (variant === 'primary') {
    return <Seal label={String(children)} size={sealSize} onPress={onPress} disabled={disabled} tip={tip} class={cls} autoFocus={autoFocus} />;
  }
  const press = (): void => {
    if (disabled) {
      uiSound('deny');
      return;
    }
    uiSound('tap');
    onPress();
  };
  return (
    <button
      type="button"
      class={`btn btn--${variant} ${active ? 'is-active' : ''} ${disabled ? 'is-disabled' : ''} ${cls ?? ''}`}
      aria-disabled={disabled ? 'true' : undefined}
      aria-pressed={active == null ? undefined : active}
      onClick={press}
      data-nav-default={autoFocus ? '' : undefined}
      {...tipProps(tip)}
    >
      <span class="btn__label">{children}</span>
    </button>
  );
}
