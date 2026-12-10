import { describe, expect, it } from 'vitest';
import { moreOf } from '@/ui/scrollCue';

describe('넘치는 두루마리의 표', () => {
  it('넘치지 않으면 표가 없다', () => {
    expect(moreOf(0, 300, 300)).toBeNull();
    expect(moreOf(0, 301, 300)).toBeNull();
  });
  it('맨 위에서는 아래만, 맨 아래에서는 위만, 가운데서는 둘 다', () => {
    expect(moreOf(0, 900, 300)).toBe('down');
    expect(moreOf(600, 900, 300)).toBe('up');
    expect(moreOf(599, 900, 300)).toBe('up');
    expect(moreOf(200, 900, 300)).toBe('both');
  });
});
