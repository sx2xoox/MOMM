/**
 * 누가 조작하나(손). 판 · 우두머리 · 싸움 구역이 함께 쓴다.
 *  - 'human': 사람 손(human.ts). 봇을 감싸 늦게 보고, 빗나가게 겨누고, 재주를 늦게 쓴다. 수를 맞출 때 보는 손이다.
 *  - 숫자: tools/bot 의 봇, 그 눈썰미(care). 1 은 "솜씨꾼" — 모든 위협을 보고 정확히 겨눈다. 사람이 닿을 수 있는 천장이다.
 * 일꾼에게 인자로 넘기므로 문자열이나 숫자다.
 */
import type { InputFrame } from '@/input/types';
import type { WorldView } from '@/sim/types';
import { botInputs } from '../bot/bot';
import { HumanHand } from './human';

export type Pilot = 'human' | number;

export const HUMAN_PILOT: Pilot = 'human';
export const EXPERT_PILOT: Pilot = 1;

export function pilotLabel(p: Pilot): string {
  if (p === 'human') return '사람';
  if (p >= 1) return '솜씨꾼';
  return `눈썰미 ${p}`;
}

/** 표의 짧은 이름표 */
export function pilotKey(p: Pilot): string {
  return p === 'human' ? '사람' : p >= 1 ? '솜씨꾼' : String(p);
}

/** --profile 의 낱말 하나: human · expert · 숫자 */
export function parsePilot(s: string): Pilot {
  if (s === 'human') return 'human';
  if (s === 'expert') return 1;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || n > 1) throw new Error(`모르는 손: ${s} (human · expert · 0..1)`);
  return n;
}

export type Hands = (w: WorldView, out: Array<InputFrame | null>) => Array<InputFrame | null>;

/** 판 하나에 쓸 손. 사람 손은 씨앗으로 흔들림이 정해진다 */
export function handsFor(p: Pilot, seed: string): Hands {
  if (p !== 'human') return (w, out) => botInputs(w, out, p);
  const hands = new Map<number, HumanHand>();
  return (w, out) => {
    out.length = 0;
    for (const pl of w.players) {
      if (!pl.local) {
        out[pl.slot] = null;
        continue;
      }
      let h = hands.get(pl.slot);
      if (h === undefined) {
        h = new HumanHand(`${seed}/${pl.slot}`);
        hands.set(pl.slot, h);
      }
      out[pl.slot] = h.input(w, pl.slot);
    }
    return out;
  };
}
