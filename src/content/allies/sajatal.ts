import { P } from '@/render/palette';
import { defineAlly } from '@/sim/registry';
import type { Ally, Enemy, PlayerCtx } from '@/sim/types';
import { alive, hasStatus } from '../skills/_lib';

/** 밤손님 둘레 이만큼 안에서 물 닭을 고른다 */
const REACH = 220;
const BITE_EVERY = 0.6;
/** 물 닭 앞까지 뛰는 시간 */
const JUMP = 0.2;
/** 뛰어 내려선 자리에서 이만큼 안에 그 닭이 남아 있어야 문다 */
const CATCH = 48;
/** 물어 가는 문턱: 체력이 최대 체력의 이만큼 아래면 통째로 물어 간다(정예는 8%) */
const TAKE = 0.15;
const TAKE_ELITE = 0.08;

/** 문다. 우두머리가 아니고 비실대는 닭이면 통째로 물어 가고, 아니면 피해 24 */
function bite(ally: Ally, ctx: PlayerCtx, e: Enemy): void {
  ally.anim = 'attack';
  ally.animT = 0;
  const elite = e.def.tier === 'elite' || e.elite;
  if (e.boss === null && e.hp < (elite ? TAKE_ELITE : TAKE) * e.maxHp) {
    // raw 여도 내성은 곱해진다: 몸이 단단한 닭도 끝나게 넉넉히 준다(들어가는 양은 남은 체력까지)
    ctx.hit(e, { damage: e.maxHp * 4, element: 'shadow', raw: true });
    ctx.fx('ink', e.x, e.y, { s: 1.2, c: P.shade });
    ctx.fx('slash', e.x, e.y, { a: Math.atan2(e.y - ally.y, e.x - ally.x), s: 30, c: P.white });
  } else {
    ctx.hit(e, { damage: 24, element: 'shadow' });
    ctx.fx('ink', e.x, e.y, { s: 0.7, c: P.shade });
  }
}

/** 물 닭: 밤손님 둘레 220 안에서 저주 걸린 닭 가운데 가장 가까운 것, 없으면 아무 닭 */
function prey(ctx: PlayerCtx): Enemy | null {
  const pl = ctx.player;
  return ctx.nearestEnemy(pl.x, pl.y, REACH, (e) => hasStatus(e, 'curse')) ?? ctx.nearestEnemy(pl.x, pl.y, REACH);
}

/**
 * 사자탈(탈춤의 비기). 춤이 이어지는 동안 0.6초마다 탈 난(저주 걸린) 닭에게 0.2초에 걸쳐 뛰어가 문다.
 * data: g(다음 고르기까지) · j(뛰는 시간 남은 것) · t(물 닭 id) · tx · ty(내려설 자리).
 */
export default defineAlly({
  id: 'sajatal',
  name: { ko: '사자탈' },
  rig: 'sajatal',
  radius: 16,
  life: 3,
  brain(ally, ctx) {
    const d = ally.data;
    const dt = ctx.dt;
    const j = d.j ?? 0;
    if (j > 0) {
      const tx = d.tx ?? ally.x;
      const ty = d.ty ?? ally.y;
      if (j > dt) {
        ally.x += ((tx - ally.x) * dt) / j;
        ally.y += ((ty - ally.y) * dt) / j;
        d.j = j - dt;
        return;
      }
      ally.x = tx;
      ally.y = ty;
      d.j = 0;
      d.g = BITE_EVERY;
      const e = alive(ctx, d.t ?? -1);
      if (e !== null && Math.hypot(e.x - ally.x, e.y - ally.y) <= e.radius + ally.radius + CATCH) bite(ally, ctx, e);
      return;
    }
    d.g = (d.g ?? 0) - dt;
    if (d.g > 0) return;
    const e = prey(ctx);
    if (e === null) {
      d.g = 0.1;
      return;
    }
    // 그 닭의 이쪽 앞에 내려선다
    const a = Math.atan2(ally.y - e.y, ally.x - e.x);
    const r = e.radius + ally.radius * 0.6;
    d.t = e.id;
    d.tx = e.x + Math.cos(a) * r;
    d.ty = e.y + Math.sin(a) * r;
    d.j = JUMP;
  },
});
