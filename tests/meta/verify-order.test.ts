/**
 * 업적 장부의 차례(AchievementDef.order)가 설계서(docs/plan/meta.md 4장)의 표 차례와 한 줄도 어긋나지 않는지.
 * 무리의 머리만이 아니라 표의 줄 하나하나를 맞대 본다.
 */
import '@/content';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Achievements } from '@/sim/registry';
import { byOrder } from '@/ui/logic/codex';

function docOrder(): string[] {
  const text = readFileSync(resolve(__dirname, '../../docs/plan/meta.md'), 'utf8');
  const from = text.indexOf('\n## 4. 업적');
  const to = text.indexOf('\n## 5.', from);
  const ids: string[] = [];
  for (const line of text.slice(from, to).split('\n')) {
    const m = /^\| `(ach\.[a-z0-9.]+)`/.exec(line);
    if (m !== null) ids.push(m[1]!);
  }
  return ids;
}

describe('업적 차례 = 설계서 표 차례', () => {
  it('장부에 늘어선 업적 아흔이 meta.md 4장의 표 줄 차례와 같다', () => {
    const doc = docOrder();
    expect(doc).toHaveLength(90);
    expect(byOrder(Achievements.all()).map((a) => a.id)).toEqual(doc);
  });
});
