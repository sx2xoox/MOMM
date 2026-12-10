/**
 * 길목의 사건 고르기와, 이야기 토막 찾기.
 * 결과를 밤손님에게 들이는 일은 run.ts 가 한다 — 여기는 "무엇이 나오는가"만 정한다.
 */
import type { Rng } from '@/core/rng';
import { Events, Stories } from '../registry';
import type { EventDef, EventOutcome } from '../types';
import { LAST_ACT } from './scaling';

/** 끝없는 밤의 여섯째 경부터는 초경~오경의 무대를 다시 돈다 */
export function baseAct(act: number): number {
  return ((Math.max(1, Math.floor(act)) - 1) % LAST_ACT) + 1;
}

/** 이 경에서 아직 꺼낼 수 있는 사건 (한 판에 같은 사건은 한 번만) */
export function eventPool(act: number, seen: ReadonlySet<string>): EventDef[] {
  const a = baseAct(act);
  return Events.all().filter((e) => !seen.has(e.id) && e.choices.length > 0 && (e.acts === undefined || e.acts.indexOf(a) >= 0));
}

export function pickEvent(rng: Rng, act: number, seen: ReadonlySet<string>): EventDef | null {
  const pool = eventPool(act, seen);
  if (pool.length === 0) return null;
  return rng.weighted(
    pool,
    pool.map((e) => e.weight ?? 1),
  );
}

export type PlainOutcome = Exclude<EventOutcome, { type: 'chance' }>;

/** 확률이 걸린 결과를 굴려, 실제로 일어날 일만 차례대로 편다 */
export function rollOutcomes(outcomes: readonly EventOutcome[], rng: Rng, out: PlainOutcome[] = []): PlainOutcome[] {
  for (const o of outcomes) {
    if (o.type === 'chance') rollOutcomes(rng.chance(o.p) ? o.win : o.lose, rng, out);
    else out.push(o);
  }
  return out;
}

/**
 * 때(when)에 맞는 이야기 토막 가운데 아직 보지 않은 첫 것의 id. 없으면 null.
 *  when: 'intro' · 'act:N' · 'boss:<id>' · 'char:<id>' · 'dawn:N' · 'win:N'
 * 판 진행 층은 앞의 넷을 스스로 찾는다. 'dawn:N' · 'win:N' 은 몇 번째인지 아는 쪽(굴의 통계를 든 게임 층)이
 * 판이 끝난 뒤 이 함수로 찾는다.
 */
export function storyDue(when: string, seen: (id: string) => boolean): string | null {
  for (const s of Stories.all()) if (s.when === when && !seen(s.id)) return s.id;
  return null;
}
