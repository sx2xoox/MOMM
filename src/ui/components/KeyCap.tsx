import { t } from '@/i18n/ko';
import type { UiKey } from '@/i18n/ko';
import { keyGlyph } from '../logic/keys';
import { Glyph } from './Glyph';

interface Props {
  /** KeyboardEvent.code 또는 'Mouse0' 꼴 */
  code: string;
  size?: 'sm' | 'md';
  class?: string;
}

/** 키 이름을 지금 말로 */
export function keyName(code: string): string {
  const g = keyGlyph(code);
  if (g.kind === 'text') return g.text;
  if (g.kind === 'arrow') return t(`action.${g.dir}` as UiKey);
  return t(`key.${g.name}` as UiKey, g.arg ? { k: g.arg } : undefined);
}

/** 키 하나. 활자 한 개처럼 네모난 먹 테 안에 글자가 앉는다. */
export function KeyCap({ code, size = 'md', class: cls }: Props) {
  const g = keyGlyph(code);
  return (
    <kbd class={`keycap keycap--${size} ${cls ?? ''}`} aria-label={keyName(code)}>
      {g.kind === 'arrow' ? <Glyph name={g.dir} class="keycap__arrow" /> : <span aria-hidden="true">{keyName(code)}</span>}
    </kbd>
  );
}
