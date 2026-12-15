import { describe, expect, it } from 'vitest';
import { t } from '@/i18n/ko';
import { HIDDEN_BOSS } from '@/sim/run';
import { giveUpKeepsWin } from '@/ui/logic/giveUp';

describe('밤을 접을 때 묻는 말', () => {
  const plain = [{ bossId: undefined }, { bossId: 'cheotdak' }];
  const hidden = [...plain, { bossId: HIDDEN_BOSS }];

  it('어미 길목이 붙었으면 이미 이긴 판이다 (이야기 · 오늘 밤 · 직접 짠 판)', () => {
    expect(giveUpKeepsWin('story', hidden)).toBe(true);
    expect(giveUpKeepsWin('daily', hidden)).toBe(true);
    expect(giveUpKeepsWin('custom', hidden)).toBe(true);
  });

  it('여느 길목, 끝없는 밤, 판이 없을 때는 날이 밝는다', () => {
    expect(giveUpKeepsWin('story', plain)).toBe(false);
    expect(giveUpKeepsWin('endless', hidden)).toBe(false);
    expect(giveUpKeepsWin(undefined, hidden)).toBe(false);
    expect(giveUpKeepsWin('story', undefined)).toBe(false);
  });

  it('어미 길목의 말은 "날이 밝는다"고 하지 않는다', () => {
    const won = t('night.pause.giveUpWon');
    expect(won).not.toContain('날이 밝');
    expect([...won].length).toBeLessThanOrEqual(34);
    expect(t('night.pause.giveUpBody')).toContain('날이 밝는다');
  });
});
