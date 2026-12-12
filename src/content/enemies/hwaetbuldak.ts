import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/** 불길: 달리는 동안 40 마다 하나씩 남는다. 0.45초 전조 뒤 2.5초 탄다 */
const TRAIL = Object.freeze({ step: 40, minSpeed: 300, radius: 30, delay: 0.45, duration: 2.5, tick: 0.5, damage: 4, burn: 2, burnFor: 2 });

/** 횃불닭. 멀리서 달려든다. 달린 자리에 불길이 2.5초 남아 싸움터가 잘린다. */
export default defineEnemy({
  id: 'hwaetbuldak',
  name: { ko: '횃불닭' },
  blurb: { ko: '달린 자리에 불길이 남는다. 꼬리 탓이다.' },
  lore: [{ ko: '꼬리에 붙은 불을 끄려고 달린다는 말이 있다.' }, { ko: '달릴수록 더 탄다.' }],
  tier: 'grunt',
  look: {
    body: 'rooster',
    size: 36,
    palette: { body: P.henBlack, tail: P.persimmon, mark: P.inkSoft },
    comb: 'flame',
    tail: 'flame',
    eye: 'angry',
    beak: 'hook',
    pattern: 'charred',
    extras: [{ kind: 'spurs', amount: 0.5 }],
    aura: { kind: 'flame', color: P.vermilion },
    gait: 0.9,
  },
  hp: 40,
  speed: 82,
  radius: 14,
  mass: 1.3,
  touch: 10,
  xp: 3,
  move: { kind: 'chase' },
  attacks: [
    { kind: 'charge', cooldown: 4.4, warmup: 1.5, range: [160, 460], windup: 0.65, speed: 560, dist: 420, damage: 13, recover: 0.6 },
  ],
  resist: { fire: 0.5 },
  onTick(e, ctx) {
    const d = e.data;
    const running = e.anim === 'attack' && e.vx * e.vx + e.vy * e.vy > TRAIL.minSpeed * TRAIL.minSpeed;
    if (!running) {
      d.hb_run = 0;
      return;
    }
    if (d.hb_run !== 1) {
      // 달리기 시작한 자리에서부터 잰다
      d.hb_run = 1;
      d.hb_x = e.x;
      d.hb_y = e.y;
      return;
    }
    const dx = e.x - (d.hb_x ?? e.x);
    const dy = e.y - (d.hb_y ?? e.y);
    if (dx * dx + dy * dy <= TRAIL.step * TRAIL.step) return;
    d.hb_x = e.x;
    d.hb_y = e.y;
    ctx.zone(e, {
      x: e.x,
      y: e.y,
      shape: { kind: 'circle', r: TRAIL.radius },
      visual: 'fire',
      element: 'fire',
      delay: TRAIL.delay,
      duration: TRAIL.duration,
      tick: TRAIL.tick,
      damage: TRAIL.damage,
      status: [{ id: 'burn', power: TRAIL.burn, duration: TRAIL.burnFor }],
    });
  },
});
