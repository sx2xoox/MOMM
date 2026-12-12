/**
 * 출발 장의 셈: 무엇이 열려 있는가, 어떤 연장을 들 수 있는가, 변덕이 깃털을 얼마나 바꾸는가.
 */
import type { CharacterDef, MutatorDef } from '@/sim/types';

/**
 * 밤을 한 번 지키기 전에는 이야기만 갈 수 있다. 깊이·변덕·끝없는 밤·오늘 밤은 그 뒤에 열린다
 * (DESIGN 8장: "다 깨고 나서").
 */
export function extrasOpen(counters: Readonly<Record<string, number>>): boolean {
  return (counters.wins ?? 0) >= 1;
}

export interface WeaponChoice {
  id: string;
  /** 들 수 있는가 */
  open: boolean;
  /** 잠겨 있다면 필요한 숙련 단계. 기본 연장은 0 */
  need: number;
}

/**
 * 이 밤손님이 들고 나설 수 있는 연장들. 첫째는 늘 기본 연장이다.
 *  unlocked  굴이 풀렸다고 알려 준 다른 연장들 · every  몇 단계마다 하나씩 풀리는가(잠긴 것의 안내에 쓴다)
 */
export function weaponChoices(char: Pick<CharacterDef, 'weapon' | 'altWeapons'>, unlocked: readonly string[], every: number): WeaponChoice[] {
  const out: WeaponChoice[] = [{ id: char.weapon, open: true, need: 0 }];
  (char.altWeapons ?? []).forEach((id, i) => {
    if (id === char.weapon || out.some((c) => c.id === id)) return;
    out.push({ id, open: unlocked.includes(id), need: every * (i + 1) });
  });
  return out;
}

/**
 * 출발 장(굴 · 함께하기 대기실)에 놓는 연장 칸: 정의가 있는 것만, 정의를 붙여서.
 * 숙련이 연 연장은 연장 제 잠금(unlock 업적)과 상관없이 시작 연장으로 든다 (meta §5.3, arsenal §3).
 * 연장의 업적은 판 안의 고르기에 나오는가만 정한다 — 여기서는 묻지 않는다.
 */
export function departTools<D>(
  char: Pick<CharacterDef, 'weapon' | 'altWeapons'>,
  unlocked: readonly string[],
  every: number,
  find: (id: string) => D | undefined,
): Array<WeaponChoice & { def: D }> {
  const out: Array<WeaponChoice & { def: D }> = [];
  for (const c of weaponChoices(char, unlocked, every)) {
    const def = find(c.id);
    if (def !== undefined) out.push({ ...c, def });
  }
  return out;
}

/** 고른 연장이 지금 들 수 있는 것이면 그대로, 아니면 기본 연장 */
export function resolveWeapon(choices: readonly WeaponChoice[], wanted: string | null | undefined): string {
  const hit = choices.find((c) => c.id === wanted && c.open);
  return hit ? hit.id : (choices[0]?.id ?? '');
}

/** 켜 둔 변덕이 깃털 보상에 더하는 비율의 합 (0.45 = +45%) */
export function whimBounty(whims: ReadonlyArray<Pick<MutatorDef, 'id' | 'bounty'>>, on: readonly string[]): number {
  let sum = 0;
  for (const w of whims) if (on.includes(w.id)) sum += w.bounty ?? 0;
  return Math.round(sum * 100) / 100;
}

/** 변덕의 갈래: 깃털을 더 주는 것(어렵게) · 주고받는 것 없는 것(다르게) · 깃털을 덜 주는 것(쉽게) */
export type WhimGroup = 'hard' | 'side' | 'easy';

/** 변덕을 깃털 보상의 부호로 가른다. 갈래 안에서는 받은 차례 그대로, 빈 갈래는 뺀다 */
export function whimGroups<W extends Pick<MutatorDef, 'bounty'>>(whims: readonly W[]): Array<{ key: WhimGroup; whims: W[] }> {
  const of = (w: W): WhimGroup => ((w.bounty ?? 0) > 0 ? 'hard' : (w.bounty ?? 0) < 0 ? 'easy' : 'side');
  const keys: WhimGroup[] = ['hard', 'side', 'easy'];
  return keys.map((key) => ({ key, whims: whims.filter((w) => of(w) === key) })).filter((g) => g.whims.length > 0);
}

/** +45% / −20% 꼴 */
export function signedPercent(v: number): string {
  const n = Math.round(v * 100);
  return `${n < 0 ? '−' : '+'}${Math.abs(n)}%`;
}

/** 깊이 n 의 깃털 배율 (1 + per × n) 을 적는 꼴: 1.36 · 1.6 · 3.4 (끝의 0 은 뗀다) */
export function featherMul(depth: number, per: number): string {
  const v = Math.round((1 + per * Math.max(0, depth)) * 100) / 100;
  return String(v);
}
