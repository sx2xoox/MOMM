import { useMemo, useRef, useState } from 'preact/hooks';
import { hashString } from '@/core/rng';
import { hash01 } from '@/core/math';
import { uiSound } from '../sound';
import { deckle } from '../theme';
import { tipProps } from './Tooltip';
import type { TipContent } from './Tooltip';

interface Props {
  /** 새길 글자 1~4자. 2자는 위아래, 4자는 오른쪽 줄부터 읽는다 */
  label: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  /** fill 붉은 바탕에 흰 글자(백문, 누르는 것) · line 붉은 글자와 테(주문, 찍힌 표시) */
  cut?: 'fill' | 'line';
  /** 주면 누를 수 있는 도장이 된다 */
  onPress?: () => void;
  disabled?: boolean;
  /** 기울기(도). 생략하면 글자마다 조금씩 다르게 삐뚤다 */
  tilt?: number;
  tip?: TipContent | null;
  class?: string;
  /** 처음 초점이 갈 자리 */
  autoFocus?: boolean;
  /** 화면에 나타날 때 한 번 찍히는 연출 */
  stampIn?: boolean;
}

/**
 * 붉은 인장. 화면에서 가장 큰 소리를 내는 단 하나 — 누를 것, 확정된 것, 새로운 것에만 찍는다.
 */
export function Seal({ label, size = 'md', cut = 'fill', onPress, disabled, tilt, tip, class: cls, autoFocus, stampIn }: Props) {
  const chars = [...label].slice(0, 4);
  const seed = useMemo(() => hashString(label), [label]);
  const clip = useMemo(() => deckle(seed, size === 'xs' ? 0.8 : 1.4, 9), [seed, size]);
  const angle = tilt ?? (hash01(seed) - 0.5) * 5;
  const [stamped, setStamped] = useState(0);
  const timer = useRef(0);

  const cls2 = [
    'seal',
    `seal--${size}`,
    `seal--${cut}`,
    `seal--n${chars.length}`,
    disabled ? 'is-disabled' : '',
    stamped ? 'is-stamped' : '',
    stampIn ? 'seal--in' : '',
    cls ?? '',
  ].join(' ');
  const face = (
    <span class="seal__face" style={{ clipPath: clip }}>
      <span class="seal__chars" aria-hidden="true">
        {chars.map((c, i) => (
          <span key={i} class="seal__ch">
            {c}
          </span>
        ))}
      </span>
    </span>
  );
  const style = { '--seal-tilt': `${angle.toFixed(2)}deg` };

  if (!onPress) {
    return (
      <span class={cls2} style={style} role="img" aria-label={label} {...tipProps(tip)}>
        {face}
      </span>
    );
  }

  const press = (): void => {
    if (disabled) {
      uiSound('deny');
      return;
    }
    uiSound('stamp');
    setStamped((n) => n + 1);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStamped(0), 520);
    onPress();
  };

  return (
    <button type="button" class={cls2} style={style} aria-label={label} aria-disabled={disabled ? 'true' : undefined} onClick={press} data-nav-default={autoFocus ? '' : undefined} {...tipProps(tip)}>
      <span class="seal__bleed" key={stamped} aria-hidden="true" />
      {face}
    </button>
  );
}
