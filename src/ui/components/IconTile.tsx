import type { ComponentChildren } from 'preact';
import { hashString } from '@/core/rng';
import type { IconSpec } from '@/render/look';
import { uiSound } from '../sound';
import { Blot, Glyph } from './Glyph';
import { IconCanvas } from './IconCanvas';
import { tipProps } from './Tooltip';
import type { TipContent } from './Tooltip';

interface Props {
  icon: IconSpec;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  /** 단계 표시: 아래 가장자리에 먹 네모가 찬다 */
  pips?: { value: number; max: number };
  /** 잠겼다(자물쇠가 걸린다. 그림은 흐리게 남는다) */
  locked?: boolean;
  /** 아직 만나지 못했다(먹 얼룩만 보인다) */
  unseen?: boolean;
  selected?: boolean;
  /** 지금은 누를 수 없다(값이 모자란 살림 등). 눌러도 안 되는 소리가 난다 */
  dim?: boolean;
  /** 끝까지 올렸다 */
  full?: boolean;
  onPress?: (ev: MouseEvent) => void;
  tip?: TipContent | null;
  /** 읽어 줄 이름 */
  label: string;
  /** 기운 색 띠 (CSS 색) */
  band?: string;
  class?: string;
  autoFocus?: boolean;
  /** 모서리에 얹을 것(인장 등) */
  children?: ComponentChildren;
}

/**
 * 네모난 도장 같은 칸. 연장·재주·살림의 그림이 들어간다.
 */
export function IconTile({ icon, size = 'md', pips, locked, unseen, selected, dim, full, onPress, tip, label, band, class: cls, autoFocus, children }: Props) {
  const cls2 = [
    'tile',
    `tile--${size}`,
    locked ? 'is-locked' : '',
    unseen ? 'is-unseen' : '',
    selected ? 'is-selected' : '',
    dim ? 'is-dim' : '',
    full ? 'is-full' : '',
    onPress ? 'tile--press' : '',
    cls ?? '',
  ].join(' ');

  const inner = (
    <>
      <span class="tile__face">
        {unseen ? <Blot seed={hashString(label + icon.motif)} class="tile__blot" /> : <IconCanvas icon={icon} class="tile__icon" fill={0.92} />}
        {band && !unseen && <span class="tile__band" style={{ background: band }} />}
        {locked && !unseen && (
          <span class="tile__lock">
            <Glyph name="lock" />
          </span>
        )}
      </span>
      {pips && pips.max > 0 && (
        <span class="tile__pips" aria-hidden="true">
          {pips.max <= 6 ? (
            Array.from({ length: pips.max }, (_, i) => <i key={i} class={i < pips.value ? 'is-on' : ''} />)
          ) : (
            <span class="tile__pipnum num">
              {pips.value}/{pips.max}
            </span>
          )}
        </span>
      )}
      {children}
    </>
  );

  if (!onPress) {
    return (
      <span class={cls2} role="img" aria-label={label} tabIndex={tip ? 0 : undefined} {...tipProps(tip)}>
        {inner}
      </span>
    );
  }
  return (
    <button
      type="button"
      class={cls2}
      aria-label={label}
      aria-pressed={selected == null ? undefined : selected}
      data-nav-default={autoFocus ? '' : undefined}
      onClick={(ev) => {
        uiSound(dim || locked ? 'deny' : 'tap');
        onPress(ev);
      }}
      {...tipProps(tip)}
    >
      {inner}
    </button>
  );
}
