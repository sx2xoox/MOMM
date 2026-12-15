/**
 * 저장의 판 올림.
 *
 * STEPS[n] 은 n 판의 저장을 n + 1 판으로 바꾼다. 판을 올릴 때 할 일:
 *   1. types.ts 의 SAVE_VERSION 을 올린다.
 *   2. STEPS 에 줄을 하나 더한다. 예) 1: (d) => ({ ...d, v: 2, 새칸: 옛칸에서_만든_값 }),
 *   3. 새 칸의 기본값과 검사를 defaults.ts / sanitize.ts 에 넣는다.
 * 올린 뒤에는 언제나 sanitizeSave 를 거치므로, 여기서는 "옛 칸을 새 칸으로 옮기는 일"만 하면 된다.
 */
import { SAVE_VERSION } from './types';

export type RawSave = Record<string, unknown>;
export type MigrationStep = (old: RawSave) => RawSave;

export const STEPS: Readonly<Record<number, MigrationStep>> = {
  // 판 번호가 없는 저장(출시 전)은 1판과 꼴이 같다
  0: (d) => ({ ...d, v: 1 }),
};

export type Migrated = { ok: true; data: RawSave } | { ok: false; why: 'shape' | 'newer' | 'gap' };

/**
 * 날것의 저장을 target 판까지 올린다.
 *  shape  저장이 아니다 · newer  이 게임보다 새 판이다(내릴 수 없다) · gap  올릴 길이 끊겼다
 */
export function migrate(
  raw: unknown,
  steps: Readonly<Record<number, MigrationStep>> = STEPS,
  target: number = SAVE_VERSION,
): Migrated {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, why: 'shape' };
  let data = raw as RawSave;
  let v = versionOf(data);
  if (v > target) return { ok: false, why: 'newer' };
  while (v < target) {
    const step = steps[v];
    if (!step) return { ok: false, why: 'gap' };
    try {
      data = step(data);
    } catch {
      return { ok: false, why: 'shape' };
    }
    if (typeof data !== 'object' || data === null) return { ok: false, why: 'shape' };
    const next = versionOf(data);
    // 한 걸음은 판을 올려야 한다. 제자리면 끝나지 않는다
    if (next <= v) return { ok: false, why: 'gap' };
    v = next;
  }
  return { ok: true, data };
}

function versionOf(data: RawSave): number {
  const v = data.v;
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0;
}
