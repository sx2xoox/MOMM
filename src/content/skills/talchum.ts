import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { PlayerCtx, StatusApply } from '@/sim/types';
import { ar } from './_lib';

/** 탈춤이 ctx.mem 에 적는 것 */
interface DanceMem {
  /** 춤이 끝나는 때(ctx.time). 춤추지 않으면 없다 */
  until?: number;
  /** 다음 0.5초 박자 */
  next?: number;
  /** 춤판의 반지름(엔진이 범위 스탯을 곱한 값) */
  r?: number;
  /** 4단계: 춤판에서 본 닭 id → 탈이 옮을 수 있는 끝 */
  seen?: Record<number, number>;
}

const BEAT = 0.5;
const CURSE: StatusApply = { id: 'curse', power: 0.25, duration: 2.5 };
/** 2단계: 말뚝이가 양반(대장닭)을 놀린다 */
const MOCK: StatusApply = { id: 'curse', power: 0.5, duration: 2.5 };
const MOCK_SLOW: StatusApply = { id: 'slow', power: 0.3, duration: 1 };
/** 4단계 · 5단계: 옮은 탈, 던진 탈 */
const SPREAD: StatusApply = { id: 'curse', power: 0.25, duration: 3 };
/** 5단계: 춤이 끝나면 탈을 던지는 거리 */
const THROW = 260;

/** 춤 길이(초): 1~4단계 3, 5단계 4.5 */
function span(level: number): number {
  return level >= 5 ? 4.5 : 3;
}

/** 5단계: 춤이 끝나면 가장 가까운 닭(없으면 제자리)에 탈을 던져 터뜨린다 */
function throwMask(ctx: PlayerCtx): void {
  const pl = ctx.player;
  const t = ctx.nearestEnemy(pl.x, pl.y, THROW);
  const x = t !== null ? t.x : pl.x;
  const y = t !== null ? t.y : pl.y;
  const r = ar(ctx, 110);
  ctx.hitCircle(x, y, r, { damage: 12, element: 'shadow', status: [SPREAD] });
  ctx.fx('ring', x, y, { s: r, c: P.shade });
  ctx.fx('ink', x, y, { s: 1.6, c: P.shade });
  ctx.fx('sfx', x, y, { str: 'kk_gaet' });
}

/**
 * 탈춤. 밤손님을 따라다니는 춤판(그림자 장판)을 깔고 둘레의 닭에게 저주를 건다. 보호막 8 을 얻는다.
 * 저주 걸린 닭은 무엇에 맞든 더 아프다: 피해보다 곁의 닭을 약하게 하는 재주다.
 * 2단계부터 0.5초 박자마다 춤판 안의 대장닭을 따로 놀리고(4단계는 그 박자에 본 닭을 적어 두고), 5단계는 끝에 탈을 던진다.
 */
export default defineSkill({
  id: 'talchum',
  name: { ko: '탈춤' },
  desc: { ko: '탈을 쓰고 춤춘다. 곁의 닭은 탈이 나 더 아프게 맞는다.' },
  detail: [{ ko: '3초 동안 둘레 90의 닭에 저주 25%' }, { ko: '0.5초마다 피해 1.5 · 보호막 8' }, { ko: '재사용 8초' }],
  element: 'shadow',
  suit: 'shadow',
  icon: { motif: 'talchum', tint: P.shade },
  cooldown: 8,
  unlock: 'ach.gugyeong',
  levels: [
    { desc: { ko: '말뚝이 탈을 쓴다. 대장닭은 곱절로 탈이 난다.' } },
    { desc: { ko: '춤추는 동안 발이 빨라진다. 원이 넓어진다.' } },
    { desc: { ko: '탈 난 닭이 쓰러지면 옆 닭에게 옮는다.' } },
    { desc: { ko: '춤이 길어진다. 끝나면 탈을 던져 터뜨린다.' } },
  ],
  awaken: {
    requires: 'sal',
    name: { ko: '사자춤' },
    desc: { ko: '사자탈이 나와 탈 난 닭을 물어 간다.' },
  },
  cast(ctx) {
    const pl = ctx.player;
    const lv = ctx.level;
    const len = span(lv);
    const z = ctx.zone({
      x: pl.x,
      y: pl.y,
      shape: { kind: 'circle', r: lv >= 3 ? 110 : 90 },
      visual: 'shadow',
      duration: len,
      tick: BEAT,
      damage: 1.5,
      element: 'shadow',
      status: [CURSE],
      follow: true,
    });
    ctx.addShield(8);
    const m = ctx.mem as DanceMem;
    const long = len * ctx.stat('duration');
    m.until = ctx.time + long;
    m.next = ctx.time;
    m.r = z.shape.kind === 'circle' ? z.shape.r : ar(ctx, 90);
    ctx.fx('ink', pl.x, pl.y, { s: 1.2, c: P.shade });
    ctx.fx('sfx', pl.x, pl.y, { str: 'kk_gaeng' });
    if (lv >= 3) ctx.buff('m', [{ stat: 'moveSpeed', pct: 0.2 }], long);
    // 사자탈의 수명은 엔진이 지속 스탯을 곱한다: 춤과 같이 끝난다
    if (ctx.awakened) ctx.summon('sajatal', pl.x, pl.y, len);
  },
  update(ctx) {
    const m = ctx.mem as DanceMem;
    if (m.until === undefined) return;
    if (ctx.time >= m.until) {
      // 본 닭의 기록(4단계)은 춤이 끝나도 2.5초 남는다
      m.until = undefined;
      if (ctx.level >= 5) throwMask(ctx);
      return;
    }
    if (ctx.level < 2 || ctx.time < (m.next ?? 0)) return;
    m.next = ctx.time + BEAT;
    const pl = ctx.player;
    const seen = ctx.level >= 4 ? (m.seen ??= {}) : null;
    if (seen !== null) for (const k in seen) if (seen[k]! < ctx.time) delete seen[k];
    for (const e of ctx.enemiesIn(pl.x, pl.y, m.r ?? ar(ctx, 90)).slice()) {
      if (e.dead) continue;
      if (seen !== null) seen[e.id] = ctx.time + 2.5;
      if (!e.leader) continue;
      ctx.applyStatus(e, MOCK);
      ctx.applyStatus(e, MOCK_SLOW);
    }
  },
  hooks: {
    onKill(ctx, ev) {
      if (ctx.level < 4) return;
      const seen = (ctx.mem as DanceMem).seen;
      const until = seen?.[ev.enemyId];
      if (seen === undefined || until === undefined || until < ctx.time) return;
      delete seen[ev.enemyId];
      for (const e of ctx.enemiesIn(ev.x, ev.y, ar(ctx, 100)).slice()) {
        if (e.dead) continue;
        ctx.applyStatus(e, SPREAD);
        ctx.hit(e, { damage: 8, element: 'shadow' });
      }
      ctx.fx('ink', ev.x, ev.y, { s: 1, c: P.shade });
    },
  },
});
