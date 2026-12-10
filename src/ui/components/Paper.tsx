import type { AriaRole, CSSProperties, ComponentChildren } from 'preact';
import { useMemo } from 'preact/hooks';
import { deckle } from '../theme';

interface Props {
  children?: ComponentChildren;
  class?: string;
  /** 종이 빛깔: paper 소색(기본) · lit 밝은 새 종이 · aged 누렇게 바랜 종이 */
  tone?: 'paper' | 'lit' | 'aged';
  /** 아래 종이와 겹친 높이 0..3 (그늘의 크기) */
  lift?: 0 | 1 | 2 | 3;
  /** 가장자리 결의 씨앗. 같은 씨앗이면 같은 가장자리 */
  seed?: number;
  /** 가장자리 거칠기(px). 0 이면 반듯하게 자른 종이 */
  rough?: number;
  /** 한 변을 나누는 토막 수. 큰 종이일수록 크게 */
  step?: number;
  style?: CSSProperties;
  role?: AriaRole;
  'aria-label'?: string;
}

/**
 * 종이 한 장. 손으로 뜬 종이처럼 가장자리가 아주 조금 들쭉날쭉하고, 아래 종이 위에 그늘 한 겹을 남긴다.
 */
export function Paper({ children, class: cls, tone = 'paper', lift = 1, seed = 1, rough = 1.5, step = 26, style, ...rest }: Props) {
  const clip = useMemo(() => (rough > 0 ? deckle(seed, rough, step) : undefined), [seed, rough, step]);
  return (
    <div class={`paper paper--${tone} paper--lift${lift} ${cls ?? ''}`} style={style} {...rest}>
      {lift > 0 && <div class="paper__under" style={{ clipPath: clip }} aria-hidden="true" />}
      <div class="paper__face" style={{ clipPath: clip }}>
        {children}
      </div>
    </div>
  );
}
