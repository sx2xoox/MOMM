/** 업적의 차례 (AchievementDef.order): 업적 장이 meta.md 4장의 무리 차례대로 늘어서도록 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { Achievements } from '@/sim/registry';
import { byOrder } from '@/ui/logic/codex';

describe('업적 차례', () => {
  it('모든 업적이 1부터 빈틈없이 하나씩 차례를 가진다', () => {
    const all = Achievements.all();
    const orders = all.map((a) => a.order).sort((x, y) => (x ?? 0) - (y ?? 0));
    expect(orders).toEqual(all.map((_, i) => i + 1));
  });

  it('첫걸음이 맨 앞, 엉뚱한 것이 맨 뒤에 선다', () => {
    const sorted = byOrder(Achievements.all());
    expect(sorted[0]!.id).toBe('ach.cheotbam');
    expect(sorted.slice(10, 15).map((a) => a.id)).toEqual(['ach.igyeong', 'ach.samgyeong', 'ach.sagyeong', 'ach.ogyeong', 'ach.bamjigi']);
    expect(sorted[sorted.length - 1]!.id).toBe('ach.jukkkeutdeut');
  });
});
