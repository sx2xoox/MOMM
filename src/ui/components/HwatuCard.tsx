import { hashString } from '@/core/rng';
import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import type { UiKey } from '@/i18n/ko';
import { SUIT_COLOR } from '@/render/palette';
import type { CardDef } from '@/sim/types';
import { uiSound } from '../sound';
import { Blot, Glyph, Tally } from './Glyph';
import { IconCanvas } from './IconCanvas';
import { SuitBadge, markTag } from './SuitMark';
import { tipProps } from './Tooltip';
import type { TipContent } from './Tooltip';

interface Props {
  card: Pick<CardDef, 'id' | 'name' | 'desc' | 'suit' | 'rank' | 'icon'>;
  /**
   * sm 그림과 급 표식만(목록·도감 칸) · md 이름까지 · lg 이름과 한 줄(고르기 화면: 풍선 없이 패 자체로 읽힌다)
   */
  size?: 'sm' | 'md' | 'lg';
  /** 겹친 장수. 2 이상이면 正 자로 센 표가 붙는다 (sm 은 正 자가 읽히지 않을 만큼 작아서 "3장"처럼 숫자로) */
  stacks?: number;
  /** 뒤집힌 패(붉은 뒷면) */
  faceDown?: boolean;
  /** 아직 만나지 못한 패 */
  unseen?: boolean;
  selected?: boolean;
  onPress?: () => void;
  tip?: TipContent | null;
  class?: string;
  autoFocus?: boolean;
}

/**
 * 패. 화투처럼 작고 두껍고, 붉은 뒷면에 검은 테, 평평한 그림 하나.
 * 급의 표식: 피는 아무것도 없고, 띠는 띠가 가로지르고, 열끗은 짐승 발자국 동그라미, 광은 光 도장.
 */
export function HwatuCard({ card, size = 'md', stacks = 1, faceDown, unseen, selected, onPress, tip, class: cls, autoFocus }: Props) {
  const name = tx(card.name);
  const suitColor = SUIT_COLOR[card.suit];
  const cls2 = [
    'hwatu',
    `hwatu--${size}`,
    `hwatu--${card.rank}`,
    faceDown ? 'is-down' : '',
    unseen ? 'is-unseen' : '',
    selected ? 'is-selected' : '',
    onPress ? 'hwatu--press' : '',
    cls ?? '',
  ].join(' ');
  // 풍선에 기운 표와 「불 기운 · 열끗」을 붙인다. 엎어 두었거나 아직 못 본 패는 숨긴다
  const tip2 = tip && !unseen && !faceDown ? { mark: card.suit, tag: markTag(card.suit, card.rank), ...tip } : tip;
  const label = unseen || faceDown ? t('codex.unseenName') : `${name}, ${t(`suit.${card.suit}` as UiKey)} ${t(`rank.${card.rank}` as UiKey)}`;

  const face =
    faceDown ? (
      <span class="hwatu__back" aria-hidden="true" style={{ '--suit': suitColor }} />
    ) : unseen ? (
      <span class="hwatu__face">
        <Blot seed={hashString(card.id)} class="hwatu__blot" />
      </span>
    ) : (
      <span class="hwatu__face" style={{ '--suit': suitColor }}>
        <span class="hwatu__art">
          <IconCanvas icon={card.icon} fill={0.94} />
          {card.rank === 'tti' && (
            <span class="hwatu__ribbon" aria-hidden="true">
              <i />
            </span>
          )}
          {card.rank === 'kkut' && (
            <span class="hwatu__roundel" aria-hidden="true">
              <Glyph name="paw" />
            </span>
          )}
          {card.rank === 'gwang' && (
            <span class="hwatu__gwang" aria-hidden="true">
              <Glyph name="gwang" />
            </span>
          )}
        </span>
        <span class="hwatu__suit" aria-hidden="true">
          <SuitBadge kind={card.suit} class="hwatu__mark" />
        </span>
        {size !== 'sm' && (
          <span class="hwatu__text">
            <strong class="hwatu__name">{name}</strong>
            {size === 'lg' && <span class="hwatu__desc">{tx(card.desc)}</span>}
          </span>
        )}
        {stacks > 1 &&
          (size === 'sm' ? (
            <span class="hwatu__tally hwatu__count num" aria-hidden="true">
              {t('table.mark.stacks', { n: stacks })}
            </span>
          ) : (
            <Tally count={stacks} class="hwatu__tally" />
          ))}
      </span>
    );

  if (!onPress) {
    return (
      <span class={cls2} role="img" aria-label={label} tabIndex={tip2 ? 0 : undefined} {...tipProps(tip2)}>
        {face}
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
      onClick={() => {
        uiSound('tap');
        onPress();
      }}
      {...tipProps(tip2)}
    >
      {face}
    </button>
  );
}
