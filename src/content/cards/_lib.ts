/**
 * 패 · 족보가 함께 쓰는 도우미 (docs/plan/cards.md §1 · §2). 연장 · 재주 · 밤손님도 가져다 쓴다.
 * 이름이 밑줄로 시작해서 자동 등록에서 빠진다. 쓰는 쪽에서 import 한다:
 *   import { lv, ar, gate, roll } from './_lib';
 *
 * 약속: PlayerCtx 의 메서드와 읽기만 쓴다. 도우미가 ctx.mem 에 적는 칸은 밑줄로 시작한다(_fm 같은 것).
 */
import type { Enemy, KillEvent, Player, PlayerCtx, StatusId } from '@/sim/types';
import { alive, ar, clamp, crowing, dashBack, due, gate, hasStatus, later, mark, markAt, marks, massOf } from '../_lib/common';

export { alive, ar, clamp, crowing, dashBack, due, gate, hasStatus, later, mark, markAt, marks, massOf };
export type { Spot } from '../_lib/common';

/** 경마다 닭 체력 배율의 기본값(깊이 0 · 혼자). lv 가 이것으로 나눠 깊이와 인원 몫만 남긴다 */
export const ACT_HP: readonly number[] = [1, 1.7, 2.7, 4.2, 6.4];

/**
 * 패의 고정 수치를 밤손님 레벨과 깊이 · 인원에 맞춰 키운다(피해 · 보호막 · 회복 같은 "양").
 * x × (1 + 0.08 × (레벨 − 1)) × (ctx.hpMul / ACT_HP[경 − 1]). 레벨 1 · 초경 · 깊이 0 · 혼자면 x 그대로다.
 */
export function lv(ctx: PlayerCtx, x: number): number {
  const act = Math.max(1, Math.min(ACT_HP.length, Math.floor(ctx.act)));
  const base = ACT_HP[act - 1] ?? 1;
  return x * (1 + 0.08 * (ctx.player.level - 1)) * (ctx.hpMul / base);
}

/** 그 패를 한 장이라도 쥐었는가 */
export function holds(player: Player, cardId: string): boolean {
  return player.cards.some((c) => c.defId === cardId);
}

/** 패가 스스로 굴리는 확률은 전부 이것으로 굴린다. 쌍륙(ssangnyuk)을 쥐면 두 번 굴린다: 1 − (1 − p)² */
export function roll(ctx: PlayerCtx, p: number): boolean {
  const q = holds(ctx.player, 'ssangnyuk') ? 1 - (1 - p) ** 2 : p;
  return ctx.rng.chance(q);
}

/**
 * 이미 계산된 세기로 상태이상을 다시 건다(옮겨 붙이기 · 되돌려 걸기).
 * applyStatus 가 statusPower · duration 스탯을 또 곱하지 않게 미리 나눠 넘긴다.
 */
export function again(ctx: PlayerCtx, e: Enemy, id: StatusId, power: number, duration: number, stacks?: number): void {
  const sp = ctx.stat('statusPower') || 1;
  const du = ctx.stat('duration') || 1;
  ctx.applyStatus(e, stacks === undefined ? { id, power: power / sp, duration: duration / du } : { id, power: power / sp, duration: duration / du, stacks });
}

/**
 * 방금 대장을 잃은 무리의 산 닭들(onKill · onUsurp 의 ev 로). 무리가 없으면 빈 배열.
 * 40마리까지 새 배열로 돌려주니 그대로 들고 있어도 된다.
 */
export function flock(ctx: PlayerCtx, ev: KillEvent): Enemy[] {
  const out: Enemy[] = [];
  if (ev.flockId < 0) return out;
  for (const e of ctx.world.enemies) {
    if (e.dead || e.flockId !== ev.flockId) continue;
    out.push(e);
    if (out.length >= 40) break;
  }
  return out;
}

// ── 달 (cards.md §2) ──────────────────────────────────────────────────────
// 달은 길목마다 그믐에서 시작해 24초에 한 번 찼다 기운다. t = world.combat.time.
// 공산명월(gongsanmyeongwol)을 쥐면 차오름은 늘 1, 밝음은 늘 참, 보름 사건은 12초마다다.

const MOON = 24;

function moonT(ctx: PlayerCtx): number {
  return ctx.world.combat.time;
}

function fullBright(ctx: PlayerCtx): boolean {
  return holds(ctx.player, 'gongsanmyeongwol');
}

/** 달의 차오름 0..1. 길목 시간 0 에서 0(그믐), 12 에서 1(보름), 24 에서 다시 0 */
export function moonPhase(ctx: PlayerCtx): number {
  if (fullBright(ctx)) return 1;
  const m = ((moonT(ctx) % MOON) + MOON) % MOON;
  return 1 - Math.abs(m / 12 - 1);
}

/** 보름 앞뒤 w 초 안인가 (달이 밝은가) */
export function moonBright(ctx: PlayerCtx, w: number): boolean {
  if (fullBright(ctx)) return true;
  const m = ((moonT(ctx) % MOON) + MOON) % MOON;
  return Math.abs(m - 12) <= w;
}

/**
 * 보름이 되는 틱에 한 번 true (길목 시간 12 · 36 · 60 …, 공산명월이면 12 · 24 · 36 …).
 * 처음 부를 때는 적어 두기만 하고 false 다. 출처마다 mem 이 따로라 패마다 한 번씩 받는다.
 * 기억은 ctx.mem._fm(공산명월이면 _fmg). 길목이 바뀌면 mem 이 비고 달도 그믐으로 돌아간다.
 */
export function fullMoon(ctx: PlayerCtx): boolean {
  const t = moonT(ctx);
  const mem = ctx.mem as { _fm?: number; _fmg?: number };
  // 공산명월을 쥐고 놓을 때 셈이 바뀐다. 셈마다 따로 적어서 바뀐 틱에 거짓 보름이 오지 않게 한다
  if (fullBright(ctx)) {
    const k = Math.floor(t / 12);
    const was = mem._fmg;
    mem._fmg = k;
    delete mem._fm;
    return was !== undefined && k !== was;
  }
  const k = Math.floor((t + 12) / MOON);
  const was = mem._fm;
  mem._fm = k;
  delete mem._fmg;
  return was !== undefined && k !== was;
}

/** 「보름.」을 말하는 차례. 앞의 것을 쥐었으면 뒤의 것은 말하지 않는다(족보 → 패) */
export const MOON_VOICE: readonly string[] = ['sampalgwangttaeng', 'oktokki', 'dalmaji', 'songpyeon'];

/**
 * 이 출처가 「보름.」을 말할 차례인가. 보름 사건을 받은 패 · 족보가 말하기 전에 묻는다:
 *   if (fullMoon(ctx)) { if (moonVoice(ctx)) ctx.say({ ko: '보름.' }); … }
 * 달 기운 넷 가운데 이 밤손님이 쥔 것 중 MOON_VOICE 차례로 가장 앞의 것만 true.
 */
export function moonVoice(ctx: PlayerCtx): boolean {
  const pl = ctx.player;
  for (const id of MOON_VOICE) {
    if (pl.sets.includes(id) || holds(pl, id)) return id === ctx.source.id;
  }
  return false;
}
