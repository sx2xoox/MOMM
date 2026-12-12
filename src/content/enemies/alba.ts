import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';
import { flockWatch, free, sinceLost } from './_flock';

/** 대장을 잃은 뒤 눈치를 보는 시간(새 대장이 서도 이만큼은 쉰다) */
const SULK = 5;

/** 쉬는 중인가: 무리에 대장이 없거나, 대장을 잃은 지 5초가 안 됐다. 무리 없이 나온 알바는 쉬지 않는다 */
function resting(e: Enemy, ctx: EnemyCtx): boolean {
  if (e.flockId < 0) return false;
  return flockWatch(e, ctx) === 'none' || sinceLost(e, ctx) < SULK;
}

/** 꼬치 던지기. 쉬는 중이면 던지려다 만다 */
function* toss(e: Enemy, ctx: EnemyCtx): Script {
  if (resting(e, ctx)) return;
  ctx.pattern(e, { shape: 'aimed', proj: 'eb.skewer', count: 1, speed: 380, damage: 9 });
}

/**
 * 알바. 대장이 보는 동안은 꼬치를 부지런히 던진다(재사용 1.5초).
 * 대장이 없거나 대장을 잃은 지 5초가 안 됐으면 쉰다: 걷다가도 멈춰 서고, 던지려다 만다.
 * 대장부터 잡으면 알바는 서 있는 과녁이 된다.
 */
export default defineEnemy({
  id: 'alba',
  name: { ko: '알바' },
  blurb: { ko: '대장이 보면 꼬치를 던진다. 안 보면 쉰다.' },
  lore: [{ ko: '시급이 얼마인지는 아무도 모른다.' }, { ko: '대장이 바뀌면 한동안 눈치부터 본다.' }],
  tier: 'grunt',
  look: {
    body: 'hen',
    size: 28,
    palette: { body: P.henCream },
    comb: 'single',
    tail: 'stub',
    eye: 'sleepy',
    beak: 'short',
    pattern: 'solid',
    extras: [
      { kind: 'bandana', color: P.paperAged },
      { kind: 'skewer', amount: 0.6 },
    ],
    gait: 0.5,
  },
  hp: 26,
  speed: 70,
  radius: 13,
  mass: 1,
  touch: 6,
  xp: 3,
  move: { kind: 'keepRange', min: 220, max: 340, strafe: true },
  attacks: [{ kind: 'script', cooldown: 1.5, range: [140, 440], windup: 0.45, recover: 0.2, run: toss }],
  onTick(e, ctx) {
    if (resting(e, ctx) && free(e)) {
      ctx.stop(e);
      ctx.setAnim(e, 'idle');
    }
  },
});
