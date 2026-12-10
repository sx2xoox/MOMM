import { uiSound } from '../sound';
import { Glyph } from './Glyph';
import { tipProps } from './Tooltip';
import type { TipContent } from './Tooltip';

interface Props {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  /** 이름 옆에 붙는 짧은 값(변덕의 보상 등) */
  note?: string;
  disabled?: boolean;
  tip?: TipContent | null;
  class?: string;
}

/**
 * 켜고 끄는 것. 장부에 붓으로 동그라미를 치듯, 켜면 네모 칸 안에 동그라미가 그려진다.
 */
export function Toggle({ checked, onChange, label, note, disabled, tip, class: cls }: Props) {
  return (
    <button
      type="button"
      role="switch"
      class={`toggle ${checked ? 'is-on' : ''} ${disabled ? 'is-disabled' : ''} ${cls ?? ''}`}
      aria-checked={checked}
      aria-disabled={disabled ? 'true' : undefined}
      onClick={() => {
        if (disabled) {
          uiSound('deny');
          return;
        }
        uiSound('toggle');
        onChange(!checked);
      }}
      {...tipProps(tip)}
    >
      <span class="toggle__label">{label}</span>
      {note && <span class="toggle__note num">{note}</span>}
      <span class="toggle__box" aria-hidden="true">
        <Glyph name="ring" class="toggle__mark" />
      </span>
    </button>
  );
}
