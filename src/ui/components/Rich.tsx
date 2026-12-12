import { t } from '@/i18n/ko';
import type { UiKey } from '@/i18n/ko';

/** 글 속에서 색을 입힐 낱말과 그 기운. 풀이는 도감의 말풀이에 있다. */
const TERMS: ReadonlyArray<{ key: UiKey; tone: string }> = [
  { key: 'gloss.burn.word', tone: 'fire' },
  { key: 'gloss.poison.word', tone: 'poison' },
  { key: 'gloss.freeze.word', tone: 'frost' },
  { key: 'gloss.chill.word', tone: 'frost' },
  { key: 'gloss.shock.word', tone: 'shock' },
  { key: 'gloss.curse.word', tone: 'shadow' },
  { key: 'gloss.stun.word', tone: 'moon' },
  { key: 'gloss.slow.word', tone: 'wind' },
];

/**
 * 한 줄 글. 상태이상 낱말에는 그 기운의 붓 자국이 깔린다(글자는 먹색 그대로라 읽기 쉽다).
 */
export function Rich({ text }: { text: string }) {
  const terms = TERMS.map((x) => ({ word: t(x.key), tone: x.tone }));
  const parts: Array<string | { word: string; tone: string }> = [];
  let rest = text;
  while (rest) {
    let at = -1;
    let hit: { word: string; tone: string } | null = null;
    for (const term of terms) {
      const i = rest.indexOf(term.word);
      if (i >= 0 && (at < 0 || i < at)) {
        at = i;
        hit = term;
      }
    }
    if (!hit) {
      parts.push(rest);
      break;
    }
    if (at > 0) parts.push(rest.slice(0, at));
    parts.push(hit);
    rest = rest.slice(at + hit.word.length);
  }
  return (
    <>
      {parts.map((p, i) =>
        typeof p === 'string' ? (
          p
        ) : (
          <span key={i} class="term" style={{ '--term': `var(--el-${p.tone})` }}>
            {p.word}
          </span>
        ),
      )}
    </>
  );
}
