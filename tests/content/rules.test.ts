/**
 * 콘텐츠의 문지기. src/content 에 있는 모든 정의가 지켜야 하는 것을 검사한다.
 * 검사 자체는 src/content/_lib/gate.ts 의 checkContent 에 있다(시험용 정의에도 같은 검사를 돌린다: gate.test.ts).
 * 여기서는 등록된 콘텐츠 전부를 싣고, 절마다 시험 하나로 나눠 보인다.
 *
 * 실패하면 "[종류 id] 무엇이 어떻게 틀렸는가"를 전부 모아 한 번에 보여 준다. 소스에서 찾은 것은 "[파일:줄] …".
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { checkContent, registeredContent, SECTIONS } from '@/content/_lib/gate';
import type { GateReport } from '@/content/_lib/gate';
import { Biomes, Characters, Enemies, Weapons } from '@/sim/registry';
import { contentSources, gateEnv } from './_gate';

let cached: GateReport | null = null;
const report = (): GateReport => (cached ??= checkContent(registeredContent(), gateEnv({ sources: contentSources() })));

describe('콘텐츠 규칙', () => {
  it('콘텐츠가 등록되어 있다', () => {
    expect(Characters.all().length, '밤손님이 하나도 없다').toBeGreaterThan(0);
    expect(Weapons.all().length, '연장이 하나도 없다').toBeGreaterThan(0);
    expect(Enemies.all().length, '닭이 하나도 없다').toBeGreaterThan(0);
    expect(Biomes.all().length, '경이 하나도 없다').toBeGreaterThan(0);
  });

  for (const section of SECTIONS) {
    it(section, () => {
      const problems = report()[section];
      expect(problems, problems.join('\n')).toEqual([]);
    });
  }
});
