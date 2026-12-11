import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { LText, PlayerCtx, StatusApply } from '@/sim/types';
import { again, ar } from '../skills/_lib';

/** 끗: 0 도 · 1 개 · 2 걸 · 3 윷 · 4 모 · 5 빽도. 겉모습만인 가락은 −1 */
export const DO = 0;
export const GEOL = 2;
export const YUT = 3;
export const MO = 4;
export const BACK = 5;

/** 윷놀이가 ctx.mem 에 적는 것 */
export interface YutMem {
  /** 다음 윷은 반드시 모(빽도 뒤 · 비기로 대장닭을 잡은 뒤) */
  force?: boolean;
  /** 지금 내리 던지고 있는 수(처음 던진 것이 1) */
  chain?: number;
  /** "한 번 더"로 돌려받았다: 다음 cast 는 내리 던지는 것이다 */
  pend?: boolean;
}

/** 윷놀이의 기본 재사용(초). 빽도가 그 절반을 돌려준다 */
export const YUT_COOLDOWN = 8;
/** 끗마다 둘레 · 피해 · 칸 */
const REACH = [60, 80, 100, 130, 160];
const DAMAGE = [10, 16, 24, 36, 50];
const KAN = [1, 2, 3, 4, 5, -1];
const NAMES: LText[] = [{ ko: '도.' }, { ko: '개.' }, { ko: '걸.' }, { ko: '윷.' }, { ko: '모.' }, { ko: '빽도.' }];
const DONG_NAME: LText = { ko: '한 동.' };
/** 스무 칸마다 한 동 · 한 동에 엽전 3 */
const LAP = 20;
const LAP_COINS = 3;
const FALL: StatusApply[] = [{ id: 'stun', power: 1, duration: 0.8 }];

/** 내리 던질 수 있는 끝: 셋, 비기면 넷 */
export function chainCap(ctx: PlayerCtx): number {
  return ctx.awakened ? 4 : 3;
}

/** 한 번 더 던진다. 내리 던진 수가 끝에 닿았으면 아무것도 안 한다 */
function more(ctx: PlayerCtx, m: YutMem): void {
  if ((m.chain ?? 1) >= chainCap(ctx)) return;
  m.pend = true;
  again(ctx);
}

/** 칸을 쌓고, 3단계부터는 스무 칸을 넘을 때마다 한 동(엽전 3). 넘은 동은 다시 세지 않는다 */
function walk(ctx: PlayerCtx, g: number, x: number, y: number): void {
  const kan = ctx.counter('kan', KAN[g]!);
  const laps = Math.max(0, Math.floor(kan / LAP));
  const done = ctx.counter('dong');
  if (laps <= done) {
    lapGauge(ctx);
    return;
  }
  ctx.counter('dong', laps - done);
  if (ctx.level >= 3) {
    ctx.addCoins(LAP_COINS * (laps - done));
    ctx.say(DONG_NAME);
    ctx.fx('pickupCoin', x, y);
  }
  lapGauge(ctx);
}

/** 3단계부터 HUD 에 한 동까지 남은 칸을 막대로 보인다 */
export function lapGauge(ctx: PlayerCtx): void {
  if (ctx.level < 3) return;
  // 빽도로 0 아래에 있으면 첫 동까지 아직 한 칸도 못 간 것이다
  const kan = Math.max(0, ctx.counter('kan'));
  ctx.gauge('kan', { value: kan % LAP, max: LAP, style: 'bar' });
}

/** 끗을 실은 가락이 떨어졌다: 둘레를 치고, 끗 이름을 말하고, 칸을 쌓고, 잡았으면 한 번 더 */
function land(ctx: PlayerCtx, g: number, x: number, y: number): void {
  const m = ctx.mem as YutMem;
  const lv = ctx.level;
  const back = g === BACK;
  const r = ar(ctx, back ? 40 : REACH[g]!);
  // 잡았는가: 치기 전에 둘레의 닭을 떠 두고, 친 뒤 쓰러진 것을 본다
  const inside = lv >= 2 ? ctx.enemiesIn(x, y, r).slice() : [];
  const leaders = inside.filter((e) => e.leader).map((e) => e.id);
  if (back) {
    // 빽도: 한 걸음 물리고, 다음 윷이 일찍 오며 반드시 모다. 가락이 닭 바로 위에 떨어져도 물러나게 밤손님 반대쪽으로 민다
    const pl = ctx.player;
    let dx = x - pl.x;
    let dy = y - pl.y;
    if (Math.hypot(dx, dy) < 1) {
      dx = Math.cos(pl.aim);
      dy = Math.sin(pl.aim);
    }
    ctx.hitCircle(x, y, r, { damage: 1, element: 'phys', knockback: 200, dirX: dx, dirY: dy });
    m.force = true;
    ctx.refundSelf(YUT_COOLDOWN / (1 + ctx.stat('skillHaste')) / 2);
    ctx.fx('ring', x, y, { s: r, c: P.white });
  } else {
    ctx.hitCircle(x, y, r, {
      damage: DAMAGE[g]!,
      element: 'phys',
      knockback: 100 + 30 * KAN[g]!,
      status: lv >= 5 && g >= GEOL ? FALL : undefined,
    });
    ctx.fx('ring', x, y, { s: r, c: P.celadon });
    ctx.fx('dust', x, y, { s: r / 50 });
    if (g >= YUT) ctx.fx('shake', x, y, { s: g === MO ? 0.35 : 0.25 });
  }
  ctx.say(NAMES[g]!);
  ctx.fx('sfx', x, y, { str: g >= YUT ? 'kk_gaeng' : 'bak' });
  walk(ctx, g, x, y);
  // 윷 · 모는 한 번 더 던진다
  let extra = g === YUT || g === MO;
  if (lv >= 2) {
    const caught = inside.filter((e) => e.dead);
    if (caught.length > 0) {
      // 말을 잡았다: 비기면 한 번 더(대장닭이면 다음은 모), 아니면 다음 윷이 3초 빨리 온다
      if (ctx.awakened) {
        extra = true;
        if (caught.some((e) => leaders.includes(e.id))) m.force = true;
      } else {
        ctx.refundSelf(3);
      }
    }
  }
  if (extra) more(ctx, m);
}

/**
 * 윷놀이의 윷가락. 던져서 0.5초 뒤에 떨어진다. args[0] = 끗(−1 이면 겉모습만인 가락).
 * 넷이 함께 날아가고 끗을 실은 한 가락만 떨어지며 터진다. onExpire 의 ctx 는 윷놀이의 것이라 단계 · 비기 · mem 을 그대로 읽는다.
 */
export default defineProjectile({
  id: 'p.yut',
  look: { shape: 'bone', color: P.celadon, core: P.white, spin: 12 },
  radius: 6,
  motion: { kind: 'lob', airtime: 0.5 },
  ghost: true,
  onExpire(p, ctx) {
    const g = p.args[0] ?? -1;
    if (g < DO || g > BACK) {
      ctx.fx('dust', p.x, p.y, { s: 0.25 });
      return;
    }
    land(ctx, g, p.x, p.y);
  },
});
