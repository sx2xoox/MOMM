/**
 * 기운 표. 기운마다 꼴이 다른 작은 표식이다. 색만으로는 서리와 달, 독과 바람, 벼락과 그림자가 갈리지 않아서
 * 꼴로도 읽히게 한다. 24×24 칸에 먹으로 그린다(아이콘 세트 없음). 작게(12px) 줄여도 실루엣이 서로 다르게 잡는다.
 *
 *   불      도깨비불 한 줄기(위로 갈라진 불꽃)
 *   서리    여섯 갈래 눈꽃
 *   벼락    꺾인 번개
 *   독      독버섯
 *   그림자  갓 쓴 사람의 검은 그림자
 *   달      초승달
 *   바람    끝이 말린 바람 두 줄
 *   복      엽전(네모 구멍)
 */
import { t } from '@/i18n/ko';
import type { UiKey } from '@/i18n/ko';
import type { CardRank, Element, Suit } from '@/sim/types';

/** 기운이 있는 것: 패의 기운과 연장 · 재주의 기운(맨 힘 phys 는 표가 없다) */
export type MarkKind = Suit | Exclude<Element, 'phys'>;

const LINE = { fill: 'none', stroke: 'currentColor', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

function body(kind: MarkKind) {
  switch (kind) {
    case 'fire':
      // 갈라진 불꽃 두 혀에 속이 빈 심지: 물방울과 갈린다
      return (
        <>
          <path
            d="M12.400 1.900c.6 3.300 4.300 5.100 5.200 9.100.4-1.100.4-2.300 0-3.500 2.400 2 3.600 4.800 3.100 7.500-.7 3.900-4.100 6.600-8.600 6.600-4.400 0-7.900-2.900-8-7-.1-2.700 1.300-4.900 3.300-6.500-.2 1.600.1 3 1 4.100.1-4.100 2.700-6.400 4-10.300Z"
            fill="currentColor"
          />
          <path d="M12.100 13.200c1.700 1.500 2.700 3.100 2.700 4.600a2.700 2.700 0 0 1-5.400 0c0-1.500 1-3.100 2.700-4.600Z" fill="var(--c-paper-lit)" />
        </>
      );
    case 'frost':
      return (
        <g {...LINE} stroke-width="2.100">
          <path d="M12 2.600v18.800M3.900 7.300l16.200 9.400M3.900 16.700l16.200-9.400" />
          <path d="M9.700 3.900 12 6.100l2.300-2.200M9.700 20.100 12 17.900l2.300 2.200" stroke-width="1.700" />
        </g>
      );
    case 'shock':
      return <path d="M14.800 1.800 5.300 13.400h5.500l-2.400 8.800 10.300-12.700h-5.800l1.900-7.700Z" fill="currentColor" stroke="currentColor" stroke-width="0.8" stroke-linejoin="round" />;
    case 'poison':
      return (
        <>
          <path d="M3.300 12.400C3.700 7.500 7.400 4 12 4s8.300 3.500 8.700 8.400c.1.700-.4 1.100-1 1.100H4.300c-.6 0-1.100-.4-1-1.100Z" fill="currentColor" />
          <path d="M9.400 13.200h5.200l.6 6.300c.1.900-.5 1.600-1.400 1.600h-3.600c-.9 0-1.500-.7-1.400-1.600l.6-6.300Z" fill="currentColor" />
          <circle cx="8.600" cy="9.100" r="1.250" fill="var(--c-paper-lit)" />
          <circle cx="14.600" cy="7.600" r="1" fill="var(--c-paper-lit)" />
        </>
      );
    case 'shadow':
      return (
        <g fill="currentColor">
          <path d="M3 9.600c2.800-.9 5.900-1.300 9-1.300s6.200.4 9 1.300c-.2.600-.7.900-1.400.9H4.400c-.7 0-1.200-.3-1.400-.9Z" />
          <path d="M8.700 8.700c.1-2.700 1.500-4.400 3.300-4.400s3.200 1.700 3.300 4.400H8.700Z" />
          <path d="M9.800 10.900c.6 1.200 1.300 1.700 2.200 1.700s1.600-.5 2.200-1.700c2.900.6 4.600 3.200 4.800 9.200.1.600-.3 1-.9 1H5.900c-.6 0-1-.4-.9-1 .2-6 1.900-8.600 4.800-9.200Z" />
        </g>
      );
    case 'moon':
      return <path d="M15.600 2.900c-4.900.6-8.600 4.400-8.600 9.100s3.700 8.500 8.600 9.100c-2.200 1.200-4.500 1.600-6.700 1.100C4.700 21.300 1.900 17 2.600 12.500 3.400 7.200 8.600 3.300 13.900 3c.6 0 1.100 0 1.700-.1Z" fill="currentColor" />;
    case 'wind':
      // 끝이 말린 바람 두 줄과 짧은 한 줄
      return (
        <g {...LINE} stroke-width="2.600">
          <path d="M2.600 8.400h11.200c2 0 3.300-1.200 3.300-2.800 0-1.500-1.200-2.700-2.700-2.700-1.300 0-2.300.9-2.300 2.100" />
          <path d="M2.600 13.200h15.800c1.700 0 3 1.300 3 2.900s-1.300 2.900-2.900 2.900c-1.300 0-2.400-.9-2.400-2.200" />
          <path d="M2.600 18h7.600" />
        </g>
      );
    case 'luck':
      return <path fill="currentColor" fill-rule="evenodd" d="M12 2.300a9.700 9.700 0 1 1 0 19.400 9.700 9.700 0 0 1 0-19.400Zm-3.100 6.600v6.200h6.200V8.900H8.900Z" />;
  }
}

interface Props {
  kind: MarkKind;
  class?: string;
  /** 읽어 줄 이름. 없으면 장식으로 본다 */
  label?: string;
}

/** 기운 표 하나 (먹색 = currentColor) */
export function SuitGlyph({ kind, class: cls, label }: Props) {
  return (
    <svg class={`glyph suit-glyph ${cls ?? ''}`} viewBox="0 0 24 24" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
      {body(kind)}
    </svg>
  );
}

/** 기운 색 바탕에 먹 테를 두른 동그란 패찰. 패와 칸의 모서리에 얹는다 */
export function SuitBadge({ kind, class: cls }: { kind: MarkKind; class?: string }) {
  return (
    <span class={`suit-badge suit-badge--${kind} ${cls ?? ''}`} aria-hidden="true">
      <SuitGlyph kind={kind} />
    </span>
  );
}

/** 연장 · 재주의 기운 → 기운 표 (맨 힘은 표가 없다) */
export const markOf = (el: Element): MarkKind | null => (el === 'phys' ? null : el);

/** 기운의 이름 (「불」) */
export const markName = (k: MarkKind): string => t(`suit.${k}` as UiKey);

/** 풍선 꼬리표: 연장 · 재주는 「불 기운」, 패는 「불 기운 · 열끗」 */
export function markTag(k: MarkKind, rank?: CardRank): string {
  return rank === undefined ? t('markTag.tool', { suit: markName(k) }) : t('markTag.card', { suit: markName(k), rank: t(`rank.${rank}` as UiKey) });
}
