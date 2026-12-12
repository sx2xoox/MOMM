/**
 * 길목의 사건 고르기와, 이야기 토막 찾기.
 * 결과를 밤손님에게 들이는 일은 run.ts 가 한다 — 여기는 "무엇이 나오는가"만 정한다.
 */
import type { Rng } from '@/core/rng';
import { Events, Stories } from '../registry';
import type { EventChoice, EventDef, EventOutcome, LText } from '../types';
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

/**
 * 확률이 걸린 결과를 굴려, 실제로 일어날 일만 차례대로 편다.
 * said 를 주면 걸린 쪽의 한 줄(chance 의 winAfter · loseAfter)을 굴린 차례대로 담는다.
 */
export function rollOutcomes(outcomes: readonly EventOutcome[], rng: Rng, out: PlainOutcome[] = [], said?: LText[]): PlainOutcome[] {
  for (const o of outcomes) {
    if (o.type === 'chance') {
      const win = rng.chance(o.p);
      const line = win ? o.winAfter : o.loseAfter;
      if (line !== undefined && said !== undefined) said.push(line);
      rollOutcomes(win ? o.win : o.lose, rng, out, said);
    } else out.push(o);
  }
  return out;
}

/** 사건의 말 하나를 지금 고를 수 있는가: 엽전이 cost 만큼 있고, needs 'card' 면 쥔 패가 한 장 이상 */
export function choiceOpen(choice: EventChoice, coins: number, cards: number): boolean {
  if (coins < (choice.cost ?? 0)) return false;
  if (choice.needs === 'card' && cards <= 0) return false;
  return true;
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
