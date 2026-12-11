import { enemyEvery } from '@/content/_lib/clock';
import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx } from '@/sim/types';
import { leaderOf } from './_flock';

/** 둘레의 장판을 살피는 간격 */
const LOOK_EVERY = 0.15;
/** 이 거리 안에서 퍼진 울음만 받는다 */
const HEAR = 460;
/** 막 퍼진 울음: 터진 뒤 이 시간 안 */
const FRESH = 0.3;
/** 받아 우는 소리. 전조 0.7초 동안 원이 차오르고 한 번 터진다 */
const ECHO = Object.freeze({ radius: 170, delay: 0.7, damage: 10, jitter: 0.25, cooldown: 3.5 });
/** 굳어 있는 사이에 때를 놓친 받아 울기는 버린다 */
const STALE = 0.2;

/**
 * 진짜 울음이 막 퍼졌는가. 닭 쪽이 까는 "울음 아닌 새벽빛"(받아 운 소리 · 한 맺힌)은 색이 dawnHot 이라 받지 않는다.
 * 그래서 받아 운 소리를 또 받아 울지 않는다.
 */
function heard(e: Enemy, ctx: EnemyCtx): boolean {
  const zones = ctx.world.zones;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (z.dead || z.team !== 1 || z.visual !== 'dawn' || z.color === P.dawnHot) continue;
    const since = z.age - z.delay;
    if (since < 0 || since >= FRESH) continue;
    const dx = z.x - e.x;
    const dy = z.y - e.y;
    if (dx * dx + dy * dy <= HEAR * HEAR) return true;
  }
  return false;
}

/** 뒷소리. 제 울음이 없다. 둘레에서 울음이 퍼지면 무리의 대장이 서 있는 동안만 받아 운다. */
export default defineEnemy({
  id: 'dwitsori',
  name: { ko: '뒷소리' },
  blurb: { ko: '제 울음은 없다. 남이 울면 받아 운다.' },
  lore: [{ ko: '메기는 닭이 없으면 입을 다문다.' }, { ko: '혼자 우는 법은 배운 적이 없다.' }],
  tier: 'fodder',
  look: {
    body: 'hen',
    size: 26,
    palette: { body: P.henCream },
    comb: 'single',
    wattle: true,
    tail: 'stub',
    eye: 'closed',
    beak: 'short',
    pattern: 'solid',
    extras: [{ kind: 'sack', amount: 0.3 }],
    gait: 0.6,
  },
  hp: 16,
  speed: 80,
  radius: 12,
  mass: 0.8,
  touch: 7,
  xp: 1,
  move: { kind: 'chase' },
  onTick(e, ctx) {
    const d = e.data;
    const now = ctx.time;
    // 어긋난 때가 되면 제자리에 받아 우는 소리를 깐다
    const lay = d.dw_lay ?? -1;
    if (lay >= 0 && now >= lay) {
      d.dw_lay = -1;
      if (now - lay <= STALE) {
        ctx.zone(e, {
          x: e.x,
          y: e.y,
          shape: { kind: 'circle', r: ECHO.radius },
          visual: 'dawn',
          color: P.dawnHot,
          delay: ECHO.delay,
          duration: 0,
          damage: ECHO.damage,
        });
        d.dw_hold = now + ECHO.delay;
      } else d.dw_hold = 0;
    }
    // 0.15초마다 둘레를 본다. 무리 없는 뒷소리는 대장을 따지지 않는다
    const look = enemyEvery(e, ctx, 'dwitsori', LOOK_EVERY);
    if (look && (d.dw_lay ?? -1) < 0 && now >= (d.dw_cd ?? 0) && (e.flockId < 0 || leaderOf(e, ctx.world) !== null) && heard(e, ctx)) {
      const at = now + ctx.rng.range(0, ECHO.jitter);
      d.dw_cd = now + ECHO.cooldown;
      d.dw_lay = at;
      d.dw_hold = at + ECHO.delay;
    }
    // 받아 우는 동안은 서서 목을 뺀다
    if (now < (d.dw_hold ?? 0)) {
      ctx.stop(e);
      ctx.holdAnim(e, 'crow', (d.dw_hold ?? 0) - now);
    }
  },
});
