import { P } from '@/render/palette';
import { defineAlly } from '@/sim/registry';
import type { Ally, Enemy, PlayerCtx, StatusApply } from '@/sim/types';
import { alive, ar, biggest, flockMates, mine } from '../skills/_lib';

/** 말뚝박기가 ctx.mem 에 적는 것: 지금 탈 닭(말)의 id */
export interface MountMem {
  mount?: number;
}

/** 뛰는 시간 */
export const HOP = 0.35;
/** 2단계: 탄 닭이 쓰러지면 이 둘레에서 옮겨 탈 닭을 찾는다 */
const HOP_ON = 200;
/** 독 두 겹. 다음 두꺼비(4초)보다 먼저 걷혀 겹이 스물까지 불지 않는다(독을 쌓는 것은 투호의 몫) */
const POISON: StatusApply = { id: 'poison', power: 1.5, duration: 3, stacks: 2 };

/** 몇이 타면 무너지는가: 보통 셋, 정예 넷, 우두머리 다섯 */
export function breakAt(e: Enemy): number {
  if (e.boss !== null) return 5;
  return e.def.tier === 'elite' || e.elite ? 4 : 3;
}

/** 그 닭 등에 올라타 있는 내 두꺼비들(부른 차례대로). 내려오는 중(수명 0)인 것은 빼고 */
export function riders(ctx: PlayerCtx, id: number): Ally[] {
  return mine(ctx, 'deungdukkeobi').filter((a) => a.life > 0 && a.data.s === 1 && a.data.m === id);
}

/** 두꺼비 등이 닭 그림 위로 올라앉는 높이(그림은 높이를 모르니 몸집으로 어림한다) */
function backOf(e: Enemy): number {
  return e.def.look.size * e.scale * 0.8;
}

/**
 * 말이 무너진다: 기절과 둘레의 독. 3단계는 가위바위보(이기면 둘레 피해 × 2 · 둘레 × 1.3),
 * 5단계는 기절 2초에 그 닭의 독 겹 수만큼 한 번 더, 비기는 대장닭이 무너지면 무리 둘레 240 도 함께 눕는다.
 * 탔던 두꺼비는 내려와 사라지고, 다음 두꺼비는 새 말을 고른다.
 */
export function collapse(ctx: PlayerCtx, m: Enemy): void {
  const lv = ctx.level;
  const leader = m.leader;
  const flockId = m.flockId;
  let mul = 1;
  let wide = 1;
  if (lv >= 3) {
    const r = ctx.rng.int(0, 2);
    if (r === 0) {
      mul = 2;
      wide = 1.3;
      ctx.say({ ko: '이겼다.' });
    } else if (r === 1) ctx.say({ ko: '비겼다.' });
    else ctx.say({ ko: '졌다.' });
  }
  ctx.applyStatus(m, { id: 'stun', power: 1, duration: lv >= 5 ? 2 : 1.2 });
  const r = ar(ctx, 70) * wide;
  const x = m.x;
  const y = m.y;
  ctx.hitCircle(x, y, r, { damage: 16 * mul, element: 'poison', status: [POISON] });
  if (lv >= 5 && !m.dead) {
    const s = m.statuses.poison?.stacks ?? 0;
    if (s > 0) ctx.applyStatus(m, { id: 'poison', power: 1.5, duration: 3, stacks: s });
  }
  if (ctx.awakened && leader) {
    // 와르르: 대장이 무너지면 무리도 무너진다
    for (const e of flockMates(ctx, flockId, x, y, 240)) {
      if (e === m) continue;
      ctx.applyStatus(e, { id: 'stun', power: 1, duration: 1.2 });
      ctx.hit(e, { damage: 8, element: 'poison', status: [POISON] });
    }
    ctx.fx('ring', x, y, { s: 240, c: P.venom });
  }
  ctx.fx('ring', x, y, { s: r, c: P.venom });
  ctx.fx('dust', x, y, { s: r / 35 });
  ctx.fx('shake', x, y, { s: 0.3 });
  ctx.fx('sfx', x, y, { str: 'hit_hard' });
  for (const a of riders(ctx, m.id)) a.life = 0;
  const mem = ctx.mem as MountMem;
  if (mem.mount === m.id) mem.mount = undefined;
}

/** 탈 닭이 없어졌다. 1단계는 내린다. 2단계부터 둘레 200 의 가장 큰 닭으로 옮겨 뛴다(먼저 고른 두꺼비를 따른다) */
function remount(a: Ally, ctx: PlayerCtx): Enemy | null {
  if (ctx.level < 2) return null;
  const mem = ctx.mem as MountMem;
  let next = alive(ctx, mem.mount ?? -1);
  if (next === null || next.id === a.data.m) next = biggest(ctx, a.x, a.y, HOP_ON);
  if (next === null) return null;
  mem.mount = next.id;
  a.data.m = next.id;
  a.data.s = 0;
  a.data.t = HOP;
  return next;
}

/**
 * 새끼 두꺼비(말뚝박기). 탈 닭에게 0.35초에 걸쳐 뛰어가 등에 올라탄다. 올라탈 때 피해 4 와 독 두 겹,
 * 탄 수가 무너지는 수에 닿으면 방금 올라탄 두꺼비가 무너뜨린다. 맨 아래 두꺼비가 0.5초마다 탄 수 × 15% 둔화를 건다.
 * data: m(탈 닭의 id) · s(0 뛰는 중 · 1 탄 채) · t(뛰는 시간 남은 것) · k(둔화 다시 걸기까지).
 * 그림은 두꺼비 밤손님의 새끼 두꺼비(dukkeobi_saekki)를 빌린다. 하는 일은 다르다(저쪽은 뛰어가 터진다).
 */
export default defineAlly({
  id: 'deungdukkeobi',
  name: { ko: '새끼 두꺼비' },
  rig: 'dukkeobi_saekki',
  radius: 7,
  life: 14,
  brain(ally, ctx) {
    const d = ally.data;
    const dt = ctx.dt;
    let m = alive(ctx, d.m ?? -1);
    if (m === null) {
      m = remount(ally, ctx);
      if (m === null) {
        ally.life = 0;
        return;
      }
    }
    if ((d.s ?? 0) === 0) {
      const t = d.t ?? 0;
      if (t > dt) {
        ally.x += ((m.x - ally.x) * dt) / t;
        ally.y += ((m.y - backOf(m) - ally.y) * dt) / t;
        d.t = t - dt;
        return;
      }
      // 올라탔다
      d.s = 1;
      d.k = 0;
      ally.x = m.x;
      ally.y = m.y - backOf(m);
      ally.anim = 'attack';
      ally.animT = 0;
      // 무너진 뒤에 올라탄 두꺼비는 다음 판의 첫째다: 다음 부르기도 이 닭에게 뛴다
      const mem = ctx.mem as MountMem;
      if (alive(ctx, mem.mount ?? -1) === null) mem.mount = m.id;
      ctx.hit(m, { damage: 4, element: 'poison', status: [POISON] });
      if (!m.dead && riders(ctx, m.id).length >= breakAt(m)) collapse(ctx, m);
      return;
    }
    // 탄 채: 등 위에 포개 앉는다. 위에 앉은 것일수록 높다
    const on = riders(ctx, m.id);
    const o = Math.max(0, on.indexOf(ally));
    ally.x = m.x;
    ally.y = m.y - backOf(m) - 5 * o;
    if (o !== 0) return;
    d.k = (d.k ?? 0) - dt;
    if (d.k > 0) return;
    d.k = 0.5;
    ctx.applyStatus(m, { id: 'slow', power: 0.15 * on.length, duration: 1 });
  },
});
