import type { ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { LText } from '@/sim/types';
import { bossOf } from '../bosses/_kit';

/**
 * 헛첫닭 — 첫닭의 곁닭 (docs/plan/bosses.md 12장 「헛것 받기」 · 14.3). 홰울음의 헛것 받기 때 다른 홰 셋에 내려앉아
 * 진짜와 함께 우는 시늉을 한다. 생김새 · 이름 · 도감 한 줄이 우두머리와 같다. 마우스를 올려서는 가릴 수 없다.
 * 진짜는 덧그림(cheotdak)의 해와 빛줄, 그리고 울음 고리로 가린다. 이 닭은 덧그림을 달지 않는다.
 *
 * 차례 쏘기: 우두머리 b.data[HC.turn] 이 제 홰 번호(e.data[HC.perch])가 된 때부터 0.5초 windup → 깃 셋을 겨눠 쏜다 → crow 동작.
 * 제 시계: 피해 0 의 burst(windup 6.4 · fuse 0.4). 울음이 끝날 무렵 깃털로 흩어진다(quietDeath).
 * 쏘아 터뜨리면(onHurt 에서 hp ≤ 0) 원한 둘(eb.wisp)을 뱉는다. 우두머리가 없거나 쓰러지는 중이면 깃털만 날린다.
 */

/** 첫닭의 생김새. 우두머리(cheotdak)와 헛첫닭이 함께 쓴다. 생각보다 작은 수탉이다 */
export const CHEOTDAK_LOOK: ChickenLook = {
  body: 'rooster',
  size: 112,
  palette: { body: P.henBrown, wing: P.henRust, tail: P.henBlack, mark: P.henBlack, comb: P.cinnabar },
  comb: 'single',
  wattle: true,
  tail: 'sickle',
  eye: 'angry',
  beak: 'short',
  pattern: 'laced',
  aura: { kind: 'dawn', color: P.dawn },
  gait: 0.6,
};

export const CHEOTDAK_NAME: LText = { ko: '첫닭' };
export const CHEOTDAK_BLURB: LText = { ko: '동쪽 끝 가지의 수탉. 그 자리를 첫닭이라 한다.' };
export const CHEOTDAK_RADIUS = 30;

/** 데이터 칸. turn · turnAt 은 우두머리 b.data, perch 는 헛첫닭 e.data 에 있다 */
export const HC = Object.freeze({
  /** 지금 차례인 홰 번호(없으면 −1) */
  turn: 'cd_turn',
  /** 그 차례가 시작된 때 */
  turnAt: 'cd_turnAt',
  /** 헛첫닭이 앉은 홰 번호 */
  perch: 'hc_perch',
});

/** 차례 쏘기: 0.6초마다 다음 홰가 windup 0.5초 → 겨눈 깃 셋 */
export const TURN = Object.freeze({ every: 0.6, windup: 0.5, count: 3, spread: 0.3, speed: 240, damage: 8 });
/** 제 시계. 등장 0.6 + 6.4 + 0.4 = 울음(6.0)이 끝나고 조금 뒤 */
export const SCATTER = Object.freeze({ spawnT: 0.6, windup: 6.4, fuse: 0.4 });
/** 쏘아 터뜨렸을 때 뱉는 원한 */
export const GRUDGE = Object.freeze({ count: 2, speed: 150, damage: 8, life: 4, spread: 0.6 });

export default defineEnemy({
  id: 'heotcheotdak',
  name: CHEOTDAK_NAME,
  blurb: CHEOTDAK_BLURB,
  lore: [{ ko: '이것은 헛것이다. 울음 고리가 차지 않는다.' }, { ko: '쏘면 깃으로 흩어지며 원한을 뱉는다.' }],
  tier: 'grunt',
  look: CHEOTDAK_LOOK,
  hp: 60,
  speed: 0,
  radius: CHEOTDAK_RADIUS,
  mass: 4,
  touch: 8,
  xp: 0,
  move: { kind: 'static' },
  noLeader: true,
  quietDeath: true,
  // 기절 · 빙결은 준비 중인 공격(제 시계)을 끊는다. 시계가 늘 울음 끝에 맞도록 둘 다 받지 않는다
  immune: ['stun', 'freeze'],
  attacks: [{ kind: 'burst', cooldown: 99, range: [0, 99999], windup: SCATTER.windup, fuse: SCATTER.fuse, radius: CHEOTDAK_RADIUS, damage: 0, warmup: 0 }],
  onSpawn(e, ctx) {
    ctx.setAnim(e, 'crow');
  },
  onTick(e, ctx) {
    const d = e.data;
    if (d.hc_born === undefined) d.hc_born = ctx.time;
    // 제 시계의 마지막 fuse 동안은 엔진의 떨림(windup)을 그대로 둔다: 흩어지기 직전이다
    if (ctx.time >= d.hc_born + SCATTER.windup - 1e-6) return;
    ctx.stop(e);
    const b = bossOf(ctx.world);
    const turn = b !== null && b.hp > 0 ? (b.data[HC.turn] ?? -1) : -1;
    const at = b?.data[HC.turnAt] ?? -1;
    if (turn >= 0 && turn === d[HC.perch] && d.hc_fired !== at) {
      if (ctx.time < at + TURN.windup - 1e-6) {
        ctx.setAnim(e, 'windup');
        return;
      }
      d.hc_fired = at;
      ctx.pattern(e, { shape: 'aimed', proj: 'eb.feather', count: TURN.count, spread: TURN.spread, speed: TURN.speed, damage: TURN.damage });
    }
    ctx.setAnim(e, 'crow');
  },
  onHurt(e) {
    if (e.hp <= 0) e.data.shot = 1;
  },
  onDeath(e, ctx) {
    const b = bossOf(ctx.world);
    if (b === null || b.hp <= 0 || e.data.shot !== 1) {
      ctx.fx('feathers', e.x, e.y - 30, { n: 14, s: 1.2, c: P.henBrown });
      return;
    }
    ctx.fx('ink', e.x, e.y - 30, { s: 1.2, n: 8, c: P.henBlack });
    ctx.fx('feathers', e.x, e.y - 30, { n: 10, s: 1.1, c: P.henBrown });
    const t = ctx.target(e);
    const base = t !== null ? Math.atan2(t.y - e.y, t.x - e.x) : e.facing === 1 ? 0 : Math.PI;
    const g = GRUDGE;
    for (let i = 0; i < g.count; i++) {
      const a = base + (g.count > 1 ? (i / (g.count - 1) - 0.5) * g.spread : 0);
      ctx.shoot(e, { proj: 'eb.wisp', angle: a, speed: g.speed, damage: g.damage, life: g.life });
    }
  },
});
