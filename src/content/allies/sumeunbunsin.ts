import { P } from '@/render/palette';
import { defineAlly } from '@/sim/registry';
import type { Ally, Enemy, PlayerCtx, StatusApply } from '@/sim/types';
import { ar } from '../skills/_lib';

/** 숨는 시간(초): 1~4단계 4, 5단계 6 */
export function hideLife(level: number): number {
  return level >= 5 ? 6 : 4;
}
/** 비기: 못 찾고 끝난 분신이 다시 세우는 분신의 수명 */
export const AGAIN_LIFE = 6;

/** 술래(대장닭)가 밤손님의 몸 + 이만큼 안에 들면 들킨다 */
const SPOT = 60;
const PEEK = 0.1;
/** 3단계: 분신 둘레에 저주를 거는 간격 */
const HEX_EVERY = 0.5;
/** 4단계: 술래를 붙잡는 꼴을 보일 만큼만 남는다 */
const GRAB_SHOW = 0.3;

const HEX: StatusApply = { id: 'curse', power: 0.2, duration: 2 };
const BURST: StatusApply[] = [{ id: 'curse', power: 0.2, duration: 4 }];
const GRAB: StatusApply[] = [
  { id: 'stun', power: 1, duration: 1.2 },
  { id: 'curse', power: 0.3, duration: 4 },
];

/** 들켰다. 4단계면 분신이 술래 곁으로 옮겨 가 붙잡는다 */
function caught(ally: Ally, ctx: PlayerCtx, it: Enemy): void {
  ally.data.found = 1;
  ctx.say({ ko: '들켰다.' });
  if (ctx.level >= 4) {
    const a = Math.atan2(ally.y - it.y, ally.x - it.x);
    const d = it.radius + ally.radius;
    ally.x = it.x + Math.cos(a) * d;
    ally.y = it.y + Math.sin(a) * d;
    ally.anim = 'attack';
    ally.animT = 0;
    ctx.hit(it, { damage: 10, element: 'shadow', status: GRAB });
    ctx.fx('ink', it.x, it.y, { s: 1.2, c: P.shade });
    ally.life = GRAB_SHOW;
    return;
  }
  ctx.fx('ink', ally.x, ally.y, { s: 0.8, c: P.shade });
  ally.life = 0;
}

/** 끝까지 못 찾았다: 분신이 터지며 둘레를 저주한다. 비기면 밤손님 자리에 한 번 더 숨는다 */
function giveUp(ally: Ally, ctx: PlayerCtx): void {
  ally.data.found = 2;
  const r = ar(ctx, 80);
  // 터짐은 1단계 5 에서 5단계 14 로 는다(저울: 1단계 닭 셋 1, 5단계 3)
  ctx.hitCircle(ally.x, ally.y, r, { damage: 5 + 2.25 * (ctx.level - 1), element: 'shadow', status: BURST });
  ctx.fx('ring', ally.x, ally.y, { s: r, c: P.shade });
  ctx.fx('ink', ally.x, ally.y, { s: 1.4, c: P.shade });
  ctx.say({ ko: '못 찾겠다 꾀꼬리.' });
  ally.life = 0;
  if (!ctx.awakened || (ally.data.gen ?? 0) !== 0) return;
  const pl = ctx.player;
  const again = ctx.summon('sumeunbunsin', pl.x, pl.y, AGAIN_LIFE);
  if (again === null) return;
  again.data.gen = 1;
  ctx.fx('ink', pl.x, pl.y, { s: 1, c: P.shade });
}

/**
 * 그림자 분신(숨바꼭질). 밤손님이 숨은 자리에 서서 졸개의 눈길을 끈다. 대장닭과 우두머리는 속지 않는다.
 * 0.1초마다 술래(대장닭)가 밤손님 곁에 왔는지 살핀다. 오면 「들켰다.」 하고 사라지고, 끝까지 안 오면 터진다.
 * data: k(살핌까지) · c(저주까지) · gen(0 처음 것 · 1 비기로 다시 선 것) · found(0 숨는 중 · 1 들킴 · 2 못 찾음).
 * 그림은 여우의 그림자(geurimja)를 빌린다. 하는 일은 다르다(저쪽은 서 있기만 한다).
 */
export default defineAlly({
  id: 'sumeunbunsin',
  name: { ko: '그림자 분신' },
  rig: 'geurimja',
  radius: 12,
  life: 4,
  taunt: true,
  tauntRange: 260,
  tauntFilter: (e) => !e.leader && e.boss === null,
  brain(ally, ctx) {
    const d = ally.data;
    if ((d.found ?? 0) !== 0) return;
    const dt = ctx.dt;
    const pl = ctx.player;
    d.k = (d.k ?? 0) - dt;
    if (d.k <= 0) {
      d.k = PEEK;
      const it = ctx.nearestEnemy(pl.x, pl.y, pl.radius + SPOT, (e) => e.leader && !e.dead);
      if (it !== null) {
        caught(ally, ctx, it);
        return;
      }
    }
    if (ctx.level >= 3) {
      d.c = (d.c ?? 0) - dt;
      if (d.c <= 0) {
        d.c = HEX_EVERY;
        for (const e of ctx.enemiesIn(ally.x, ally.y, ar(ctx, 70)).slice()) if (!e.dead) ctx.applyStatus(e, HEX);
      }
    }
    if (ally.life <= 2 * dt) giveUp(ally, ctx);
  },
});
