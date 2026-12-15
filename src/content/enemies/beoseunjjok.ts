import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import { bossOf } from '../bosses/_kit';
import { BB } from './twiginjjok';

/** 옷을 다시 입기까지: 전조 원이 발밑에서 이만큼 찬다(windup + fuse = 6.0초) */
export const REDRESS_WINDUP = 5.4;
export const REDRESS_FUSE = 0.6;
/** 발 구르기 */
export const STOMP = Object.freeze({ radius: 150, damage: 14 });
/** 단계 2 부터 새로 입는 옷의 체력 배율 */
export const LATE_COAT = 0.73;
/** 시계가 다 차기 이만큼 전에 고개를 들고 일어선다(windup 동작) */
const RISE = 1.2;

/**
 * 벗은 쪽 — 튀김옷이 다 깨져 맨살로 주저앉은 튀긴 쪽 (docs/plan/bosses.md 4장).
 * 맞을 데가 없다(guard 0). 반반을 겨눈 탄은 여기서 멈춘다. 발밑의 전조 원이 시계다: 6.0초가 차면
 * 발을 구르고(반지름 150, 전조 원이 그대로 그 자리) 그 자리에 튀긴 쪽이 다시 선다.
 * 앉아 있는 동안은 고개를 묻은 stun 동작, 다 차기 1.2초 전부터는 일어서는 windup 동작이다.
 */
export default defineEnemy({
  id: 'beoseunjjok',
  name: { ko: '벗은 쪽' },
  blurb: { ko: '옷이 다 깨져 주저앉았다. 맞을 데가 없다.' },
  lore: [{ ko: '바른 쪽이 와서 다시 입혀 줄 때까지 앉아 있다.' }, { ko: '맨살이 부끄러워 고개를 날개에 묻었다.' }],
  tier: 'heavy',
  look: {
    body: 'rooster',
    size: 110,
    palette: { body: P.henCream, wing: P.henCream, tail: P.henCream, mark: P.comb },
    comb: 'single',
    tail: 'stub',
    eye: 'closed',
    beak: 'short',
    pattern: 'naked',
    gait: 0,
  },
  hp: 1,
  speed: 0,
  radius: 40,
  mass: 60,
  touch: 0,
  xp: 0,
  move: { kind: 'static' },
  attacks: [
    {
      kind: 'burst',
      cooldown: 99,
      range: [0, 99999],
      windup: REDRESS_WINDUP,
      fuse: REDRESS_FUSE,
      radius: STOMP.radius,
      damage: STOMP.damage,
      warmup: 0,
    },
  ],
  noLeader: true,
  quietDeath: true,
  // 체력 1 이라 무엇이든 새어 들면 시계가 깨진다: 직접 맞은 피해는 guard 가, 나머지는 면역이 막는다
  immune: ['stun', 'slow', 'freeze', 'burn', 'poison', 'chill', 'shock', 'curse'],
  guard: () => 0,
  onSpawn(e, ctx) {
    e.data.bs_t0 = ctx.time;
    ctx.setAnim(e, 'stun');
    ctx.fx('sfx', e.x, e.y, { str: 'cheep' });
  },
  onTick(e, ctx) {
    const age = ctx.time - (e.data.bs_t0 ?? ctx.time);
    if (age < REDRESS_WINDUP + REDRESS_FUSE - RISE) {
      if (e.anim !== 'stun') ctx.setAnim(e, 'stun');
    } else if (e.data.bs_up !== 1) {
      e.data.bs_up = 1;
      ctx.setAnim(e, 'windup');
      ctx.fx('dust', e.x, e.y + 10, { s: 1.4, c: P.batter });
    }
  },
  onDeath(e, ctx) {
    const b = bossOf(ctx.world);
    // 반반이 없거나 쓰러지는 중이면 아무것도 세우지 않는다
    if (b === null || b.hp <= 0 || b.defId !== 'banban') return;
    const late = (b.boss?.phase ?? 0) >= 2;
    ctx.spawn('twiginjjok', e.x, e.y, { spawnT: 0.4, hpMul: late ? LATE_COAT : 1 });
    ctx.fx('shell', e.x, e.y - 20, { n: 10, c: P.batter });
    b.data[BB.naked] = 0;
  },
});
