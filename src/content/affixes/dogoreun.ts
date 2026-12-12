import { P } from '@/render/palette';
import { defineAffix } from '@/sim/registry';

/** 쓰러진 자리에 퍼지는 독: 0.6초 전조 뒤 4초 동안, 0.5초마다 2 와 중독(초당 2, 3초) */
const POOL = Object.freeze({ radius: 90, delay: 0.6, duration: 4, tick: 0.5, damage: 2, poison: 2, poisonFor: 3 });

/**
 * 독오른. 쓰러진 자리에 독이 퍼진다. 붙어서 잡았으면 쓰러뜨린 뒤 0.6초 안에 비켜선다.
 * 무리 한가운데서 쓰러지면 그 자리가 4초 동안 막힌다.
 */
export default defineAffix({
  id: 'dogoreun',
  name: { ko: '독오른' },
  desc: { ko: '쓰러진 자리에 독이 퍼진다.' },
  aura: { kind: 'poison', color: P.ochre },
  minDepth: 16,
  onDeath(e, ctx) {
    const f = POOL;
    ctx.zone(e, {
      x: e.x,
      y: e.y,
      shape: { kind: 'circle', r: f.radius },
      visual: 'poison',
      color: P.ochre,
      element: 'poison',
      delay: f.delay,
      duration: f.duration,
      tick: f.tick,
      damage: f.damage,
      status: [{ id: 'poison', power: f.poison, duration: f.poisonFor }],
    });
  },
});
