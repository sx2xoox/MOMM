/**
 * 저울(tools/balance)이 돌고, 내놓는 표가 깨지지 않았는가. 수치가 맞는지는 보지 않는다(그건 저울을 돌려 읽는 사람의 일).
 * 일꾼 없이(--threads 0) 이 자리에서 돈다.
 */
import { describe, expect, it } from 'vitest';
import { parseArgs, runBalance } from '../../tools/balance/cli';

/** 마크다운 표마다 줄의 칸 수가 머리와 같은가. 표 수를 돌려준다 */
function checkTables(md: string): number {
  let tables = 0;
  let width = -1;
  for (const line of md.split('\n')) {
    if (!line.startsWith('|')) {
      width = -1;
      continue;
    }
    // 칸 안의 \| 는 칸 나눔이 아니다
    const cells = line.replace(/\\\|/g, '').split('|').length - 2;
    if (width < 0) {
      width = cells;
      tables++;
    } else expect(cells, line).toBe(width);
  }
  return tables;
}

function checkText(md: string): void {
  expect(md).not.toMatch(/NaN|undefined|Infinity|\[object /);
}

describe('저울', () => {
  it('연장 둘을 잰다', async () => {
    const { md } = await runBalance(parseArgs(['weapons', '--only', 'saechong,hwal', '--threads', '0']));
    checkText(md);
    expect(checkTables(md)).toBeGreaterThanOrEqual(3);
    expect(md).toContain('새총');
    expect(md).toContain('활');
    // 새총 1단계 한 마리: 설계 22.4 언저리의 수가 표에 있다
    const row = md.split('\n').find((l) => l.startsWith('| 새총 |'));
    expect(row).toBeDefined();
    const first = Number(row!.split('|')[2]);
    expect(first).toBeGreaterThan(5);
  }, 60_000);

  it('판 구역을 --quick 으로 한 줄만 돈다', async () => {
    const { md } = await runBalance(parseArgs(['runs', '--quick', '--only', '0', '--threads', '0']));
    checkText(md);
    expect(checkTables(md)).toBeGreaterThanOrEqual(3);
    expect(md).toMatch(/\| 0 \| 0 \| 0\.5 \| [01]\/1 \|/);
  }, 60_000);
});
