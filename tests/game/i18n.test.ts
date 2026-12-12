/**
 * 판 안 글 묶음: src/i18n/run/<묶음>.ts 가 파일 이름 그대로 ko 에 들어가고, t() 로 읽힌다.
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ko, t } from '@/i18n/ko';

const runDir = join(__dirname, '../../src/i18n/run');
const sectionFiles = readdirSync(runDir)
  .filter((f) => f.endsWith('.ts') && !f.startsWith('_'))
  .map((f) => f.slice(0, -3));

describe('판 안 글 묶음', () => {
  it('파일마다 같은 이름의 묶음이 선다', () => {
    expect(sectionFiles).toContain('core');
    const dict = ko as unknown as Record<string, unknown>;
    for (const name of sectionFiles) {
      expect(typeof dict[name], name).toBe('object');
    }
  });

  it('바탕의 글도 그대로 남는다', () => {
    expect(t('title.start')).toBe('시작');
    expect(ko.title.name).toBe('첫닭');
  });

  it('core 묶음을 t() 로 읽고 끼워 넣는다', () => {
    expect(t('core.crash.home')).toBe('굴로 돌아간다');
    expect(t('core.hud.purge')).toBe('무리 잡기');
    expect(t('core.guide.line.move')).toBe('걸어 다닌다. 서 있는 것부터 쪼인다.');
    expect(t('night.map.steps', { n: 3 })).toBe('지나온 길목 3');
  });
});
