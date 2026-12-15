import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/** 쓰러진 자리에 남는 불씨: 0.45초 전조 뒤 1.6초 동안 탄다 */
const EMBER = Object.freeze({ radius: 26, delay: 0.45, duration: 1.6, tick: 0.4, damage: 3, burn: 2, burnFor: 2 });

/** 불티. 떼로 몰려온다. 쓰러진 자리에 불씨가 잠깐 남아, 가까이서 쓸어 내면 발밑이 탄다. */
export default defineEnemy({
  id: 'bulti',
  name: { ko: '불티' },
  blurb: { ko: '해에서 떨어진 부스러기다. 아직 뜨겁다.' },
  lore: [{ ko: '쓰러진 자리에 불씨가 잠깐 남는다.' }, { ko: '밟지 않으면 그만이다.' }],
  tier: 'fodder',
  look: {
    body: 'chick',
    size: 15,
    palette: { body: P.henRust, mark: P.henBlack },
    comb: 'flame',
    tail: 'none',
    eye: 'dot',
    beak: 'short',
    pattern: 'charred',
    aura: { kind: 'flame', color: P.persimmon },
    gait: 1,
  },
  hp: 10,
  speed: 110,
  radius: 8,
  mass: 0.4,
  touch: 6,
  xp: 1,
  move: { kind: 'swarm', jitter: 0.8 },
  noLeader: true,
  resist: { fire: 0.5, frost: 1.4 },
  onDeath(e, ctx) {
    const f = EMBER;
    ctx.zone(e, {
      x: e.x,
      y: e.y,
      shape: { kind: 'circle', r: f.radius },
      visual: 'fire',
      element: 'fire',
      delay: f.delay,
      duration: f.duration,
      tick: f.tick,
      damage: f.damage,
      status: [{ id: 'burn', power: f.burn, duration: f.burnFor }],
    });
  },
});
