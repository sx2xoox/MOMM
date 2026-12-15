import { describe, expect, it } from 'vitest';
import type { VNode } from 'preact';
import { SuitGlyph, markOf, markTag } from '@/ui/components/SuitMark';
import type { MarkKind } from '@/ui/components/SuitMark';

const KINDS: MarkKind[] = ['fire', 'frost', 'shock', 'poison', 'shadow', 'moon', 'wind', 'luck'];

describe('기운 표', () => {
  it('기운마다 그린 꼴이 있고, 서로 다르다', () => {
    const seen = new Set<string>();
    for (const kind of KINDS) {
      const svg = SuitGlyph({ kind }) as VNode<{ children?: unknown }>;
      const body = svg.props.children;
      expect(body, kind).toBeTruthy();
      const key = JSON.stringify(body, (k, v) => (k === '__v' || k.startsWith('_') ? undefined : v));
      expect(seen.has(key), kind).toBe(false);
      seen.add(key);
    }
  });

  it('맨 힘에는 표가 없고, 다른 기운은 제 표를 쓴다', () => {
    expect(markOf('phys')).toBeNull();
    expect(markOf('wind')).toBe('wind');
  });

  it('풍선 꼬리표: 연장 · 재주는 「불 기운」, 패는 「불 기운 · 열끗」', () => {
    expect(markTag('fire')).toBe('불 기운');
    expect(markTag('moon', 'kkut')).toBe('달 기운 · 열끗');
    expect(markTag('luck', 'gwang')).toBe('복 기운 · 광');
  });
});
